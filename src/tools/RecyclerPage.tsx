import { useMemo, useState } from "react";
import { Icon } from "../icons";
import {
  ITEMS,
  RECYCLERS,
  formatNumber,
  getItem,
  type Item,
  type Lang,
  type RecyclerInfo,
} from "../data/rust";
import { itemName } from "../data/ruNames";
import { ItemIcon } from "./ItemIcon";
import { recyclerLabel } from "./ItemsPage";

type RecyclerOption = RecyclerInfo & { descRu: string; descEn: string };

const RECYCLER_OPTIONS: RecyclerOption[] = [
  {
    ...RECYCLERS.find((r) => r.type === "green")!,
    descRu: "Стандартный переработчик на монументах",
    descEn: "Standard monument recycler",
  },
  {
    type: "green_powered",
    eff: 0.6,
    sec: 4.5,
    descRu: "Зелёный с прокачанной электросетью",
    descEn: "Green recycler with upgraded power grid",
  },
  {
    ...RECYCLERS.find((r) => r.type === "yellow")!,
    descRu: "Безопасные зоны: Аутпост и Лагерь бандитов",
    descEn: "Safe zones: Outpost and Bandit Camp",
  },
  {
    ...RECYCLERS.find((r) => r.type === "red")!,
    descRu: "Повышенная эффективность и скорость",
    descEn: "Increased efficiency and speed",
  },
];

const POPULAR = [
  "metalpipe",
  "gears",
  "metalspring",
  "sheetmetal",
  "roadsigns",
  "tarp",
  "sewingkit",
  "rope",
  "metalblade",
  "techparts",
];

const RECYCLABLE = ITEMS.filter((item) => item.rc && item.rc.length > 0);

type Entry = { s: string; qty: number };

function nameOf(item: Item | undefined, fallback: string, lang: Lang): string {
  return item ? itemName(item.s, lang, item.n) : fallback;
}

