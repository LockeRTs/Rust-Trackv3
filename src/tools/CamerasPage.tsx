import { useMemo, useState } from "react";
import { Icon } from "../icons";
import { CCTV_CAMERAS, type CctvCamera, type Lang } from "../data/rust";

const MONUMENT_RU: Record<string, string> = {
  Airfield: "Аэродром",
  "Bandit Camp": "Лагерь бандитов",
  "Ferry Terminal": "Паромный терминал",
  "Large Oil Rig": "Большая нефтяная вышка",
  "Missile Silo": "Ракетная шахта",
  "Oil Rig": "Нефтяная вышка",
  Outpost: "Аутпост",
  Radtown: "Радтаун",
  "The Dome": "Купол",
  "Train Tunnel": "Ж/д тоннель",
};

const TYPE_LABELS: Record<string, { ru: string; en: string }> = {
  airport: { ru: "Аэропорт", en: "Airport" },
  town: { ru: "Города", en: "Towns" },
  radtown: { ru: "Радтауны", en: "Radtowns" },
  building: { ru: "Сооружения", en: "Facilities" },
  roadside: { ru: "Дороги", en: "Roadside" },
};

/** Убираем дубли (например, повторяющиеся динамические коды тоннелей). */
const CAMERAS: CctvCamera[] = (() => {
  const seen = new Set<string>();
  const list: CctvCamera[] = [];
  for (const cam of CCTV_CAMERAS) {
    const key = `${cam.monument}|${cam.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(cam);
  }
  return list;
})();

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Переходим к резервному способу ниже.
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

function monumentName(monument: string, language: Lang): string {
  return language === "ru" ? MONUMENT_RU[monument] ?? monument : monument;
}

export default function CamerasPage({ language }: { language: Lang }) {
  const t = language === "ru";

  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [copied, setCopied] = useState<string | null>(null);

  const types = useMemo(() => {
    const set = new Set(CAMERAS.map((c) => c.type));
    return [...set];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CAMERAS.filter((cam) => {
      if (type !== "all" && cam.type !== type) return false;
      if (!q) return true;
      return (
        cam.code.toLowerCase().includes(q) ||
        cam.monument.toLowerCase().includes(q) ||
        monumentName(cam.monument, "ru").toLowerCase().includes(q)
      );
    });
  }, [query, type]);

  const groups = useMemo(() => {
    const map = new Map<string, CctvCamera[]>();
    for (const cam of filtered) {
      const list = map.get(cam.monument) ?? [];
      list.push(cam);
      map.set(cam.monument, list);
    }
    return [...map.entries()].sort((a, b) =>
      monumentName(a[0], language).localeCompare(monumentName(b[0], language), language === "ru" ? "ru" : "en")
    );
  }, [filtered, language]);

  const monumentsCount = groups.length;

  function flashCopied(key: string) {
    setCopied(key);
    window.setTimeout(() => {
      setCopied((current) => (current === key ? null : current));
    }, 1600);
  }

  async function copyCode(code: string, key: string) {
    const ok = await copyToClipboard(code);
    if (ok) flashCopied(key);
  }

  async function copyGroup(codes: string[], key: string) {
    const ok = await copyToClipboard(codes.join("\n"));
    if (ok) flashCopied(key);
  }

  return (
    <section className="page" aria-labelledby="cameras-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t ? "CCTV / CAMERA CODES" : "CCTV / CAMERA CODES"}</div>
          <h1 id="cameras-title">
            {t ? "Коды камер наблюдения" : "CCTV camera codes"}
          </h1>
          <p>
            {t
              ? "Все коды камер Rust по монументам — нажми на код, чтобы скопировать."
              : "All Rust camera codes grouped by monument — click a code to copy it."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="camera" size={26} />
        </div>
      </div>

      <div className="panel tools-filter-panel">
        <div className="tools-search-row">
          <div className="search-input-wrap tools-search">
            <Icon name="search" size={17} className="search-icon" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                t
                  ? "Поиск по коду или монументу: silo, outpost, dome..."
                  : "Search by code or monument: silo, outpost, dome..."
              }
              aria-label={t ? "Поиск камеры" : "Search camera"}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery("")}
                aria-label={t ? "Очистить поиск" : "Clear search"}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
          <div className="tools-count num">
            {filtered.length} {t ? "кодов" : "codes"} · {monumentsCount}{" "}
            {t ? "монументов" : "monuments"}
          </div>
        </div>

        <div className="chip-row" role="group" aria-label={t ? "Тип монумента" : "Monument type"}>
          <button
            type="button"
            className={`chip-button ${type === "all" ? "chip-active" : ""}`}
            onClick={() => setType("all")}
          >
            {t ? "Все" : "All"}
            <span className="chip-count num">{CAMERAS.length}</span>
          </button>
          {types.map((id) => (
            <button
              type="button"
              key={id}
              className={`chip-button ${type === id ? "chip-active" : ""}`}
              onClick={() => setType(id)}
            >
              {t ? TYPE_LABELS[id]?.ru ?? id : TYPE_LABELS[id]?.en ?? id}
              <span className="chip-count num">
                {CAMERAS.filter((c) => c.type === id).length}
              </span>
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon" aria-hidden="true">
            <Icon name="camera" size={30} />
          </div>
          <h3>{t ? "Камеры не найдены" : "No cameras found"}</h3>
          <p>
            {t
              ? "Попробуй другой запрос или сбрось фильтр типа монумента."
              : "Try another query or reset the monument type filter."}
          </p>
        </div>
      ) : (
        <div className="cctv-grid">
          {groups.map(([monument, cams]) => {
            const groupKey = `group:${monument}`;
            const ru = monumentName(monument, language);
            return (
              <div className="cctv-card" key={monument}>
                <div className="cctv-card-head">
                  <div>
                    <h2>{ru}</h2>
                    {language === "ru" && monument !== ru && (
                      <span className="cctv-monument-en">{monument}</span>
                    )}
                    <span className="cctv-type">
                      {t
                        ? TYPE_LABELS[cams[0].type]?.ru ?? cams[0].type
                        : TYPE_LABELS[cams[0].type]?.en ?? cams[0].type}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ghost-button cctv-copy-all"
                    onClick={() => copyGroup(cams.map((c) => c.code), groupKey)}
                  >
                    <Icon
                      name={copied === groupKey ? "check" : "copy"}
                      size={14}
                    />
                    {copied === groupKey
                      ? t
                        ? "Скопировано"
                        : "Copied"
                      : t
                        ? "Копировать все"
                        : "Copy all"}
                  </button>
                </div>

                <div className="cctv-codes">
                  {cams.map((cam) => {
                    const key = `${cam.monument}:${cam.code}`;
                    return (
                      <button
                        type="button"
                        key={key}
                        className={`cctv-code ${copied === key ? "cctv-code-copied" : ""}`}
                        onClick={() => copyCode(cam.code, key)}
                        title={
                          t
                            ? "Нажми, чтобы скопировать код"
                            : "Click to copy the code"
                        }
                      >
                        <span className="cctv-code-text mono">{cam.code}</span>
                        {cam.ptz ? (
                          <span className="cctv-ptz">PTZ</span>
                        ) : null}
                        <span className="cctv-code-action" aria-hidden="true">
                          <Icon
                            name={copied === key ? "check" : "copy"}
                            size={14}
                          />
                        </span>
                        {copied === key && (
                          <span className="cctv-copy-label">
                            {t ? "Скопировано" : "Copied"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {cams.some((c) => c.code.includes("#")) && (
                  <p className="cctv-dynamic-note">
                    {t
                      ? "Символ #ID заменяется на номер тоннеля на конкретной карте (OUTDOOR#1, OUTDOOR#2 и т. д.)."
                      : "The #ID part is replaced with the tunnel number on your map (OUTDOOR#1, OUTDOOR#2, etc.)."}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? "Коды взяты из игровых файлов Rust. Чтобы посмотреть камеру, вставь код в терминал CCTV внутри игры."
            : "Codes come from Rust game files. To view a camera, enter the code at an in-game CCTV terminal."}
        </span>
      </div>
    </section>
  );
}
