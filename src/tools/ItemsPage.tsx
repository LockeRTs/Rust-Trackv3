import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "../icons";
import {
  DATA_META,
  ITEMS,
  RECYCLERS,
  formatNumber,
  getItem,
  type Item,
  type Lang,
} from "../data/rust";
import {
  areaName,
  categoryName,
  effectName,
  itemName,
  protectionName,
  rarityName,
} from "../data/ruNames";
import { ItemIcon } from "./ItemIcon";

const CATEGORY_ORDER = [
  "Resources",
  "Component",
  "Tool",
  "Weapon",
  "Ammunition",
  "Attire",
  "Construction",
  "Electrical",
  "Medical",
  "Food",
  "Traps",
  "Fun",
  "Misc",
  "Items",
];

const PAGE_SIZE = 60;

/** Обратный индекс: из чего и в каком количестве крафтится предмет. */
const USED_IN = new Map<string, { item: string; amount: number }[]>();
for (const item of ITEMS) {
  if (!item.cr) continue;
  for (const [ing, amount] of item.cr.ing) {
    const list = USED_IN.get(ing) ?? [];
    list.push({ item: item.s, amount });
    USED_IN.set(ing, list);
  }
}

const RARITY_CLASS: Record<string, string> = {
  None: "rarity-common",
  Common: "rarity-common",
  Uncommon: "rarity-uncommon",
  Rare: "rarity-rare",
  VeryRare: "rarity-veryrare",
};

function localizedName(item: Item, lang: Lang): string {
  return itemName(item.s, lang, item.n);
}

