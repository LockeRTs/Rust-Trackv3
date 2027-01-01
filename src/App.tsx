import Account from "./Account";
import AdminPanel from "./Admin";
import Auth from "./Auth";
import FestiveLogo from "./FestiveLogo";
import Snowfall from "./Snowfall";
import { supabase } from "./lib/supabase";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchSteamPlayers, type SteamPlayer } from "./lib/steam";
import { Icon, type IconName } from "./icons";
import ItemsPage from "./tools/ItemsPage";
import RecyclerPage, { formatDuration } from "./tools/RecyclerPage";
import CamerasPage from "./tools/CamerasPage";
import DecayPage from "./tools/DecayPage";
import BreedingPage from "./tools/BreedingPage";
import RaidAlarmPage from "./tools/RaidAlarmPage";
import QuestionsPage from "./QuestionsPage";
import {
  RaidAlarmNavDot,
  RaidAlarmProvider,
} from "./lib/RaidAlarmContext";
import "./App.css";

type Tab =
  | "alarm"
  | "players"
  | "raid"
  | "items"
  | "recycler"
  | "cameras"
  | "decay"
  | "breeding"
  | "account"
  | "questions"
  | "settings"
  | "admin";
type Theme = "default" | "dark" | "light";

type ThemeOption = {
  id: Theme;
  ru: string;
  en: string;
  descRu: string;
  descEn: string;
};

const themeOptions: ThemeOption[] = [
  {
    id: "default",
    ru: "Стандартная",
    en: "Standard",
    descRu: "Матовый чёрный с красным акцентом",
    descEn: "Matte black with a red accent",
  },
  {
    id: "dark",
    ru: "Тёмная",
    en: "Dark",
    descRu: "Графитовый монохром без цвета",
    descEn: "Graphite monochrome, no color",
  },
  {
    id: "light",
    ru: "Белая",
    en: "Light",
    descRu: "Светлый интерфейс для дневного света",
    descEn: "Bright interface for daylight",
  },
];

type RaidLanguage = "ru" | "en";

const APP_VERSION = "0.6.0";
const GITHUB_REPO = "LockeRTs/Rust-Trackv3";
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
const SUPPORT_CARD = "2204 1201 2208 4748";
const SUPPORT_CARD_DIGITS = SUPPORT_CARD.replace(/\s+/g, "");
const TELEGRAM_URL = "https://t.me/rusttrack";

type UpdateInfo = {
  version: string;
  url: string;
};

function versionParts(value: string) {
  return value
    .replace(/^v/i, "")
    .split(/[^0-9]+/)
    .filter(Boolean)
    .map((part) => Number.parseInt(part, 10) || 0);
}

function isNewerVersion(latest: string, current: string) {
  const latestParts = versionParts(latest);
  const currentParts = versionParts(current);
  const length = Math.max(latestParts.length, currentParts.length);

  for (let index = 0; index < length; index += 1) {
    const left = latestParts[index] ?? 0;
    const right = currentParts[index] ?? 0;

    if (left > right) return true;
    if (left < right) return false;
  }

  return false;
}

async function openExternalLink(url: string) {
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Резервный способ ниже.
  }

  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

type Player = SteamPlayer & {
  error?: string;
  loading?: boolean;
};

type PlayerSession = {
  start: number;
  end: number;
};

type PlayerMeta = {
  note?: string;
  group?: string;
  lastName?: string;
  previousNames?: string[];
  online?: boolean;
  activeSince?: number;
  sessions?: PlayerSession[];
  lastSeen?: number;
  /** Наблюдаемый трекером последний вход в сеть. */
  lastJoin?: number;
  /** Наблюдаемый трекером последний выход из сети. */
  lastLeave?: number;
  /** Время последнего входа/выхода по данным Steam API (мс). */
  lastLogon?: number;
  lastLogoff?: number;
};

type PlayerMetaMap = Record<string, PlayerMeta>;

function loadPlayerMeta(): PlayerMetaMap {
  try {
    const saved = localStorage.getItem("rust-track-player-meta");
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === "object" ? (parsed as PlayerMetaMap) : {};
  } catch {
    return {};
  }
}

function loadCustomGroups(): string[] {
  try {
    const saved = localStorage.getItem("rust-track-player-groups");
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

type PlayerPresence = "online" | "offline" | "loading" | "error";

function playerPresence(player: Player): PlayerPresence {
  if (player.loading) return "loading";
  if (player.error) return "error";
  return player.personastate !== 0 ? "online" : "offline";
}

function lastJoinAt(meta: PlayerMeta | undefined): number | undefined {
  if (!meta) return undefined;
  if (meta.lastLogon) return meta.lastLogon;
  if (meta.online && meta.activeSince) return meta.activeSince;
  if (meta.lastJoin) return meta.lastJoin;
  const lastSession = meta.sessions?.[meta.sessions.length - 1];
  return lastSession?.start;
}

function lastLeaveAt(meta: PlayerMeta | undefined): number | undefined {
  if (!meta) return undefined;
  if (meta.lastLogoff) return meta.lastLogoff;
  if (meta.lastLeave) return meta.lastLeave;
  const lastSession = meta.sessions?.[meta.sessions.length - 1];
  return lastSession?.end;
}

function formatRelativeTime(
  timestamp: number,
  language: RaidLanguage,
  now = Date.now()
): string {
  const t = language === "ru";
  const diff = Math.max(0, now - timestamp);
  const minutes = Math.floor(diff / 60000);
  const nowDate = new Date(now);
  const startOfDay = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();

  if (timestamp >= startOfDay) {
    if (minutes < 1) return t ? "только что" : "just now";
    if (minutes < 60) {
      return t ? `${minutes} мин назад` : `${minutes} min ago`;
    }
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    if (t) {
      return restMinutes > 0
        ? `${hours} ч ${restMinutes} мин назад`
        : `${hours} ч назад`;
    }
    return restMinutes > 0
      ? `${hours} h ${restMinutes} min ago`
      : `${hours} h ago`;
  }

  const date = new Date(timestamp);
  const time = date.toLocaleTimeString(t ? "ru-RU" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (timestamp >= startOfDay - 24 * 60 * 60 * 1000) {
    return t ? `вчера в ${time}` : `yesterday at ${time}`;
  }

  const dateLabel = date.toLocaleDateString(t ? "ru-RU" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    ...(date.getFullYear() !== nowDate.getFullYear()
      ? { year: "numeric" }
      : {}),
  });

  return t ? `${dateLabel} в ${time}` : `${dateLabel} at ${time}`;
}

function formatOnlineSpan(
  timestamp: number,
  language: RaidLanguage,
  now = Date.now()
): string {
  const t = language === "ru";
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60000);
  if (minutes < 1) return t ? "меньше минуты" : "under a minute";
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) {
    const restHours = hours % 24;
    return t
      ? `${days} дн${restHours ? ` ${restHours} ч` : ""}`
      : `${days}d${restHours ? ` ${restHours}h` : ""}`;
  }
  if (hours > 0) {
    const restMinutes = minutes % 60;
    return t
      ? `${hours} ч${restMinutes ? ` ${restMinutes} мин` : ""}`
      : `${hours} h${restMinutes ? ` ${restMinutes} min` : ""}`;
  }
  return t ? `${minutes} мин` : `${minutes} min`;
}

type RaidTarget = {
  id: string;
  ru: string;
  en: string;
  hp: number;
  c4: number;
  rocket: number;
  satchel: number;
  explo: number;
  beancan: number;
};

