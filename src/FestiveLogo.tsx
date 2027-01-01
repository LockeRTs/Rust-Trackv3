type FestiveLogoProps = {
  className?: string;
  festive?: boolean;
};

/**
 * Логотип приложения с новогодней шапкой Санты.
 * Размер и отступы задаются классом-обёрткой (.brand-mark, .sidebar-logo, .auth-logo).
 */
export default function FestiveLogo({
  className = "",
  festive = true,
}: FestiveLogoProps) {
  return (
    <span className={`festive-logo ${className}`.trim()}>
      <img
        className="festive-logo-img"
        src="/logo.png"
        alt=""
        aria-hidden="true"
      />
      {festive && (
      <svg
        className="festive-logo-hat"
        viewBox="0 0 64 64"
        aria-hidden="true"
        focusable="false"
      >
        <circle
          cx="51"
          cy="14"
          r="7.5"
          fill="#fff8f8"
          stroke="#e3d7dc"
          strokeWidth="1"
        />
        <path
          d="M13 42C14 29 24 16 39 12c5-1.3 10-1 12 3 1.5 3-1 8-4 13-2.6 4-4 8-2 13Z"
          fill="#d92b36"
        />
        <path
          d="M29 21c4 2 8 6 10 11"
          fill="none"
          stroke="#a51e28"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M8 42c13-5 27-5 40 0 2 4 0 7-4 7-11-4-21-4-32 0-4-1-6-4-4-7Z"
          fill="#fff8f8"
          stroke="#e3d7dc"
          strokeWidth="1"
        />
      </svg>
      )}
    </span>
  );
}