export default function RecyclerPage({ language }: { language: Lang }) {
  const t = language === "ru";
  const locale = t ? "ru-RU" : "en-US";

  const [recyclerType, setRecyclerType] = useState("green");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState("");

  const recycler =
    RECYCLER_OPTIONS.find((r) => r.type === recyclerType) ??
    RECYCLER_OPTIONS[0];

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return RECYCLABLE.filter((item) => {
      const ru = itemName(item.s, "ru", item.n).toLowerCase();
      return (
        item.n.toLowerCase().includes(q) ||
        item.s.toLowerCase().includes(q) ||
        ru.includes(q)
      );
    }).slice(0, 24);
  }, [query]);

  function addItem(shortname: string, amount = 1) {
    const item = getItem(shortname);
    if (!item?.rc?.length) return;
    setEntries((prev) => {
      const existing = prev.find((e) => e.s === shortname);
      if (existing) {
        return prev.map((e) =>
          e.s === shortname
            ? { ...e, qty: Math.min(9999, e.qty + amount) }
            : e
        );
      }
      return [...prev, { s: shortname, qty: Math.max(1, amount) }];
    });
  }

  function setQty(shortname: string, qty: number) {
    setEntries((prev) =>
      prev.map((e) =>
        e.s === shortname
          ? { ...e, qty: Math.max(1, Math.min(9999, Math.round(qty) || 1)) }
          : e
      )
    );
  }

  function removeItem(shortname: string) {
    setEntries((prev) => prev.filter((e) => e.s !== shortname));
  }

  const totals = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries) {
      const item = getItem(entry.s);
      if (!item?.rc) continue;
      for (const [res, amount] of item.rc) {
        map.set(res, (map.get(res) ?? 0) + amount * entry.qty * recycler.eff);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [entries, recycler.eff]);

  const totalQty = entries.reduce((sum, e) => sum + e.qty, 0);
  const totalSeconds = totalQty * recycler.sec;

  return (
    <section className="page" aria-labelledby="recycler-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t ? "RUST RECYCLER" : "RUST RECYCLER"}</div>
          <h1 id="recycler-title">
            {t ? "Калькулятор переработчика" : "Recycler calculator"}
          </h1>
          <p>
            {t
              ? "Узнай, сколько ресурсов и металлолома ты получишь из любого предмета."
              : "See how many resources and scrap you get from any item."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="recycle" size={26} />
        </div>
      </div>

      <div className="panel tools-filter-panel">
        <div className="field-label">
          {t ? "ТИП ПЕРЕРАБОТЧИКА" : "RECYCLER TYPE"}
        </div>
        <div
          className="recycler-options"
          role="group"
          aria-label={t ? "Тип переработчика" : "Recycler type"}
        >
          {RECYCLER_OPTIONS.map((option) => {
            const active = option.type === recycler.type;
            return (
              <button
                type="button"
                key={option.type}
                className={`recycler-option recycler-option-${option.type} ${
                  active ? "recycler-option-active" : ""
                }`}
                aria-pressed={active}
                onClick={() => setRecyclerType(option.type)}
              >
                <span className="recycler-dot" aria-hidden="true" />
                <span className="recycler-option-text">
                  <strong>
                    {recyclerLabel(option.type, language)}
                    <span className="num"> · {Math.round(option.eff * 100)}%</span>
                  </strong>
                  <span>
                    {formatNumber(option.sec, language, 1)} {t ? "сек / цикл" : "sec / cycle"}
                  </span>
                  <small>{t ? option.descRu : option.descEn}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="recycler-layout">
        <div className="panel recycler-add-panel">
          <label className="field-label" htmlFor="recycler-search">
            {t ? "ДОБАВИТЬ ПРЕДМЕТ" : "ADD ITEMS"}
          </label>
          <div className="search-input-wrap tools-search">
            <Icon name="search" size={17} className="search-icon" />
            <input
              id="recycler-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                t
                  ? "Например: труба, автомат, металлолом..."
                  : "For example: pipe, rifle, scrap..."
              }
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

          {query.trim() ? (
            matches.length > 0 ? (
              <div className="recycler-results">
                {matches.map((item) => (
                  <button
                    type="button"
                    key={item.s}
                    className="recycler-result"
                    onClick={() => addItem(item.s)}
                  >
                    <ItemIcon item={item} size={34} />
                    <span className="recycler-result-text">
                      <strong>{nameOf(item, item.s, language)}</strong>
                      <span>{item.n}</span>
                    </span>
                    <span className="recycler-result-add" aria-hidden="true">
                      <Icon name="plus" size={15} />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="detail-hint recycler-no-results">
                {t
                  ? "Ничего не найдено. Возможно, этот предмет нельзя переработать."
                  : "Nothing found. This item may not be recyclable."}
              </p>
            )
          ) : (
            <>
              <div className="detail-hint">
                {t
                  ? "Начни вводить название или добавь популярный предмет:"
                  : "Start typing a name or add a popular item:"}
              </div>
              <div className="chip-row recycler-quick">
                {POPULAR.filter((s) => getItem(s)?.rc?.length).map((s) => {
                  const item = getItem(s)!;
                  return (
                    <button
                      type="button"
                      key={s}
                      className="chip-button"
                      onClick={() => addItem(s)}
                    >
                      <ItemIcon item={item} size={20} />
                      {nameOf(item, s, language)}
                      <Icon name="plus" size={13} />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="panel recycler-list-panel">
          <div className="section-heading recycler-list-heading">
            <div>
              <h2>{t ? "Очередь переработки" : "Recycling queue"}</h2>
              <span>
                {entries.length} {t ? "видов" : "types"} · {totalQty}{" "}
                {t ? "предметов" : "items"}
              </span>
            </div>
            {entries.length > 0 && (
              <button
                type="button"
                className="ghost-button"
                onClick={() => setEntries([])}
              >
                {t ? "Очистить" : "Clear"}
              </button>
            )}
          </div>

          {entries.length === 0 ? (
            <div className="empty-state recycler-empty">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="recycle" size={30} />
              </div>
              <h3>{t ? "Очередь пуста" : "Queue is empty"}</h3>
              <p>
                {t
                  ? "Добавь предметы слева — мы посчитаем ресурсы, металлолом и время."
                  : "Add items on the left — we will calculate resources, scrap and time."}
              </p>
            </div>
          ) : (
            <div className="recycler-entries">
              {entries.map((entry) => {
                const item = getItem(entry.s);
                if (!item?.rc) return null;
                return (
                  <div className="recycler-entry" key={entry.s}>
                    <ItemIcon item={item} size={40} />
                    <div className="recycler-entry-info">
                      <strong>{nameOf(item, entry.s, language)}</strong>
                      <span>
                        {item.rc
                          .map(
                            ([res, amount]) =>
                              `${formatNumber(amount * entry.qty * recycler.eff, language, 1)} ${nameOf(
                                getItem(res),
                                res,
                                language
                              )}`
                          )
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="qty-control">
                      <button
                        type="button"
                        onClick={() => setQty(entry.s, entry.qty - 1)}
                        disabled={entry.qty <= 1}
                        aria-label={t ? "Уменьшить количество" : "Decrease quantity"}
                      >
                        −
                      </button>
                      <input
                        className="num"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={9999}
                        value={entry.qty}
                        onChange={(e) =>
                          setQty(entry.s, Number(e.target.value))
                        }
                        aria-label={
                          t
                            ? `Количество: ${nameOf(item, entry.s, language)}`
                            : `Quantity: ${nameOf(item, entry.s, language)}`
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setQty(entry.s, entry.qty + 1)}
                        disabled={entry.qty >= 9999}
                        aria-label={t ? "Увеличить количество" : "Increase quantity"}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className="remove-button"
                      onClick={() => removeItem(entry.s)}
                      aria-label={
                        t
                          ? `Убрать ${nameOf(item, entry.s, language)}`
                          : `Remove ${nameOf(item, entry.s, language)}`
                      }
                    >
                      <Icon name="close" size={17} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {entries.length > 0 && (
        <>
          <div className="section-heading recycler-total-heading">
            <div>
              <h2>{t ? "Итог переработки" : "Recycling total"}</h2>
              <span>
                {recyclerLabel(recycler.type, language)} ·{" "}
                {Math.round(recycler.eff * 100)}% ·{" "}
                {formatDuration(totalSeconds, language)}
              </span>
            </div>
            <span className="live-label">
              <span className="status-dot" aria-hidden="true" />
              {t ? "РАСЧЁТ" : "CALCULATED"}
            </span>
          </div>

          <div className="yield-grid">
            {totals.map(([res, amount]) => {
              const resItem = getItem(res);
              return (
                <div className="yield-card" key={res}>
                  <ItemIcon item={resItem} size={40} />
                  <div className="yield-card-text">
                    <span>{nameOf(resItem, res, language)}</span>
                    <strong className="num">
                      {formatNumber(amount, language, 1)}
                    </strong>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="recycler-summary panel">
            <div>
              <span>{t ? "Всего предметов" : "Total items"}</span>
              <strong className="num">{totalQty.toLocaleString(locale)}</strong>
            </div>
            <div>
              <span>{t ? "Время переработки" : "Recycling time"}</span>
              <strong className="num">{formatDuration(totalSeconds, language)}</strong>
            </div>
            <div>
              <span>{t ? "Эффективность" : "Efficiency"}</span>
              <strong className="num">{Math.round(recycler.eff * 100)}%</strong>
            </div>
          </div>
        </>
      )}

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? "Дробные значения — вероятность получить дополнительную единицу ресурса. Данные из игровых файлов Rust; на модифицированных серверах эффективность может отличаться."
            : "Fractional values are the chance to receive an extra unit. Data comes from Rust game files; modded servers may change efficiency."}
        </span>
      </div>
    </section>
  );
}

export function formatDuration(seconds: number, language: Lang): string {
  const t = language === "ru";
  if (!Number.isFinite(seconds) || seconds <= 0) return t ? "0 сек" : "0 sec";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return t
      ? `${h} ч ${String(m).padStart(2, "0")} мин`
      : `${h} h ${String(m).padStart(2, "0")} min`;
  }
  if (m > 0) {
    const secPart = s > 0 ? ` ${s} ${t ? "сек" : "sec"}` : "";
    return `${m} ${t ? "мин" : "min"}${secPart}`;
  }
  return `${s} ${t ? "сек" : "sec"}`;
}