export default function ItemsPage({ language }: { language: Lang }) {
  const t = language === "ru";

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<string>("scrap");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of ITEMS) {
      counts.set(item.c, (counts.get(item.c) ?? 0) + 1);
    }
    return CATEGORY_ORDER.filter((c) => counts.has(c)).map((c) => ({
      id: c,
      count: counts.get(c) ?? 0,
    }));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ITEMS.filter((item) => {
      if (category !== "all" && item.c !== category) return false;
      if (!q) return true;
      const ru = itemName(item.s, "ru", item.n).toLowerCase();
      return (
        item.n.toLowerCase().includes(q) ||
        item.s.toLowerCase().includes(q) ||
        ru.includes(q)
      );
    });
  }, [query, category]);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [query, category]);

  const selectedItem = getItem(selected);

  function selectItem(shortname: string) {
    setSelected(shortname);
  }

  return (
    <section className="page" aria-labelledby="items-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t ? "БАЗА ЗНАНИЙ RUST" : "RUST KNOWLEDGE BASE"}</div>
          <h1 id="items-title">
            {t ? "Справочник предметов" : "Item database"}
          </h1>
          <p>
            {t
              ? "Крафт, переработка, источники лута и характеристики всех предметов."
              : "Crafting, recycling, loot sources and stats for every item."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="book" size={26} />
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
                  ? "Найти предмет: автомат, металлолом, rifle.ak..."
                  : "Search items: rifle, scrap, metal pipe..."
              }
              aria-label={t ? "Поиск предмета" : "Search item"}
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
            {filtered.length.toLocaleString(t ? "ru-RU" : "en-US")}{" "}
            {t ? "предметов" : "items"}
          </div>
        </div>

        <div className="chip-row" role="group" aria-label={t ? "Категории" : "Categories"}>
          <button
            type="button"
            className={`chip-button ${category === "all" ? "chip-active" : ""}`}
            onClick={() => setCategory("all")}
          >
            {t ? "Все" : "All"}
            <span className="chip-count num">{ITEMS.length}</span>
          </button>
          {categories.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`chip-button ${category === c.id ? "chip-active" : ""}`}
              onClick={() => setCategory(c.id)}
            >
              {categoryName(c.id, language)}
              <span className="chip-count num">{c.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="items-layout">
        <div className="items-list-panel">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="search" size={28} />
              </div>
              <h3>{t ? "Ничего не найдено" : "Nothing found"}</h3>
              <p>
                {t
                  ? "Попробуй другое название или сбрось фильтр категории."
                  : "Try another name or reset the category filter."}
              </p>
            </div>
          ) : (
            <>
              <div className="item-grid">
                {filtered.slice(0, limit).map((item) => {
                  const name = localizedName(item, language);
                  const active = item.s === selected;
                  return (
                    <button
                      type="button"
                      key={item.s}
                      className={`item-card ${active ? "item-card-active" : ""}`}
                      onClick={() => selectItem(item.s)}
                      aria-pressed={active}
                    >
                      <ItemIcon item={item} size={40} />
                      <span className="item-card-text">
                        <strong>{name}</strong>
                        <span>
                          {language === "ru" && item.n !== name
                            ? item.n
                            : categoryName(item.c, language)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {filtered.length > limit && (
                <button
                  type="button"
                  className="ghost-button load-more"
                  onClick={() => setLimit((n) => n + PAGE_SIZE)}
                >
                  {t
                    ? `Показать ещё (${Math.min(PAGE_SIZE, filtered.length - limit)})`
                    : `Show more (${Math.min(PAGE_SIZE, filtered.length - limit)})`}
                </button>
              )}
            </>
          )}
        </div>

        <div className="item-detail-panel">
          {selectedItem ? (
            <ItemDetail
              item={selectedItem}
              language={language}
              onSelect={selectItem}
            />
          ) : (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                <Icon name="book" size={30} />
              </div>
              <h3>{t ? "Выбери предмет" : "Pick an item"}</h3>
              <p>
                {t
                  ? "Слева — список предметов. Нажми на любой, чтобы увидеть рецепт, переработку и лут."
                  : "Pick any item on the left to see its recipe, recycling and loot."}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? `Данные из игровых файлов Rust (сборка ${DATA_META.build}). Переработка показана для эффективности 100%; дробные значения — шанс получить предмет. Иконки и данные принадлежат Facepunch Studios.`
            : `Data extracted from Rust game files (build ${DATA_META.build}). Recycler yields are shown at 100% efficiency; fractional values are item chances. Icons and data belong to Facepunch Studios.`}
        </span>
      </div>
    </section>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="detail-section">
      <div className="detail-section-head">
        <h3>{title}</h3>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function ItemDetail({
  item,
  language,
  onSelect,
}: {
  item: Item;
  language: Lang;
  onSelect: (shortname: string) => void;
}) {
  const t = language === "ru";
  const locale = t ? "ru-RU" : "en-US";
  const name = localizedName(item, language);
  const usedIn = USED_IN.get(item.s) ?? [];
  const pr = item.pr;

  return (
    <article className="item-detail">
      <header className="item-detail-head">
        <div className="item-detail-icon">
          <ItemIcon item={item} size={72} />
        </div>
        <div className="item-detail-title">
          <div className="eyebrow">{categoryName(item.c, language)}</div>
          <h2>{name}</h2>
          {language === "ru" && item.n !== name && (
            <div className="item-detail-en">{item.n}</div>
          )}
          <div className="item-detail-tags">
            <span className={`rarity-badge ${RARITY_CLASS[item.r] ?? "rarity-common"}`}>
              {rarityName(item.r, language)}
            </span>
            <span className="tag-badge num">
              {t ? "Стак" : "Stack"}: {item.st.toLocaleString(locale)}
            </span>
            <span className="tag-badge mono">{item.s}</span>
          </div>
        </div>
      </header>

      {item.d && <p className="item-detail-desc">{item.d}</p>}

      {item.cr && (
        <Section
          title={t ? "Крафт" : "Crafting"}
          hint={`${t ? "Выход" : "Output"}: ${item.cr.out} · ${t ? "Верстак" : "Workbench"} ${item.cr.wb} · ${item.cr.t} ${t ? "сек" : "sec"}`}
        >
          {item.cr.ing.length > 0 ? (
            <div className="ingredient-grid">
              {item.cr.ing.map(([shortname, amount]) => {
                const ing = getItem(shortname);
                return (
                  <button
                    type="button"
                    className="ingredient-card"
                    key={shortname}
                    onClick={() => onSelect(shortname)}
                    title={t ? "Открыть предмет" : "Open item"}
                  >
                    <ItemIcon item={ing} size={34} />
                    <span className="ingredient-text">
                      <strong>{ing ? localizedName(ing, language) : shortname}</strong>
                      <span className="num">
                        × {amount.toLocaleString(locale)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="detail-muted">
              {t
                ? "Предмет не крафтится по обычному рецепту."
                : "This item has no regular crafting recipe."}
            </p>
          )}

          <div className="detail-facts">
            {item.cr.wb > 0 && (
              <div>
                <span>{t ? "Верстак" : "Workbench"}</span>
                <strong>
                  {item.cr.wb === 1
                    ? t
                      ? "Ур. 1"
                      : "Tier 1"
                    : item.cr.wb === 2
                      ? t
                        ? "Ур. 2"
                        : "Tier 2"
                      : t
                        ? `Ур. ${item.cr.wb}`
                        : `Tier ${item.cr.wb}`}
                </strong>
              </div>
            )}
            <div>
              <span>{t ? "Время крафта" : "Craft time"}</span>
              <strong className="num">{item.cr.t} {t ? "сек" : "sec"}</strong>
            </div>
            {item.cr.rs != null && (
              <div>
                <span>{t ? "Исследование" : "Research"}</span>
                <strong className="num">
                  {item.cr.rs.toLocaleString(locale)} {t ? "металлолома" : "scrap"}
                </strong>
              </div>
            )}
          </div>
        </Section>
      )}

      {item.rc && item.rc.length > 0 && (
        <Section
          title={t ? "Переработка" : "Recycling"}
          hint={t ? "за 1 шт. при эффективности 100%" : "per 1 pc at 100% efficiency"}
        >
          <div className="table-wrap">
            <table className="data-table recycle-table">
              <thead>
                <tr>
                  <th>{t ? "Ресурс" : "Resource"}</th>
                  <th>100%</th>
                  {RECYCLERS.map((r) => (
                    <th key={r.type} className={`recycler-col recycler-${r.type}`}>
                      {recyclerLabel(r.type, language)} {Math.round(r.eff * 100)}%
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {item.rc.map(([shortname, amount]) => {
                  const res = getItem(shortname);
                  return (
                    <tr key={shortname}>
                      <td>
                        <button
                          type="button"
                          className="inline-item"
                          onClick={() => onSelect(shortname)}
                        >
                          <ItemIcon item={res} size={24} />
                          <span>{res ? localizedName(res, language) : shortname}</span>
                        </button>
                      </td>
                      <td className="num">{amount.toLocaleString(locale)}</td>
                      {RECYCLERS.map((r) => (
                        <td key={r.type} className="num">
                          {formatNumber(amount * r.eff, language, 2)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="detail-hint">
            {t
              ? "Дробное количество — вероятность получить дополнительную единицу ресурса."
              : "Fractional amounts are the chance to receive an extra unit of the resource."}
          </p>
        </Section>
      )}

      {item.lt && item.lt.length > 0 && (
        <Section
          title={t ? "Где найти" : "Loot sources"}
          hint={t ? "шанс выпадения из контейнера" : "chance per container"}
        >
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t ? "Источник" : "Source"}</th>
                  <th>{t ? "Шанс" : "Chance"}</th>
                  <th>{t ? "Ожидаемое кол-во" : "Expected"}</th>
                </tr>
              </thead>
              <tbody>
                {item.lt.map(([source, chance, expected]) => (
                  <tr key={source}>
                    <td>{source}</td>
                    <td className="num">{formatNumber(chance, language, 1)}%</td>
                    <td className="num">{formatNumber(expected, language, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {pr && (
        <Section title={t ? "Характеристики" : "Properties"}>
          <div className="properties-grid">
            {pr.w && (
              <div className="property-card">
                <span className="property-title">{t ? "Оружие" : "Weapon"}</span>
                <div className="property-rows">
                  {pr.w.mag != null && pr.w.mag > 0 && (
                    <div>
                      <span>{t ? "Магазин" : "Magazine"}</span>
                      <strong className="num">{pr.w.mag}</strong>
                    </div>
                  )}
                  {pr.w.reload != null && pr.w.reload > 0 && (
                    <div>
                      <span>{t ? "Перезарядка" : "Reload"}</span>
                      <strong className="num">{formatNumber(pr.w.reload, language, 2)} {t ? "с" : "s"}</strong>
                    </div>
                  )}
                  {pr.w.repeat != null && pr.w.repeat > 0 && (
                    <div>
                      <span>{t ? "Скорострельность" : "Fire rate"}</span>
                      <strong className="num">
                        {formatNumber(1 / pr.w.repeat, language, 1)} {t ? "выстр./с" : "rps"}
                      </strong>
                    </div>
                  )}
                  <div>
                    <span>{t ? "Автоматическое" : "Automatic"}</span>
                    <strong>{pr.w.auto ? (t ? "Да" : "Yes") : t ? "Нет" : "No"}</strong>
                  </div>
                </div>
              </div>
            )}

            {pr.a && (
              <div className="property-card">
                <span className="property-title">
                  {t ? "Броня и защита" : "Armor & protection"}
                </span>
                {pr.a.areas.length > 0 && (
                  <div className="property-chips">
                    {pr.a.areas.map((a) => (
                      <span className="tag-badge" key={a}>
                        {areaName(a, language)}
                      </span>
                    ))}
                  </div>
                )}
                <div className="property-rows">
                  {Object.entries(pr.a.prot).map(([key, value]) => (
                    <div key={key}>
                      <span>{protectionName(key, language)}</span>
                      <strong className="num">{value}%</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pr.c && (
              <div className="property-card">
                <span className="property-title">
                  {t ? "Эффекты употребления" : "Consumable effects"}
                </span>
                <div className="property-rows">
                  {Object.entries(pr.c).map(([key, value]) => (
                    <div key={key}>
                      <span>{effectName(key, language)}</span>
                      <strong className="num">
                        {value > 0 ? "+" : ""}
                        {formatNumber(value, language, 1)}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pr.med && (
              <div className="property-card">
                <span className="property-title">{t ? "Медицина" : "Medical"}</span>
                <div className="property-rows">
                  {pr.med.self != null && pr.med.self > 0 && (
                    <div>
                      <span>{t ? "Лечение себя" : "Self heal"}</span>
                      <strong className="num">{formatNumber(pr.med.self, language, 1)} {t ? "с" : "s"}</strong>
                    </div>
                  )}
                  {pr.med.other != null && pr.med.other > 0 && (
                    <div>
                      <span>{t ? "Лечение союзника" : "Heal ally"}</span>
                      <strong className="num">{formatNumber(pr.med.other, language, 1)} {t ? "с" : "s"}</strong>
                    </div>
                  )}
                  {pr.med.revive != null && pr.med.revive > 0 && (
                    <div>
                      <span>{t ? "Реанимация" : "Revive"}</span>
                      <strong className="num">{formatNumber(pr.med.revive, language, 1)} {t ? "с" : "s"}</strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            {pr.rep && (
              <div className="property-card property-card-small">
                <span className="property-title">{t ? "Ремонт" : "Repair"}</span>
                <p className="detail-muted">
                  {t
                    ? "Предмет можно ремонтировать на верстаке с помощью ресурсов."
                    : "This item can be repaired at a workbench using resources."}
                </p>
              </div>
            )}
          </div>
        </Section>
      )}

      {usedIn.length > 0 && (
        <Section
          title={t ? "Используется в крафте" : "Used in crafting"}
          hint={`${usedIn.length} ${t ? "рецептов" : "recipes"}`}
        >
          <div className="usedin-grid">
            {usedIn.slice(0, 30).map(({ item: recipe, amount }) => {
              const recipeItem = getItem(recipe);
              return (
                <button
                  type="button"
                  key={recipe}
                  className="usedin-card"
                  onClick={() => onSelect(recipe)}
                >
                  <ItemIcon item={recipeItem} size={28} />
                  <span>
                    {recipeItem ? localizedName(recipeItem, language) : recipe}
                  </span>
                  <strong className="num">× {amount.toLocaleString(locale)}</strong>
                </button>
              );
            })}
          </div>
          {usedIn.length > 30 && (
            <p className="detail-hint">
              {t
                ? `Показаны первые 30 из ${usedIn.length} рецептов.`
                : `Showing first 30 of ${usedIn.length} recipes.`}
            </p>
          )}
        </Section>
      )}
    </article>
  );
}

export function recyclerLabel(type: string, language: Lang): string {
  const labels: Record<string, { ru: string; en: string }> = {
    green: { ru: "Зелёный", en: "Green" },
    green_powered: { ru: "Зелёный (электросеть)", en: "Green (powered)" },
    yellow: { ru: "Жёлтый", en: "Yellow" },
    red: { ru: "Красный", en: "Red" },
  };
  return labels[type]?.[language] ?? type;
}
