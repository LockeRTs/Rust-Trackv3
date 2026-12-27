import { useState } from "react";
import { itemIconUrl, type Item } from "../data/rust";

type ItemIconProps = {
  item?: Item;
  size?: number;
  className?: string;
};

/**
 * Иконка предмета Rust из локального набора (public/items/*.webp).
 * Если файл не найден, показывается аккуратная заглушка.
 */
export function ItemIcon({ item, size = 38, className = "" }: ItemIconProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = itemIconUrl(item);

  if (!url || failed === url) {
    return (
      <span
        className={`item-icon item-icon-fallback ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {(item?.n ?? "?").slice(0, 1).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className={`item-icon ${className}`}
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(url)}
    />
  );
}

export function GeneBadge({
  gene,
  size = "md",
}: {
  gene: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span className={`gene-badge gene-${gene} gene-${size}`} aria-label={gene}>
      {gene}
    </span>
  );
}
