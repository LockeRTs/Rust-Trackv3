import type { CSSProperties } from "react";

type SnowfallProps = {
  enabled: boolean;
};

type Snowflake = {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  rotation: number;
  glyph: string;
};

function seeded(index: number, offset: number) {
  const value = Math.sin((index + 1) * offset) * 10000;
  return value - Math.floor(value);
}

const GLYPHS = ["❄", "❅", "❆"];

const SNOWFLAKES: Snowflake[] = Array.from({ length: 30 }, (_, index) => ({
  left: seeded(index, 12.9898) * 100,
  size: 8 + seeded(index, 78.233) * 13,
  duration: 9 + seeded(index, 45.164) * 12,
  delay: -seeded(index, 93.989) * 18,
  drift: (seeded(index, 67.345) - 0.5) * 90,
  opacity: 0.35 + seeded(index, 37.719) * 0.5,
  rotation: seeded(index, 53.123) * 360,
  glyph: GLYPHS[index % GLYPHS.length],
}));

/**
 * Декоративный слой падающих снежинок поверх интерфейса.
 * Не перехватывает клики и скрыт, если пользователь отключил снежинки в настройках.
 */
export default function Snowfall({ enabled }: SnowfallProps) {
  if (!enabled) return null;

  return (
    <div className="snowfall" aria-hidden="true">
      {SNOWFLAKES.map((flake, index) => (
        <span
          key={index}
          className="snowfall-flake"
          style={
            {
              left: `${flake.left}%`,
              fontSize: `${flake.size}px`,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              "--snow-drift": `${flake.drift}px`,
              "--snow-rotation": `${flake.rotation}deg`,
              opacity: flake.opacity,
            } as CSSProperties
          }
        >
          {flake.glyph}
        </span>
      ))}
    </div>
  );
}
