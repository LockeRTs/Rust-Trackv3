import itemsJson from "./items.json";
import cctvJson from "./cctv.json";
import recyclersJson from "./recyclers.json";
import metaJson from "./meta.json";

export type Lang = "ru" | "en";

export type Craft = {
  out: number;
  wb: number;
  t: number;
  rs?: number;
  ing: [string, number][];
};

export type ItemProps = {
  /** weapon */
  w?: { mag: number | null; reload: number | null; auto: number; repeat: number | null };
  /** armor / attire */
  a?: { areas: string[]; prot: Record<string, number> };
  /** consumable */
  c?: Record<string, number>;
  /** repairable */
  rep?: number;
  /** medical timings */
  med?: { self: number | null; other: number | null; revive: number | null };
};

export type Item = {
  /** shortname */
  s: string;
  /** English name */
  n: string;
  /** category */
  c: string;
  /** stack size */
  st: number;
  /** rarity */
  r: string;
  /** description */
  d?: string;
  /** icon file */
  i?: string;
  /** crafting */
  cr?: Craft;
  /** recycle yields at efficiency 1.0 */
  rc?: [string, number][];
  /** loot sources: [source, chance %, expected amount] */
  lt?: [string, number, number][];
  /** properties */
  pr?: ItemProps;
};

export type CctvCamera = {
  code: string;
  monument: string;
  type: string;
  ptz: number;
};

export type RecyclerInfo = {
  type: "green" | "yellow" | "red" | string;
  eff: number;
  sec: number;
};

export const ITEMS = itemsJson as Item[];
export const ITEM_BY_SHORTNAME = new Map<string, Item>(
  ITEMS.map((item) => [item.s, item])
);
export const CCTV_CAMERAS = cctvJson as CctvCamera[];
export const RECYCLERS = recyclersJson as RecyclerInfo[];
export const DATA_META = metaJson as {
  build: string;
  updated: string;
  source: string;
};

export function getItem(shortname: string): Item | undefined {
  return ITEM_BY_SHORTNAME.get(shortname);
}

export function itemIconUrl(item: Item | undefined): string | null {
  return item?.i ? `/items/${item.i}` : null;
}

export function formatNumber(value: number, lang: Lang, digits = 0): string {
  return value.toLocaleString(lang === "ru" ? "ru-RU" : "en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

/** Round to 1 decimal (for expected recycler yields). */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