const raidTargets: RaidTarget[] = [
  {
    id: "wood",
    ru: "Деревянная стена",
    en: "Wooden wall",
    hp: 250,
    c4: 1,
    rocket: 2,
    satchel: 3,
    explo: 49,
    beancan: 18,
  },
  {
    id: "stone",
    ru: "Каменная стена",
    en: "Stone wall",
    hp: 500,
    c4: 2,
    rocket: 4,
    satchel: 10,
    explo: 185,
    beancan: 64,
  },
  {
    id: "metal",
    ru: "Металлическая стена",
    en: "Sheet metal wall",
    hp: 1000,
    c4: 4,
    rocket: 8,
    satchel: 23,
    explo: 400,
    beancan: 131,
  },
  {
    id: "armored",
    ru: "Бронированная стена",
    en: "Armored wall",
    hp: 2000,
    c4: 8,
    rocket: 15,
    satchel: 46,
    explo: 799,
    beancan: 262,
  },
  {
    id: "woodDoor",
    ru: "Деревянная дверь",
    en: "Wooden door",
    hp: 200,
    c4: 1,
    rocket: 1,
    satchel: 2,
    explo: 19,
    beancan: 7,
  },
  {
    id: "metalDoor",
    ru: "Металлическая дверь",
    en: "Sheet metal door",
    hp: 250,
    c4: 1,
    rocket: 2,
    satchel: 4,
    explo: 63,
    beancan: 21,
  },
  {
    id: "garage",
    ru: "Гаражная дверь",
    en: "Garage door",
    hp: 600,
    c4: 2,
    rocket: 3,
    satchel: 9,
    explo: 150,
    beancan: 49,
  },
  {
    id: "armoredDoor",
    ru: "Бронированная дверь",
    en: "Armored door",
    hp: 1000,
    c4: 3,
    rocket: 5,
    satchel: 15,
    explo: 250,
    beancan: 82,
  },
  {
    id: "externalWood",
    ru: "Высокая деревянная стена",
    en: "High external wooden wall",
    hp: 500,
    c4: 2,
    rocket: 3,
    satchel: 6,
    explo: 96,
    beancan: 33,
  },
  {
    id: "externalStone",
    ru: "Высокая каменная стена",
    en: "High external stone wall",
    hp: 500,
    c4: 2,
    rocket: 4,
    satchel: 10,
    explo: 185,
    beancan: 64,
  },
];

const explosives = [
  { id: "c4", ru: "C4", en: "C4", sulfur: 2200 },
  { id: "rocket", ru: "Ракеты", en: "Rockets", sulfur: 1400 },
  { id: "satchel", ru: "Сатчели", en: "Satchels", sulfur: 480 },
  {
    id: "explo",
    ru: "Разрывные патроны",
    en: "Explosive ammo",
    sulfur: 25,
  },
  {
    id: "beancan",
    ru: "Банки с бобами",
    en: "Beancan grenades",
    sulfur: 120,
  },
];

