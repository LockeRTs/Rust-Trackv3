import Account from "./Account";
import Auth from "./Auth";
import { supabase } from "./lib/supabase";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

type Tab = "players" | "raid" | "settings" | "account";
type Theme = "default" | "dark" | "light";

type RaidLanguage = "ru" | "en";
type SteamPlayer = {
  steamid: string;
  personaname: string;
  avatarfull: string;
  profileurl: string;
  personastate: number;
  gameextrainfo?: string;
};

type Player = SteamPlayer & {
  error?: string;
  loading?: boolean;
};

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
    <section className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RUST RAID TOOLS</div>
          <h1>{t ? "Калькулятор рейда" : "Raid Calculator"}</h1>
          <p>
            {t
              ? "Рассчитай взрывчатку и серу для уничтожения построек."
              : "Calculate explosives and sulfur needed to raid."}
          </p>
        </div>
        <div className="heading-icon">⌗</div>
      </div>

      <div className="panel raid-calculator">
        <label className="field-label">
          {t ? "ВЫБЕРИ ОБЪЕКТ" : "SELECT TARGET"}
        </label>

        <select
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

        <label className="field-label quantity-label">
          {t ? "КОЛИЧЕСТВО ОБЪЕКТОВ" : "NUMBER OF TARGETS"}
        </label>

        <input
          className="raid-quantity"
          type="number"
          min="1"
          max="999"
          value={quantity}
          onChange={(e) =>
            setQuantity(
              Math.max(1, Math.min(999, Number(e.target.value) || 1))
            )
          }
        />

        <div className="raid-target-info">
          <span>{t ? "Прочность объекта" : "Target health"}</span>
          <strong>{target.hp.toLocaleString("ru-RU")} HP</strong>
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
          <span className="status-dot" />
          {t ? "РАСЧЁТ" : "CALCULATED"}
        </span>
      </div>

      <div className="raid-results">
        {results.map((result) => (
          <div
            className={`raid-result-card ${
              result.id === cheapest.id ? "raid-cheapest" : ""
            }`}
            key={result.id}
          >
            <div className="raid-result-top">
              <strong>{t ? result.ru : result.en}</strong>

              {result.id === cheapest.id && (
                <span className="cheapest-label">
                  {t ? "ВЫГОДНЕЕ" : "CHEAPEST"}
                </span>
              )}
            </div>

            <div className="raid-result-bottom">
              <div>
                <span>{t ? "Количество" : "Quantity"}</span>
                <strong>{result.count}</strong>
              </div>

              <div>
                <span>{t ? "Сера" : "Sulfur"}</span>
                <strong>
                  {result.totalSulfur.toLocaleString("ru-RU")}
                </strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="panel raid-summary">
        <div className="eyebrow">
          {t ? "САМЫЙ ДЕШЁВЫЙ ВАРИАНТ" : "CHEAPEST OPTION"}
        </div>

        <h2>{t ? cheapest.ru : cheapest.en}</h2>

        <div className="raid-summary-number">
          {cheapest.count} {t ? "шт." : "pcs"}
        </div>

        <p>
          {t ? "Необходимая сера:" : "Required sulfur:"}
          <strong>
            {" "}
            {cheapest.totalSulfur.toLocaleString("ru-RU")}
          </strong>
        </p>
      </div>

      <div className="notice">
        <span>ⓘ</span>
        {t
          ? "Расчётные значения для ванильного Rust. На модифицированных серверах значения могут отличаться."
          : "Estimated values for vanilla Rust. Modded servers may differ."}
      </div>
    </section>
  );
}


function App() {
  const [theme, setTheme] = useState<Theme>(() => {
  const saved = localStorage.getItem("rust-track-theme");

  if (saved === "dark" || saved === "light" || saved === "default") {
    return saved;
  }

  return "default";
});

useEffect(() => {
  localStorage.setItem("rust-track-theme", theme);
}, [theme]);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [premiumAccess, setPremiumAccess] = useState(false);
  const [accessLoading, setAccessLoading] = useState(true);
  const [showPremiumModal, setShowPremiumModal] = useState(false);

  // Проверка Premium
  useEffect(() => {
    let active = true;

    async function checkPremium() {
      if (!session?.user?.id) {
        setPremiumAccess(false);
        setAccessLoading(false);
        return;
      }

      setAccessLoading(true);

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("role, is_admin, is_premium, premium")
          .eq("id", session.user.id)
          .maybeSingle();

        if (error) throw error;

        const isAdmin =
          data?.role === "admin" || data?.is_admin === true;

        const hasPremium =
          data?.is_premium === true || data?.premium === true;

        if (active) {
          setPremiumAccess(isAdmin || hasPremium);
        }
      } catch (error) {
        console.error("Ошибка проверки Premium:", error);

        if (active) {
          setPremiumAccess(false);
        }
      } finally {
        if (active) {
          setAccessLoading(false);
        }
      }
    }

    checkPremium();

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

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setAuthLoading(false);
      }
    }).catch(() => {
      if (mounted) setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const [tab, setTab] = useState<Tab>("players");
  const [language, setLanguage] = useState<"ru" | "en">("ru");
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

  const t = language === "ru";
function openTab(nextTab: Tab) {
  if (
    (nextTab === "players" || nextTab === "raid") &&
    !premiumAccess
  ) {
    setShowPremiumModal(true);
    return;
  }

  setTab(nextTab);
}

useEffect(() => {
  if (
    !accessLoading &&
    !premiumAccess &&
    (tab === "players" || tab === "raid")
  ) {
    setTab("account");
    setShowPremiumModal(true);
  }
}, [accessLoading, premiumAccess, tab]);
  useEffect(() => {
    localStorage.setItem("rust-track-players", JSON.stringify(players));
  }, [players]);

  function extractSteamId(value: string): string | null {
    const match = value.match(/\d{17}/);
    return match ? match[0] : null;
  }

  async function fetchPlayer(id: string) {
    setPlayers((prev) =>
      prev.map((p) =>
        p.steamid === id
          ? { ...p, loading: true, error: undefined }
          : p
      )
    );

    try {
      const data = await invoke<SteamPlayer>("get_steam_player", {
        steamId: id,
      });

      setPlayers((prev) =>
        prev.map((p) =>
          p.steamid === id
            ? { ...data, loading: false }
            : p
        )
      );
    } catch (error) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.steamid === id
            ? {
                ...p,
                loading: false,
                error: String(error),
              }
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

    await fetchPlayer(id);

    setSearching(false);
  }

  async function refreshAll() {
    for (const player of players) {
      await fetchPlayer(player.steamid);
    }
  }

  useEffect(() => {
    if (players.length === 0) return;

    const timer = window.setInterval(() => {
      refreshAll();
    }, 30000);

    return () => window.clearInterval(timer);
  }, [players.map((p) => p.steamid).join(",")]);

  function removePlayer(id: string) {
    setPlayers((prev) => prev.filter((p) => p.steamid !== id));
  }

  function getStatus(state: number) {
    const statuses: Record<number, { ru: string; en: string }> = {
      0: { ru: "НЕ В СЕТИ", en: "OFFLINE" },
      1: { ru: "В СЕТИ", en: "ONLINE" },
      2: { ru: "ЗАНЯТ", en: "BUSY" },
      3: { ru: "ОТОШЁЛ", en: "AWAY" },
      4: { ru: "СПИТ", en: "SNOOZE" },
      5: { ru: "ИЩЕТ ОБМЕН", en: "LOOKING TO TRADE" },
      6: { ru: "ИЩЕТ ИГРУ", en: "LOOKING TO PLAY" },
    };

    return statuses[state]?.[language] ?? (t ? "НЕИЗВЕСТНО" : "UNKNOWN");
  }

   if (authLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">R</div>
          <h1>RUST TRACK</h1>
          <p>Проверяем авторизацию...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <Auth
        onAuthenticated={async () => {
          const { data } = await supabase.auth.getSession();
          setSession(data.session);
        }}
      />
    );
  }

  return (
    <div className={`app-shell theme-${theme}`}>
      <main className="main-content">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">R</div>
            <div>
              <div className="brand-name">RUST TRACK</div>
              <div className="brand-version">DESKTOP APPLICATION</div>
            </div>
          </div>

                    <div className="topbar-account">
            <div className="system-status">
              <span className="status-dot" />
              {session.user.email}
            </div>

            <button
              className="primary-button"
              onClick={async () => {
                const { error } = await supabase.auth.signOut();
                if (error) {
                  alert(error.message);
                }
              }}
            >
              Выйти
            </button>
          </div>
        </header>

        {tab === "players" && (
          <section className="page">
            <div className="page-heading">
              <div>
                <div className="eyebrow">PLAYER MONITORING</div>
                <h1>{t ? "Отслеживание игроков" : "Player Tracker"}</h1>
                <p>
                  {t
                    ? "Следи за игровым статусом Steam-игроков."
                    : "Monitor Steam players and their online status."}
                </p>
              </div>

              <div className="heading-icon">◎</div>
            </div>

            <div className="panel search-panel">
              <label className="field-label">
                {t ? "ПОИСК ИГРОКА" : "SEARCH PLAYER"}
              </label>

              <div className="search-row">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addPlayer();
                  }}
                  placeholder={
                    t
                      ? "Введи Steam ID или ссылку на профиль..."
                      : "Enter Steam ID or profile URL..."
                  }
                />

                <button
                  className="primary-button"
                  onClick={addPlayer}
                  disabled={searching}
                >
                  + {t ? "Добавить" : "Add player"}
                </button>
              </div>

              <div className="helper-text">
                {t
                  ? "Поддерживается Steam ID64 и ссылка на профиль Steam."
                  : "Steam ID64 and Steam profile URLs are supported."}
              </div>

              {message && <div className="notice">{message}</div>}
            </div>

            <div className="section-heading">
              <div>
                <h2>{t ? "Закреплённые игроки" : "Pinned players"}</h2>
                <span>
                  {players.length} {t ? "игроков" : "players"}
                </span>
              </div>

              <span className="live-label">
                <span className="status-dot" />
                {t ? "МОНИТОРИНГ" : "MONITORING"}
              </span>
            </div>

            {players.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">♧</div>
                <h3>{t ? "Пока нет игроков" : "No players yet"}</h3>
                <p>
                  {t
                    ? "Найди игрока и добавь его в закреплённые."
                    : "Search for a player and add them to your pinned list."}
                </p>
              </div>
            ) : (
              <div className="player-list">
                {players.map((player) => (
                  <div className="player-card" key={player.steamid}>
                    {player.avatarfull ? (
                      <img
                        className="player-avatar"
                        src={player.avatarfull}
                        alt="Steam avatar"
                      />
                    ) : (
                      <div className="player-avatar">?</div>
                    )}

                    <div className="player-info">
                      <strong>{player.personaname}</strong>
                      <span>{player.steamid}</span>

                      {player.gameextrainfo && (
                        <span className="player-game">
                          {t ? "Играет: " : "Playing: "}
                          {player.gameextrainfo}
                        </span>
                      )}

                      {player.error && (
                        <span className="player-error">
                          {player.error}
                        </span>
                      )}

                      {player.loading && (
                        <span>{t ? "Обновление..." : "Updating..."}</span>
                      )}
                    </div>

                    <div
                      className={
                        player.personastate === 0
                          ? "offline-status"
                          : "online-status"
                      }
                    >
                      <span
                        className={
                          player.personastate === 0
                            ? "status-dot offline-dot"
                            : "status-dot"
                        }
                      />

                      {player.error
                        ? t
                          ? "ОШИБКА"
                          : "ERROR"
                        : getStatus(player.personastate)}
                    </div>

                    <button
                      className="remove-button"
                      onClick={() => removePlayer(player.steamid)}
                      title={t ? "Удалить" : "Remove"}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="notice">
              <span>ⓘ</span>
              {t
                ? "Данные загружаются через Steam Web API. Обновление каждые 30 секунд."
                : "Data is loaded through Steam Web API. Refresh every 30 seconds."}
            </div>
          </section>
        )}
{tab === "account" && session?.user && (
  <Account userId={session.user.id} />
)}
        {tab === "raid" && <RaidCalculator language={language} />}
        {tab === "settings" && (
          <section className="page">
            <div className="page-heading">
              <div>
                <div className="eyebrow">APPLICATION</div>
                <h1>{t ? "Настройки" : "Settings"}</h1>
                <p>
                  {t
                    ? "Настрой Rust Track под себя."
                    : "Customize your Rust Track experience."}
                </p>
              </div>

              <div className="heading-icon">⚙</div>
            </div>

            <div className="panel F">
              <h2>{t ? "Язык интерфейса" : "Interface language"}</h2>
              <p>
                {t
                  ? "Выбери язык приложения."
                  : "Choose application language."}
              </p>

              <div className="language-options">
                <button
                  className={language === "ru" ? "language-active" : ""}
                  onClick={() => setLanguage("ru")}
                >
                  🇷🇺 Русский
                </button>

                <button
                  className={language === "en" ? "language-active" : ""}
                  onClick={() => setLanguage("en")}
                >
                  🇬🇧 English
                </button>
              </div>
              <div className="theme-settings">
  <h2>{t ? "Тема оформления" : "Appearance"}</h2>

  <p>{t ? "Выбери тему приложения." : "Choose app theme."}</p>

  <div className="language-options">
    <button
      className={theme === "default" ? "language-active" : ""}
      onClick={() => setTheme("default")}
    >
      Стандартная
    </button>

    <button
      className={theme === "dark" ? "language-active" : ""}
      onClick={() => setTheme("dark")}
    >
      Тёмная
    </button>

    <button
      className={theme === "light" ? "language-active" : ""}
      onClick={() => setTheme("light")}
    >
      Белая
    </button>
  </div>
</div>
            </div>

            <div className="panel settings-panel">
              <h2>RUST TRACK</h2>
              <p>Desktop Application · Version 1.0</p>

              <div className="settings-line">
                <span>{t ? "Тема оформления" : "Appearance"}</span>
                <strong>
                  {t ? "Матовая чёрно-красная" : "Matte black & red"}
                </strong>
              </div>
            </div>
          </section>
        )}
{showPremiumModal && (
  <div className="premium-overlay">
    <div className="premium-modal">
      <div className="premium-modal-icon">♛</div>
      <h2>Требуется Premium</h2>
      <p>
        Эта функция доступна только пользователям
        с подпиской RUST TRACK Premium.
      </p>

      <button
        className="primary-button"
        onClick={() => {
          setShowPremiumModal(false);
          setTab("account");
        }}
      >
        Перейти в аккаунт
      </button>

      <button
        className="premium-close"
        onClick={() => setShowPremiumModal(false)}
      >
        Закрыть
      </button>
    </div>
  </div>
)}
        <footer className="footer">
          <span>RUST TRACK © 2026</span>
          <span>BUILT FOR RUST PLAYERS</span>
        </footer>
      </main>

      <aside className="sidebar">
        <div className="sidebar-logo">R</div>
        <div className="sidebar-divider" />

        <button
          className={`nav-button ${tab === "players" ? "active" : ""}`}
          onClick={() => openTab("players")}
          title={t ? "Игроки" : "Players"}
        >
          <span>◎</span>
        </button>

        <button
          className={`nav-button ${tab === "raid" ? "active" : ""}`}
          onClick={() => openTab("raid")}
          title={t ? "Калькулятор рейда" : "Raid Calculator"}
        >
          <span>⌗</span>
        </button>
        <button
          className={`nav-button ${tab === "account" ? "active" : ""}`}
          onClick={() => setTab("account")}
          title="Аккаунт"
        >
          <span>♙</span>
        </button>
        <div className="sidebar-spacer" />

        <button
          className={`nav-button ${tab === "settings" ? "active" : ""}`}
          onClick={() => setTab("settings")}
          title={t ? "Настройки" : "Settings"}
        >
          <span>⚙</span>
        </button>

        <div className="sidebar-version">1.0</div>
      </aside>
    </div>
  );
}

export default App;