function RaidCalculator({
  language,
}: {
  language: RaidLanguage;
}) {
  const t = language === "ru";
  const locale = t ? "ru-RU" : "en-US";

  const [targetId, setTargetId] = useState("stone");
  const [quantity, setQuantity] = useState(1);

  const target =
    raidTargets.find((item) => item.id === targetId) ?? raidTargets[1];

  const results = explosives.map((explosive) => {
    const count = target[explosive.id as keyof RaidTarget] as number;
    const totalCount = count * quantity;
    const totalSulfur = totalCount * explosive.sulfur;

    return {
      ...explosive,
      count: totalCount,
      totalSulfur,
    };
  });

  const cheapest = results.reduce((best, current) =>
    current.totalSulfur < best.totalSulfur ? current : best
  );

  return (
    <section className="page" aria-labelledby="raid-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RUST RAID TOOLS</div>
          <h1 id="raid-title">
            {t ? "Калькулятор рейда" : "Raid Calculator"}
          </h1>
          <p>
            {t
              ? "Рассчитай взрывчатку и серу для уничтожения построек."
              : "Calculate explosives and sulfur needed to raid."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="calculator" size={26} />
        </div>
      </div>

      <div className="panel raid-calculator">
        <div className="raid-fields">
          <div className="form-field">
            <label className="field-label" htmlFor="raid-target">
              {t ? "ВЫБЕРИ ОБЪЕКТ" : "SELECT TARGET"}
            </label>

            <select
              id="raid-target"
              className="raid-select"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
            >
              {raidTargets.map((item) => (
                <option key={item.id} value={item.id}>
                  {t ? item.ru : item.en}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="field-label" htmlFor="raid-quantity">
              {t ? "КОЛИЧЕСТВО ОБЪЕКТОВ" : "NUMBER OF TARGETS"}
            </label>

            <input
              id="raid-quantity"
              className="raid-quantity"
              type="number"
              inputMode="numeric"
              min="1"
              max="999"
              value={quantity}
              onChange={(e) =>
                setQuantity(
                  Math.max(1, Math.min(999, Number(e.target.value) || 1))
                )
              }
            />
          </div>
        </div>

        <div className="raid-target-info">
          <span>{t ? "Прочность объекта" : "Target health"}</span>
          <strong className="num">
            {target.hp.toLocaleString(locale)} HP
          </strong>
        </div>
      </div>

      <div className="section-heading raid-results-heading">
        <div>
          <h2>{t ? "Стоимость рейда" : "Raid costs"}</h2>
          <span>
            {t
              ? `Расчёт для ${quantity} объектов`
              : `Calculation for ${quantity} targets`}
          </span>
        </div>

        <span className="live-label">
          <span className="status-dot" aria-hidden="true" />
          {t ? "РАСЧЁТ" : "CALCULATED"}
        </span>
      </div>

      <div className="raid-results">
        {results.map((result) => {
          const isCheapest = result.id === cheapest.id;

          return (
            <div
              className={`raid-result-card ${
                isCheapest ? "raid-cheapest" : ""
              }`}
              key={result.id}
            >
              <div className="raid-result-top">
                <strong>{t ? result.ru : result.en}</strong>

                {isCheapest && (
                  <span className="cheapest-label">
                    <Icon name="check" size={13} />
                    {t ? "ВЫГОДНЕЕ" : "CHEAPEST"}
                  </span>
                )}
              </div>

              <div className="raid-result-bottom">
                <div>
                  <span>{t ? "Количество" : "Quantity"}</span>
                  <strong className="num">
                    {result.count.toLocaleString(locale)}
                  </strong>
                </div>

                <div>
                  <span>{t ? "Сера" : "Sulfur"}</span>
                  <strong className="num">
                    {result.totalSulfur.toLocaleString(locale)}
                  </strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel raid-summary">
        <div className="eyebrow">
          {t ? "САМЫЙ ДЕШЁВЫЙ ВАРИАНТ" : "CHEAPEST OPTION"}
        </div>

        <h2>{t ? cheapest.ru : cheapest.en}</h2>

        <div className="raid-summary-number num">
          {cheapest.count.toLocaleString(locale)}{" "}
          <span>{t ? "шт." : "pcs"}</span>
        </div>

        <p>
          {t ? "Необходимая сера:" : "Required sulfur:"}
          <strong className="num">
            {" "}
            {cheapest.totalSulfur.toLocaleString(locale)}
          </strong>
        </p>
      </div>

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? "Расчётные значения для ванильного Rust. На модифицированных серверах значения могут отличаться."
            : "Estimated values for vanilla Rust. Modded servers may differ."}
        </span>
      </div>
    </section>
  );
}

const navItems: { id: Tab; icon: IconName; ru: string; en: string }[] = [
  { id: "alarm", icon: "siren", ru: "Щит базы", en: "Base Shield" },
  { id: "players", icon: "users", ru: "Игроки", en: "Players" },
  {
    id: "raid",
    icon: "calculator",
    ru: "Калькулятор рейда",
    en: "Raid Calculator",
  },
  {
    id: "items",
    icon: "book",
    ru: "Справочник предметов",
    en: "Item Database",
  },
  { id: "recycler", icon: "recycle", ru: "Переработчик", en: "Recycler" },
  { id: "cameras", icon: "camera", ru: "Коды камер", en: "Camera Codes" },
  {
    id: "decay",
    icon: "timer",
    ru: "Калькулятор гниения",
    en: "Decay Calculator",
  },
  { id: "breeding", icon: "dna", ru: "Скрещивание", en: "Breeding" },
  { id: "account", icon: "user", ru: "Аккаунт", en: "Account" },
];

function App() {
  const [newYearMode, setNewYearMode] = useState(
    () => localStorage.getItem("rust-track-new-year-mode") !== "off"
  );

  useEffect(() => {
    localStorage.setItem(
      "rust-track-new-year-mode",
      newYearMode ? "on" : "off"
    );
  }, [newYearMode]);

  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    let active = true;

    async function checkForUpdate() {
      try {
        const response = await fetch(
          `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
          { headers: { Accept: "application/vnd.github+json" } }
        );

        if (!response.ok) return;

        const data = (await response.json()) as {
          tag_name?: string;
          html_url?: string;
        };
        const latest = String(data.tag_name ?? "").trim();

        if (!latest) return;

        const version = latest.replace(/^v/i, "");

        if (!active) return;

        if (isNewerVersion(version, APP_VERSION)) {
          setUpdateInfo({
            version,
            url: data.html_url || GITHUB_RELEASES_URL,
          });
        } else {
          setUpdateInfo(null);
        }
      } catch {
        // Нет сети или GitHub недоступен — молча пропускаем проверку.
      }
    }

    void checkForUpdate();

    const timer = window.setInterval(
      () => void checkForUpdate(),
      6 * 60 * 60 * 1000
    );

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("rust-track-theme");

    if (saved === "dark" || saved === "light" || saved === "default") {
      return saved;
    }

    return "default";
  });

  // Тема применяется на уровне <html>, поэтому её видят все экраны,
  // включая экран входа, модальные окна и системные элементы управления.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("rust-track-theme", theme);
  }, [theme]);

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [isAdmin, setIsAdmin] = useState(false);
  // ID пользователя, для которого уже загружены права администратора.
  const [accessFor, setAccessFor] = useState<string | null>(null);

  const accessReady =
    !!session?.user?.id && accessFor === session.user.id;

  // Проверка прав администратора. Все инструменты приложения бесплатны
  // и доступны любому авторизованному пользователю.
  useEffect(() => {
    let active = true;

    async function checkAccess() {
      const userId = session?.user?.id;

      if (!userId) {
        setIsAdmin(false);
        setAccessFor(null);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("role, is_admin")
          .eq("id", userId)
          .maybeSingle();

        if (error) throw error;

        if (active) {
          setIsAdmin(data?.role === "admin" || data?.is_admin === true);
          setAccessFor(userId);
        }
      } catch (error) {
        console.error("Ошибка проверки прав администратора:", error);

        if (active) {
          setIsAdmin(false);
          setAccessFor(userId);
        }
      }
    }

    checkAccess();

    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  // Проверка авторизации
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) {
        setSession(newSession);
        setAuthLoading(false);
      }
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) {
          setSession(data.session);
          setAuthLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const [tab, setTab] = useState<Tab>("alarm");
  const [language, setLanguage] = useState<"ru" | "en">(() =>
    localStorage.getItem("rust-track-language") === "en" ? "en" : "ru"
  );

  useEffect(() => {
    localStorage.setItem("rust-track-language", language);
  }, [language]);

  const [search, setSearch] = useState("");
  const [players, setPlayers] = useState<Player[]>(() => {
    try {
      const saved = localStorage.getItem("rust-track-players");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [supportCopied, setSupportCopied] = useState(false);

  const [playerMeta, setPlayerMeta] = useState<PlayerMetaMap>(loadPlayerMeta);
  const playerMetaRef = useRef(playerMeta);
  const playersRef = useRef(players);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [draftGroup, setDraftGroup] = useState("");
  const [openHistory, setOpenHistory] = useState<Record<string, boolean>>({});

  // Состояние страницы трекера игроков.
  const [playersFilter, setPlayersFilter] = useState<
    "all" | "online" | "offline"
  >("all");
  const [playersSort, setPlayersSort] = useState<
    "status" | "recent" | "name"
  >("status");
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});
  const [customGroups, setCustomGroups] = useState<string[]>(loadCustomGroups);
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [groupPanelOpen, setGroupPanelOpen] = useState(false);
  const [draftNewGroup, setDraftNewGroup] = useState("");
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    playerMetaRef.current = playerMeta;
    localStorage.setItem("rust-track-player-meta", JSON.stringify(playerMeta));
  }, [playerMeta]);

  useEffect(() => {
    localStorage.setItem(
      "rust-track-player-groups",
      JSON.stringify(customGroups)
    );
  }, [customGroups]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  function updatePlayerMeta(
    steamid: string,
    updater: (prev: PlayerMeta) => PlayerMeta
  ) {
    const current = playerMetaRef.current;
    const next: PlayerMetaMap = {
      ...current,
      [steamid]: updater(current[steamid] ?? {}),
    };
    playerMetaRef.current = next;
    setPlayerMeta(next);
  }

  // Фиксируем историю ников, сессии онлайна, последний заход и выход.
  function observePlayer(data: SteamPlayer, knownName?: string) {
    const now = Date.now();
    updatePlayerMeta(data.steamid, (prev) => {
      const meta: PlayerMeta = { ...prev };
      const sessions = prev.sessions ? [...prev.sessions] : [];

      // Если приложение было закрыто дольше 10 минут — закрываем прошлую сессию.
      if (
        meta.online &&
        meta.activeSince &&
        meta.lastSeen &&
        now - meta.lastSeen > 10 * 60 * 1000
      ) {
        sessions.push({ start: meta.activeSince, end: meta.lastSeen });
        meta.lastLeave = meta.lastSeen;
        meta.activeSince = undefined;
        meta.online = false;
      }

      // Если раньше ник не сохранялся, берём имя из уже закреплённого профиля,
      // чтобы поймать смену ника и у старых пользователей.
      if (
        !meta.lastName &&
        knownName &&
        knownName !== data.steamid &&
        !/^\d{17}$/.test(knownName) &&
        knownName !== data.personaname
      ) {
        meta.lastName = knownName;
      }

      if (meta.lastName && meta.lastName !== data.personaname) {
        const names = meta.previousNames ? [...meta.previousNames] : [];
        if (!names.includes(meta.lastName)) names.push(meta.lastName);
        meta.previousNames = names.slice(-10);
      }
      meta.lastName = data.personaname;

      if (typeof data.lastlogon === "number" && data.lastlogon > 0) {
        meta.lastLogon = Math.max(meta.lastLogon ?? 0, data.lastlogon * 1000);
      }
      if (typeof data.lastlogoff === "number" && data.lastlogoff > 0) {
        meta.lastLogoff = Math.max(meta.lastLogoff ?? 0, data.lastlogoff * 1000);
      }

      const online = data.personastate !== 0;
      if (!meta.online && online) {
        meta.activeSince = now;
        meta.lastJoin = now;
      } else if (meta.online && !online) {
        if (meta.activeSince) {
          sessions.push({ start: meta.activeSince, end: now });
        }
        meta.lastLeave = now;
        meta.activeSince = undefined;
      }
      meta.online = online;
      meta.sessions = sessions.slice(-40);
      meta.lastSeen = now;
      return meta;
    });
  }

  function savePlayerMeta(steamid: string) {
    updatePlayerMeta(steamid, (prev) => ({
      ...prev,
      note: draftNote.trim() || undefined,
      group: draftGroup.trim() || undefined,
    }));
    setEditingPlayerId(null);
  }

  function startEditingPlayer(player: Player) {
    const meta = playerMetaRef.current[player.steamid] ?? {};
    setDraftNote(meta.note ?? "");
    setDraftGroup(meta.group ?? "");
    setEditingPlayerId(player.steamid);
  }

  function formatDateTime(timestamp: number): string {
    return new Date(timestamp).toLocaleString(t ? "ru-RU" : "en-US", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function playerSessions(meta: PlayerMeta | undefined): PlayerSession[] {
    if (!meta) return [];
    const list = meta.sessions ? [...meta.sessions] : [];
    if (meta.online && meta.activeSince) {
      list.push({ start: meta.activeSince, end: Date.now() });
    }
    return list;
  }

  const t = language === "ru";
  const currentTheme =
    themeOptions.find((option) => option.id === theme) ?? themeOptions[0];

  function openTab(nextTab: Tab) {
    if (!accessReady) return;

    if (nextTab === "admin" && !isAdmin) {
      return;
    }

    setTab(nextTab);
  }

  useEffect(() => {
    if (!accessReady) return;

    if (!isAdmin && tab === "admin") {
      setTab("account");
    }
  }, [accessReady, isAdmin, tab]);

  useEffect(() => {
    localStorage.setItem("rust-track-players", JSON.stringify(players));
  }, [players]);

  function extractSteamId(value: string): string | null {
    const match = value.match(/\d{17}/);
    return match ? match[0] : null;
  }

  async function fetchPlayers(ids: string[]) {
    if (ids.length === 0) return;
    const uniqueIds = Array.from(new Set(ids));

    setPlayers((prev) =>
      prev.map((p) =>
        uniqueIds.includes(p.steamid)
          ? { ...p, loading: true, error: undefined }
          : p
      )
    );

    try {
      const data = await fetchSteamPlayers(uniqueIds);
      const byId = new Map(data.map((item) => [item.steamid, item]));
      const previousNames = new Map(
        playersRef.current.map((player) => [player.steamid, player.personaname])
      );

      data.forEach((item) =>
        observePlayer(item, previousNames.get(item.steamid))
      );

      setPlayers((prev) =>
        prev.map((p) => {
          if (!uniqueIds.includes(p.steamid)) return p;

          const fresh = byId.get(p.steamid);
          return fresh
            ? { ...fresh, loading: false }
            : {
                ...p,
                loading: false,
                error: t
                  ? "Игрок не найден или профиль недоступен"
                  : "Player not found or profile is unavailable",
              };
        })
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      setPlayers((prev) =>
        prev.map((p) =>
          uniqueIds.includes(p.steamid)
            ? { ...p, loading: false, error: message }
            : p
        )
      );
    }
  }

  async function addPlayer() {
    const id = extractSteamId(search.trim());

    if (!id) {
      setMessage(
        t
          ? "Введи корректный SteamID64 или ссылку с 17-значным ID."
          : "Enter a valid SteamID64 or a profile URL containing the 17-digit ID."
      );
      return;
    }

    if (players.some((p) => p.steamid === id)) {
      setMessage(
        t ? "Этот игрок уже закреплён." : "Player is already pinned."
      );
      setSearch("");
      return;
    }

    const placeholder: Player = {
      steamid: id,
      personaname: id,
      avatarfull: "",
      profileurl: `https://steamcommunity.com/profiles/${id}`,
      personastate: 0,
      loading: true,
    };

    setPlayers((prev) => [...prev, placeholder]);
    setSearch("");
    setMessage("");
    setSearching(true);

    await fetchPlayers([id]);

    setSearching(false);
    setAddPanelOpen(false);
  }

  function addCustomGroup() {
    const name = draftNewGroup.trim();
    if (!name) return;
    setCustomGroups((prev) =>
      prev.includes(name) ? prev : [...prev, name].sort((a, b) => a.localeCompare(b))
    );
    setDraftNewGroup("");
    setGroupPanelOpen(false);
    setCollapsedGroups((prev) => ({ ...prev, __groups__: false }));
  }

  function toggleGroupSection(key: string) {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function refreshAll() {
    await fetchPlayers(players.map((player) => player.steamid));
  }

  useEffect(() => {
    if (players.length === 0) return;

    const timer = window.setInterval(() => {
      refreshAll();
    }, 30000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players.map((p) => p.steamid).join(",")]);

  function removePlayer(id: string) {
    setPlayers((prev) => prev.filter((p) => p.steamid !== id));
  }

  const now = clock;

  const presenceCounts = players.reduce(
    (counts, player) => {
      const presence = playerPresence(player);
      if (presence === "online") counts.online += 1;
      if (presence === "offline") counts.offline += 1;
      return counts;
    },
    { online: 0, offline: 0 }
  );

  const presenceRank = (player: Player) => {
    const presence = playerPresence(player);
    if (presence === "online") return 0;
    if (presence === "loading" || presence === "error") return 1;
    return 2;
  };

  const activityTime = (player: Player) => {
    const meta = playerMeta[player.steamid];
    return Math.max(
      lastJoinAt(meta) ?? 0,
      lastLeaveAt(meta) ?? 0,
      meta?.activeSince ?? 0
    );
  };

  const sortedPlayers = [...players].sort((left, right) => {
    if (playersSort === "name") {
      return left.personaname.localeCompare(right.personaname, language);
    }
    if (playersSort === "recent") {
      return (
        activityTime(right) - activityTime(left) ||
        left.personaname.localeCompare(right.personaname, language)
      );
    }
    return (
      presenceRank(left) - presenceRank(right) ||
      activityTime(right) - activityTime(left) ||
      left.personaname.localeCompare(right.personaname, language)
    );
  });

  const visiblePlayers = sortedPlayers.filter((player) => {
    if (playersFilter === "all") return true;
    return playerPresence(player) === playersFilter;
  });

  const allGroupNames = Array.from(
    new Set([
      ...customGroups,
      ...players
        .map((player) => playerMeta[player.steamid]?.group?.trim() ?? "")
        .filter((group): group is string => group.length > 0),
    ])
  ).sort((left, right) => left.localeCompare(right, language));

  const ungroupedPlayers = visiblePlayers.filter(
    (player) => !playerMeta[player.steamid]?.group?.trim()
  );
  const groupedPlayers = visiblePlayers.filter(
    (player) => !!playerMeta[player.steamid]?.group?.trim()
  );

  const renderPlayerRow = (player: Player) => {
    const meta = playerMeta[player.steamid];
    const presence = playerPresence(player);
    const editing = editingPlayerId === player.steamid;
    const historyShown = !!openHistory[player.steamid];
    const detailsOpen = historyShown || editing;
    const sessions = playerSessions(meta);
    const totalOnline = sessions.reduce(
      (sum, session) => sum + (session.end - session.start),
      0
    );
    const previousNames = meta?.previousNames ?? [];
    const previousName = previousNames[previousNames.length - 1];
    const joinAt = lastJoinAt(meta);
    const leaveAt = lastLeaveAt(meta);
    const onlineSince = meta?.activeSince ?? meta?.lastJoin ?? joinAt;

    let pillClass = "ptr-pill-offline";
    let pillLabel = t ? "Не в сети" : "Offline";
    let timeLabel = leaveAt
      ? t
        ? `вышел ${formatRelativeTime(leaveAt, language, now)}`
        : `left ${formatRelativeTime(leaveAt, language, now)}`
      : "";

    if (presence === "loading") {
      pillClass = "ptr-pill-unknown";
      pillLabel = t ? "Статус уточняется" : "Checking status";
      timeLabel = t ? "Обновление..." : "Updating...";
    } else if (presence === "error") {
      pillClass = "ptr-pill-error";
      pillLabel = t ? "Ошибка" : "Error";
      timeLabel = "";
    } else if (presence === "online") {
      pillClass = "ptr-pill-online";
      pillLabel = t ? "В сети" : "Online";
      timeLabel = onlineSince
        ? formatOnlineSpan(onlineSince, language, now)
        : "";
    }

    const toggleDetails = () => {
      setOpenHistory((prev) => {
        const nextOpen = !prev[player.steamid];
        if (!nextOpen && editingPlayerId === player.steamid) {
          setEditingPlayerId(null);
        }
        return { ...prev, [player.steamid]: nextOpen };
      });
    };

    return (
      <div
        key={player.steamid}
        className={`ptr-row ${detailsOpen ? "ptr-row-open" : ""}`}
      >
        <div className="ptr-row-main">
          {player.avatarfull ? (
            <img
              className="ptr-avatar"
              src={player.avatarfull}
              alt={`Steam avatar: ${player.personaname}`}
              loading="lazy"
            />
          ) : (
            <div className="ptr-avatar ptr-avatar-empty" aria-hidden="true">
              <Icon name="user" size={18} />
            </div>
          )}

          <div className="ptr-identity">
            <div className="ptr-name-line">
              <strong className="ptr-name">{player.personaname}</strong>
              {previousName && !player.loading && (
                <span
                  className="ptr-was"
                  title={
                    t
                      ? `Прежний ник: ${previousName}`
                      : `Previous nickname: ${previousName}`
                  }
                >
                  {t ? "был" : "was"} {previousName}
                </span>
              )}
            </div>

            {player.error ? (
              <span className="ptr-subline ptr-error">{player.error}</span>
            ) : player.gameextrainfo ? (
              <span className="ptr-subline ptr-playing">
                {t ? "Играет: " : "Playing: "}
                {player.gameextrainfo}
              </span>
            ) : meta?.note ? (
              <span className="ptr-subline ptr-note-preview">
                <Icon name="note" size={11} />
                <span>{meta.note}</span>
              </span>
            ) : meta?.group ? (
              <span className="ptr-subline ptr-group-preview">
                {meta.group}
              </span>
            ) : null}
          </div>

          <div className="ptr-status-block">
            <span className={`ptr-pill ${pillClass}`}>
              <span className="ptr-pill-dot" aria-hidden="true" />
              {pillLabel}
            </span>
            {timeLabel && (
              <span className="ptr-status-time num">{timeLabel}</span>
            )}
          </div>

          <div className="ptr-row-actions">
            <button
              type="button"
              className={`ptr-icon-btn ${editing ? "ptr-icon-active" : ""}`}
              onClick={() => {
                if (editing) {
                  setEditingPlayerId(null);
                } else {
                  startEditingPlayer(player);
                  setOpenHistory((prev) => ({
                    ...prev,
                    [player.steamid]: true,
                  }));
                }
              }}
              title={t ? "Заметка и группа" : "Note and group"}
              aria-label={
                t
                  ? `Заметка и группа: ${player.personaname}`
                  : `Note and group: ${player.personaname}`
              }
              aria-pressed={editing}
            >
              <Icon name="note" size={15} />
            </button>
            <button
              type="button"
              className="ptr-icon-btn ptr-icon-danger"
              onClick={() => removePlayer(player.steamid)}
              title={t ? "Удалить" : "Remove"}
              aria-label={
                t
                  ? `Удалить ${player.personaname}`
                  : `Remove ${player.personaname}`
              }
            >
              <Icon name="trash" size={15} />
            </button>
            <button
              type="button"
              className={`ptr-chevron-btn ${detailsOpen ? "open" : ""}`}
              onClick={toggleDetails}
              title={t ? "Подробнее" : "Details"}
              aria-label={
                t
                  ? `Подробнее об игроке ${player.personaname}`
                  : `Details for ${player.personaname}`
              }
              aria-expanded={detailsOpen}
            >
              <Icon name="chevronDown" size={16} />
            </button>
          </div>
        </div>

        {detailsOpen && (
          <div className="ptr-details">
            <div className="ptr-details-grid">
              <div className="ptr-detail">
                <span>{t ? "Последний заход в игру" : "Last joined"}</span>
                <strong>{joinAt ? formatDateTime(joinAt) : "—"}</strong>
                {joinAt && (
                  <em>{formatRelativeTime(joinAt, language, now)}</em>
                )}
              </div>

              <div className="ptr-detail">
                <span>
                  {presence === "online"
                    ? t
                      ? "В сети с"
                      : "Online since"
                    : t
                      ? "Последний выход"
                      : "Last left"}
                </span>
                <strong>
                  {(presence === "online" ? onlineSince : leaveAt)
                    ? formatDateTime(
                        (presence === "online"
                          ? onlineSince
                          : leaveAt) as number
                      )
                    : "—"}
                </strong>
                {(presence === "online" ? onlineSince : leaveAt) && (
                  <em>
                    {formatRelativeTime(
                      (presence === "online"
                        ? onlineSince
                        : leaveAt) as number,
                      language,
                      now
                    )}
                  </em>
                )}
              </div>

              <div className="ptr-detail">
                <span>{t ? "Всего в сети" : "Total online"}</span>
                <strong>{formatDuration(totalOnline / 1000, language)}</strong>
              </div>

              <div className="ptr-detail">
                <span>{t ? "Сессий" : "Sessions"}</span>
                <strong className="num">{sessions.length}</strong>
              </div>

              <div className="ptr-detail ptr-detail-wide">
                <span>SteamID</span>
                <strong className="num">{player.steamid}</strong>
              </div>

              <div className="ptr-detail ptr-detail-wide">
                <span>{t ? "Прежние ники" : "Previous names"}</span>
                <strong>
                  {previousNames.length > 0
                    ? [...previousNames].reverse().join(", ")
                    : "—"}
                </strong>
              </div>
            </div>

            {meta?.note && !editing && (
              <div className="ptr-detail-note">
                <Icon name="note" size={13} />
                <span>{meta.note}</span>
              </div>
            )}

            {editing && (
              <div className="ptr-editor">
                <input
                  className="tool-input"
                  list="ptr-group-options"
                  value={draftGroup}
                  onChange={(e) => setDraftGroup(e.target.value)}
                  placeholder={
                    t
                      ? "Группа или клан (необязательно)"
                      : "Group or clan (optional)"
                  }
                  aria-label={t ? "Группа игрока" : "Player group"}
                  maxLength={40}
                />
                <textarea
                  className="tool-input"
                  rows={2}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder={
                    t
                      ? "Заметка: где живёт, когда играет, чем опасен..."
                      : "Note: base location, play time, threat level..."
                  }
                  aria-label={t ? "Заметка об игроке" : "Player note"}
                  maxLength={300}
                />
                <div className="ptr-editor-actions">
                  <button
                    type="button"
                    className="primary-button small-button"
                    onClick={() => savePlayerMeta(player.steamid)}
                  >
                    <Icon name="check" size={14} />
                    {t ? "Сохранить" : "Save"}
                  </button>
                  <button
                    type="button"
                    className="ghost-button small-button"
                    onClick={() => setEditingPlayerId(null)}
                  >
                    {t ? "Отмена" : "Cancel"}
                  </button>
                </div>
              </div>
            )}

            {sessions.length > 0 && (
              <ul className="ptr-session-list">
                {sessions
                  .slice(-5)
                  .reverse()
                  .map((session, index) => (
                    <li key={`${session.start}-${index}`}>
                      <span className="num">
                        {formatDateTime(session.start)} —{" "}
                        {formatDateTime(session.end)}
                      </span>
                      <strong className="num">
                        {formatDuration(
                          Math.max(1, (session.end - session.start) / 1000),
                          language
                        )}
                      </strong>
                    </li>
                  ))}
              </ul>
            )}

            <p className="ptr-details-hint">
              {t
                ? "История заходов и ников копится, пока приложение открыто и периодически обновляет игрока."
                : "Join and nickname history accumulates while the app is open and refreshing the player."}
            </p>
          </div>
        )}
      </div>
    );
  };

  if (authLoading) {
    return (
      <>
        <Snowfall enabled={newYearMode} />
        <div className="auth-screen">
          <div className="auth-card">
            <FestiveLogo className="auth-logo" festive={newYearMode} />
            <h1>RUST TRACK</h1>
            <p className="auth-description">
              {t ? "Проверяем авторизацию..." : "Checking authorization..."}
            </p>
          </div>
        </div>
      </>
    );
  }

  if (!session) {
    return (
      <>
        <Snowfall enabled={newYearMode} />
        <Auth
          festive={newYearMode}
          onAuthenticated={async () => {
            const { data } = await supabase.auth.getSession();
            setSession(data.session);
          }}
        />
      </>
    );
  }

  return (
    <RaidAlarmProvider
      language={language}
      onOpenShield={() => setTab("alarm")}
    >
      <Snowfall enabled={newYearMode} />
      <div className="app-shell">
        <main className="main-content">
        <header className="topbar">
          <div className="brand">
            <FestiveLogo className="brand-mark" festive={newYearMode} />
            <div>
              <div className="brand-name">RUST TRACK</div>
              <div className="brand-version">DESKTOP APPLICATION</div>
            </div>
          </div>

          <div className="topbar-account">
            <div className="system-status" title={session.user.email}>
              <span className="status-dot" aria-hidden="true" />
              <span className="system-status-email">{session.user.email}</span>
            </div>
          </div>
        </header>

        {!accessReady && (
          <section className="page" aria-busy="true">
            <div className="panel admin-state" role="status">
              <Icon name="shield" size={28} />
              <span>{t ? "Проверка доступа..." : "Checking access..."}</span>
            </div>
          </section>
        )}

        {accessReady && tab === "alarm" && (
          <RaidAlarmPage language={language} />
        )}

        {accessReady && tab === "players" && (
          <section className="page players-page" aria-labelledby="players-title">
            <div className="ptr-header">
              <div className="ptr-header-text">
                <h1 id="players-title">
                  {t ? "Трекер игроков" : "Player Tracker"}
                </h1>
                <p>
                  {t
                    ? "Статус, последний заход в игру и история ников игроков."
                    : "Status, last game join and nickname history of players."}
                </p>
              </div>

              <div className="ptr-header-actions">
                <button
                  type="button"
                  className={`ptr-btn ptr-btn-secondary ${
                    groupPanelOpen ? "ptr-btn-open" : ""
                  }`}
                  onClick={() => {
                    setGroupPanelOpen((open) => !open);
                    setAddPanelOpen(false);
                  }}
                  aria-expanded={groupPanelOpen}
                >
                  <Icon name="folderPlus" size={15} />
                  {t ? "Новая группа" : "New group"}
                </button>

                <button
                  type="button"
                  className={`ptr-btn ptr-btn-primary ${
                    addPanelOpen ? "ptr-btn-open" : ""
                  }`}
                  onClick={() => {
                    setAddPanelOpen((open) => !open);
                    setGroupPanelOpen(false);
                    setMessage("");
                  }}
                  aria-expanded={addPanelOpen}
                >
                  <Icon name="userPlus" size={15} />
                  {t ? "Добавить игрока" : "Add player"}
                </button>
              </div>
            </div>

            {addPanelOpen && (
              <div className="panel ptr-form-panel">
                <label className="field-label" htmlFor="player-search">
                  {t ? "STEAM ID ИЛИ ССЫЛКА НА ПРОФИЛЬ" : "STEAM ID OR PROFILE URL"}
                </label>

                <div className="search-row">
                  <div className="search-input-wrap">
                    <Icon name="search" size={17} className="search-icon" />
                    <input
                      id="player-search"
                      value={search}
                      autoFocus
                      onChange={(e) => {
                        setSearch(e.target.value);
                        if (message) setMessage("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addPlayer();
                      }}
                      placeholder={
                        t
                          ? "Введи Steam ID64 или ссылку на профиль..."
                          : "Enter Steam ID64 or profile URL..."
                      }
                    />
                  </div>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={addPlayer}
                    disabled={searching}
                  >
                    <Icon name="plus" size={16} />
                    {t ? "Добавить" : "Add player"}
                  </button>
                </div>

                <div className="helper-text">
                  {t
                    ? "Поддерживается Steam ID64 и ссылка на профиль Steam. Игроки автоматически обновляются каждые 30 секунд."
                    : "Steam ID64 and Steam profile URLs are supported. Players refresh automatically every 30 seconds."}
                </div>

                {message && (
                  <div className="notice notice-inline" role="status">
                    <Icon name="info" size={16} className="notice-icon" />
                    <span>{message}</span>
                  </div>
                )}
              </div>
            )}

            {groupPanelOpen && (
              <div className="panel ptr-form-panel">
                <label className="field-label" htmlFor="group-name">
                  {t ? "НАЗВАНИЕ НОВОЙ ГРУППЫ" : "NEW GROUP NAME"}
                </label>

                <div className="search-row">
                  <div className="search-input-wrap">
                    <Icon name="folderPlus" size={17} className="search-icon" />
                    <input
                      id="group-name"
                      value={draftNewGroup}
                      autoFocus
                      onChange={(e) => setDraftNewGroup(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addCustomGroup();
                      }}
                      placeholder={
                        t ? "Например, клан или команда..." : "For example, clan or team..."
                      }
                      maxLength={40}
                    />
                  </div>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={addCustomGroup}
                    disabled={!draftNewGroup.trim()}
                  >
                    <Icon name="plus" size={16} />
                    {t ? "Создать" : "Create"}
                  </button>
                </div>

                <div className="helper-text">
                  {t
                    ? "Группа появится в списке ниже. Назначить игрока в группу можно через заметку в его карточке."
                    : "The group appears in the list below. Assign a player to a group via the note editor in their card."}
                </div>
              </div>
            )}

            <div className="ptr-toolbar">
              <div
                className="ptr-tabs"
                role="tablist"
                aria-label={t ? "Фильтр игроков" : "Player filter"}
              >
                {[
                  {
                    id: "all" as const,
                    label: t ? "Все" : "All",
                    count: players.length,
                    tone: "",
                  },
                  {
                    id: "online" as const,
                    label: t ? "В сети" : "Online",
                    count: presenceCounts.online,
                    tone: "online",
                  },
                  {
                    id: "offline" as const,
                    label: t ? "Не в сети" : "Offline",
                    count: presenceCounts.offline,
                    tone: "offline",
                  },
                ].map((filterTab) => (
                  <button
                    type="button"
                    role="tab"
                    key={filterTab.id}
                    aria-selected={playersFilter === filterTab.id}
                    className={`ptr-tab ${
                      playersFilter === filterTab.id ? "active" : ""
                    }`}
                    onClick={() => setPlayersFilter(filterTab.id)}
                  >
                    {filterTab.tone && (
                      <span
                        className={`ptr-tab-dot ptr-tab-dot-${filterTab.tone}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{filterTab.label}</span>
                    <span className="ptr-tab-count num">{filterTab.count}</span>
                  </button>
                ))}
              </div>

              <label className="ptr-sort">
                <Icon name="sort" size={14} />
                <span className="ptr-sort-label">
                  {t ? "Сортировка" : "Sorting"}
                </span>
                <select
                  value={playersSort}
                  onChange={(e) =>
                    setPlayersSort(
                      e.target.value as "status" | "recent" | "name"
                    )
                  }
                >
                  <option value="status">
                    {t ? "Сначала в сети" : "Online first"}
                  </option>
                  <option value="recent">
                    {t ? "Недавно активны" : "Recently active"}
                  </option>
                  <option value="name">
                    {t ? "По имени" : "By name"}
                  </option>
                </select>
                <Icon
                  name="chevronDown"
                  size={13}
                  className="ptr-sort-chevron"
                />
              </label>
            </div>

            <datalist id="ptr-group-options">
              {allGroupNames.map((groupName) => (
                <option key={groupName} value={groupName} />
              ))}
            </datalist>

            {players.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon" aria-hidden="true">
                  <Icon name="users" size={32} />
                </div>
                <h3>{t ? "Пока нет игроков" : "No players yet"}</h3>
                <p>
                  {t
                    ? "Нажми «Добавить игрока» и вставь SteamID64 или ссылку на профиль."
                    : "Click “Add player” and paste a SteamID64 or profile URL."}
                </p>
              </div>
            ) : visiblePlayers.length === 0 ? (
              <div className="ptr-empty-filter">
                <Icon name="users" size={20} />
                <span>
                  {t
                    ? "В этой категории пока нет игроков."
                    : "No players in this category yet."}
                </span>
                <button
                  type="button"
                  className="ghost-button small-button"
                  onClick={() => setPlayersFilter("all")}
                >
                  {t ? "Показать всех" : "Show all"}
                </button>
              </div>
            ) : (
              <div className="ptr-groups">
                {ungroupedPlayers.length > 0 && (
                  <div className="ptr-group-section">
                    <button
                      type="button"
                      className="ptr-group-header"
                      onClick={() => toggleGroupSection("__none__")}
                      aria-expanded={!collapsedGroups.__none__}
                    >
                      <Icon
                        name="chevronDown"
                        size={14}
                        className={`ptr-group-chevron ${
                          collapsedGroups.__none__ ? "collapsed" : ""
                        }`}
                      />
                      <span className="ptr-group-title">
                        {t ? "Без группы" : "Ungrouped"}
                      </span>
                      <span className="ptr-group-count num">
                        <Icon name="user" size={11} />
                        {ungroupedPlayers.length}
                      </span>
                    </button>

                    {!collapsedGroups.__none__ && (
                      <div className="ptr-group-body">
                        {ungroupedPlayers.map(renderPlayerRow)}
                      </div>
                    )}
                  </div>
                )}

                {allGroupNames.length > 0 && (
                  <div className="ptr-group-section">
                    <button
                      type="button"
                      className="ptr-group-header"
                      onClick={() => toggleGroupSection("__groups__")}
                      aria-expanded={!collapsedGroups.__groups__}
                    >
                      <Icon
                        name="chevronDown"
                        size={14}
                        className={`ptr-group-chevron ${
                          collapsedGroups.__groups__ ? "collapsed" : ""
                        }`}
                      />
                      <span className="ptr-group-title">
                        {t ? "Группы" : "Groups"}
                      </span>
                      <span className="ptr-group-count num">
                        <Icon name="user" size={11} />
                        {groupedPlayers.length}
                      </span>
                    </button>

                    {!collapsedGroups.__groups__ && (
                      <div className="ptr-group-body">
                        {allGroupNames.map((groupName) => {
                          const groupPlayers = groupedPlayers.filter(
                            (player) =>
                              playerMeta[player.steamid]?.group?.trim() ===
                              groupName
                          );

                          return (
                            <div className="ptr-subgroup" key={groupName}>
                              <div className="ptr-subgroup-title">
                                <span>{groupName}</span>
                                <em className="num">{groupPlayers.length}</em>
                              </div>

                              {groupPlayers.length > 0 ? (
                                groupPlayers.map(renderPlayerRow)
                              ) : (
                                <div className="ptr-group-empty">
                                  {t ? "Нет игроков" : "No players"}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="notice" role="note">
              <Icon name="info" size={16} className="notice-icon" />
              <span>
                {t
                  ? "Данные загружаются через защищённый сервер RUST TRACK. Обновление каждые 30 секунд. Последний заход, история ников, заметки, группы и сессии хранятся локально на этом ПК."
                  : "Data is loaded through the secure RUST TRACK server. Refresh every 30 seconds. Last join, nickname history, notes, groups and sessions are stored locally on this PC."}
              </span>
            </div>
          </section>
        )}

        {accessReady && tab === "account" && session?.user && (
          <Account
            user={session.user}
            onOpenAdmin={() => setTab("admin")}
          />
        )}
        {accessReady && tab === "questions" && (
          <QuestionsPage user={session.user} language={language} />
        )}
        {accessReady && tab === "admin" && isAdmin && (
          <AdminPanel userId={session.user.id} />
        )}
        {accessReady && tab === "raid" && <RaidCalculator language={language} />}
        {accessReady && tab === "items" && <ItemsPage language={language} />}
        {accessReady && tab === "recycler" && (
          <RecyclerPage language={language} />
        )}
        {accessReady && tab === "cameras" && (
          <CamerasPage language={language} />
        )}
        {accessReady && tab === "decay" && <DecayPage language={language} />}
        {accessReady && tab === "breeding" && (
          <BreedingPage language={language} />
        )}
        {tab === "settings" && (
          <section className="page" aria-labelledby="settings-title">
            <div className="page-heading">
              <div>
                <div className="eyebrow">APPLICATION</div>
                <h1 id="settings-title">
                  {t ? "Настройки" : "Settings"}
                </h1>
                <p>
                  {t
                    ? "Настрой Rust Track под себя."
                    : "Customize your Rust Track experience."}
                </p>
              </div>

              <div className="heading-icon" aria-hidden="true">
                <Icon name="settings" size={26} />
              </div>
            </div>

            <div className="panel settings-block">
              <div className="settings-block-heading">
                <Icon name="globe" size={18} />
                <h2>{t ? "Язык интерфейса" : "Interface language"}</h2>
              </div>
              <p>
                {t ? "Выбери язык приложения." : "Choose application language."}
              </p>

              <div
                className="language-options"
                role="group"
                aria-label={t ? "Язык интерфейса" : "Interface language"}
              >
                <button
                  type="button"
                  className={language === "ru" ? "language-active" : ""}
                  aria-pressed={language === "ru"}
                  onClick={() => setLanguage("ru")}
                >
                  <span aria-hidden="true">RU</span>
                  Русский
                </button>

                <button
                  type="button"
                  className={language === "en" ? "language-active" : ""}
                  aria-pressed={language === "en"}
                  onClick={() => setLanguage("en")}
                >
                  <span aria-hidden="true">EN</span>
                  English
                </button>
              </div>
            </div>

            <div className="panel settings-block">
              <div className="settings-block-heading">
                <Icon name="palette" size={18} />
                <h2>{t ? "Тема оформления" : "Appearance"}</h2>
              </div>
              <p>
                {t
                  ? "Выбери тему приложения — она сохранится автоматически."
                  : "Choose an app theme — it is saved automatically."}
              </p>

              <div
                className="theme-grid"
                role="group"
                aria-label={t ? "Тема оформления" : "Appearance"}
              >
                {themeOptions.map((option) => {
                  const active = theme === option.id;

                  return (
                    <button
                      type="button"
                      key={option.id}
                      className={`theme-option ${
                        active ? "theme-active" : ""
                      }`}
                      aria-pressed={active}
                      onClick={() => setTheme(option.id)}
                    >
                      <span
                        className={`theme-preview theme-preview-${option.id}`}
                        aria-hidden="true"
                      >
                        <span className="theme-preview-sidebar" />
                        <span className="theme-preview-body">
                          <span className="theme-preview-line" />
                          <span className="theme-preview-line short" />
                          <span className="theme-preview-accent" />
                        </span>
                      </span>

                      <span className="theme-option-text">
                        <span className="theme-option-name">
                          {t ? option.ru : option.en}
                          {active && <Icon name="check" size={14} />}
                        </span>
                        <span className="theme-option-desc">
                          {t ? option.descRu : option.descEn}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="panel settings-block">
              <div className="settings-block-heading">
                <Icon name="snowflake" size={18} />
                <h2>{t ? "Новогодний режим" : "New Year mode"}</h2>
              </div>
              <p>
                {t
                  ? "Новогодняя шапка на логотипе и падающие снежинки. Режим включён по умолчанию и сохраняется автоматически."
                  : "Festive logo hat and falling snowflakes. Enabled by default and saved automatically."}
              </p>

              <div className="snowflakes-toggle-row">
                <div className="snowflakes-toggle-text">
                  <strong>{t ? "Новогодний режим" : "New Year mode"}</strong>
                  <span>
                    {newYearMode
                      ? t
                        ? "Включён"
                        : "On"
                      : t
                        ? "Выключен"
                        : "Off"}
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={newYearMode}
                  aria-label={
                    t ? "Включить новогодний режим" : "Toggle New Year mode"
                  }
                  className={`switch-button ${
                    newYearMode ? "switch-on" : ""
                  }`}
                  onClick={() => setNewYearMode((value) => !value)}
                >
                  <span className="switch-knob" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="panel settings-block">
              <div className="settings-block-heading">
                <Icon name="send" size={18} />
                <h2>{t ? "Telegram-канал" : "Telegram channel"}</h2>
              </div>
              <p>
                {t
                  ? "Новости проекта, обновления и анонсы — в официальном Telegram-канале RUST TRACK."
                  : "Project news, updates and announcements are in the official RUST TRACK Telegram channel."}
              </p>

              <div className="telegram-link-row">
                <div className="support-info">
                  <span className="support-label">Telegram</span>
                  <strong className="support-value">@rusttrack</strong>
                </div>

                <a
                  className="primary-button telegram-link-button"
                  href={TELEGRAM_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    event.preventDefault();
                    void openExternalLink(TELEGRAM_URL);
                  }}
                >
                  <Icon name="send" size={15} />
                  {t ? "Открыть канал" : "Open channel"}
                </a>
              </div>
            </div>

            <div className="panel settings-block support-block">
              <div className="settings-block-heading">
                <Icon name="heart" size={18} />
                <h2>{t ? "Поддержать автора" : "Support the author"}</h2>
              </div>
              <p>
                {t
                  ? "RUST TRACK бесплатен для всех. Если хочешь поддержать развитие проекта, можно перевести любую сумму по реквизитам ниже."
                  : "RUST TRACK is free for everyone. If you would like to support the project, you can send a donation using the details below."}
              </p>

              <div className="support-list">
                <div className="support-row">
                  <div className="support-info">
                    <span className="support-label">Bank Card (Russia)</span>
                    <strong className="support-value num">
                      {SUPPORT_CARD}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="ghost-button support-copy"
                    onClick={async () => {
                      const ok = await copyToClipboard(SUPPORT_CARD_DIGITS);
                      setSupportCopied(ok);
                      if (ok) {
                        window.setTimeout(() => setSupportCopied(false), 1800);
                      }
                    }}
                  >
                    <Icon
                      name={supportCopied ? "check" : "copy"}
                      size={16}
                    />
                    {supportCopied
                      ? t
                        ? "Скопировано"
                        : "Copied"
                      : t
                        ? "Копировать"
                        : "Copy"}
                  </button>
                </div>

                <div className="support-row support-row-soon">
                  <div className="support-info">
                    <span className="support-label">USDT</span>
                    <strong className="support-value">
                      {t ? "Скоро..." : "Soon..."}
                    </strong>
                  </div>
                </div>

                <div className="support-row support-row-soon">
                  <div className="support-info">
                    <span className="support-label">TON</span>
                    <strong className="support-value">
                      {t ? "Скоро..." : "Soon..."}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="panel settings-panel">
              <h2>RUST TRACK</h2>
              <p>Desktop Application · Version {APP_VERSION}</p>

              <div className="settings-line">
                <span>{t ? "Тема оформления" : "Appearance"}</span>
                <strong>{t ? currentTheme.ru : currentTheme.en}</strong>
              </div>

              <div className="settings-line">
                <span>{t ? "Язык интерфейса" : "Interface language"}</span>
                <strong>{language === "ru" ? "Русский" : "English"}</strong>
              </div>

              <div className="settings-line">
                <span>{t ? "Новогодний режим" : "New Year mode"}</span>
                <strong>
                  {newYearMode
                    ? t
                      ? "Включён"
                      : "On"
                    : t
                      ? "Выключен"
                      : "Off"}
                </strong>
              </div>
            </div>
          </section>
        )}

        <footer className="footer">
          <span>RUST TRACK © 2026</span>
          <span>BUILT FOR RUST PLAYERS</span>
        </footer>
      </main>

      <aside className="sidebar">
        <FestiveLogo className="sidebar-logo" festive={newYearMode} />
        <div className="sidebar-divider" />

        {navItems.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`nav-button ${tab === item.id ? "active" : ""}`}
            onClick={() => openTab(item.id)}
            title={t ? item.ru : item.en}
            aria-label={t ? item.ru : item.en}
            aria-current={tab === item.id ? "page" : undefined}
          >
            <Icon name={item.icon} size={21} />
            {item.id === "alarm" && <RaidAlarmNavDot />}
          </button>
        ))}

        {isAdmin && (
          <button
            type="button"
            className={`nav-button ${tab === "admin" ? "active" : ""}`}
            onClick={() => openTab("admin")}
            title="Админ-панель"
            aria-label="Админ-панель"
            aria-current={tab === "admin" ? "page" : undefined}
          >
            <Icon name="shield" size={21} />
          </button>
        )}

        <div className="sidebar-spacer" />

        <button
          type="button"
          className={`nav-button ${tab === "questions" ? "active" : ""}`}
          onClick={() => openTab("questions")}
          title={t ? "Задать вопрос" : "Ask a question"}
          aria-label={t ? "Задать вопрос" : "Ask a question"}
          aria-current={tab === "questions" ? "page" : undefined}
        >
          <Icon name="message" size={21} />
        </button>

        <button
          type="button"
          className={`nav-button ${tab === "settings" ? "active" : ""}`}
          onClick={() => setTab("settings")}
          title={t ? "Настройки" : "Settings"}
          aria-label={t ? "Настройки" : "Settings"}
          aria-current={tab === "settings" ? "page" : undefined}
        >
          <Icon name="settings" size={21} />
        </button>

          <div className="sidebar-version">{APP_VERSION}</div>
        </aside>

        {updateInfo && (
          <a
            className="update-banner"
            href={updateInfo.url}
            target="_blank"
            rel="noreferrer"
            onClick={(event) => {
              event.preventDefault();
              void openExternalLink(updateInfo.url);
            }}
          >
            <span className="update-banner-icon" aria-hidden="true">
              <Icon name="refresh" size={18} />
            </span>
            <span className="update-banner-text">
              <strong>{t ? "Обновите клиент" : "Update available"}</strong>
              <span>
                {t
                  ? `Доступна версия ${updateInfo.version}`
                  : `Version ${updateInfo.version} is available`}
              </span>
            </span>
            <Icon name="send" size={15} className="update-banner-arrow" />
          </a>
        )}
      </div>
    </RaidAlarmProvider>
  );
}

export default App;
