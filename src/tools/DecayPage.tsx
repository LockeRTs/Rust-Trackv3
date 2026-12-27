import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../icons";
import { formatNumber, type Lang } from "../data/rust";
import { formatDuration } from "./RecyclerPage";

type Grade = {
  id: string;
  ru: string;
  en: string;
  hp: number;
  hours: number;
};

/**
 * Базовые таймеры полного гниения блока со 100% прочности при пустом шкафу.
 * Значения используются как пресеты и доступны для ручной корректировки.
 */
const GRADES: Grade[] = [
  { id: "twig", ru: "Солома", en: "Twig", hp: 10, hours: 1 },
  { id: "wood", ru: "Дерево", en: "Wood", hp: 250, hours: 3 },
  { id: "stone", ru: "Камень", en: "Stone", hp: 500, hours: 5 },
  { id: "metal", ru: "Металл", en: "Sheet Metal", hp: 1000, hours: 8 },
  { id: "armored", ru: "Броня", en: "Armored", hp: 2000, hours: 12 },
];

const TIMELINE_HOURS = [1, 3, 6, 12, 24];

type TimerState = {
  endsAt: number;
  totalMs: number;
  label: string;
};

const STORAGE_TIMER = "rust-track-decay-timer";
const STORAGE_SOUND = "rust-track-decay-sound";

function loadTimer(): TimerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_TIMER);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TimerState;
    if (
      typeof parsed.endsAt === "number" &&
      typeof parsed.totalMs === "number" &&
      parsed.endsAt > Date.now()
    ) {
      return parsed;
    }
  } catch {
    // Игнорируем повреждённые данные.
  }
  return null;
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** Разбирает значение поля ввода; пустая строка или мусор дают fallback. */
function parseNumberInput(raw: string, fallback: number): number {
  const normalized = raw.trim().replace(",", ".");
  if (normalized === "") return fallback;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatHours(hours: number, language: Lang): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return language === "ru" ? "0 мин" : "0 min";
  }
  return formatDuration(hours * 3600, language);
}

function formatCountdown(ms: number, language: Lang): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const clock = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (days > 0) {
    return language === "ru" ? `${days} д ${clock}` : `${days} d ${clock}`;
  }
  return clock;
}

export default function DecayPage({ language }: { language: Lang }) {
  const t = language === "ru";

  const [gradeId, setGradeId] = useState("stone");
  const grade = GRADES.find((g) => g.id === gradeId) ?? GRADES[2];

  // Поля хранятся как строки, чтобы ввод можно было свободно редактировать
  // (промежуточные «0», «0.» и пустая строка не должны затираться clamp'ом).
  const [maxHp, setMaxHp] = useState(String(grade.hp));
  const [currentHp, setCurrentHp] = useState(String(grade.hp));
  const [targetHp, setTargetHp] = useState("0");
  const [hours, setHours] = useState(String(grade.hours));

  const [soundOn, setSoundOn] = useState(() => {
    return localStorage.getItem(STORAGE_SOUND) !== "off";
  });
  const [timer, setTimer] = useState<TimerState | null>(loadTimer);
  const [now, setNow] = useState(() => Date.now());
  const finishedRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);

  const safeMax = clampNumber(parseNumberInput(maxHp, grade.hp), 1, 1_000_000, grade.hp);
  const safeCurrent = clampNumber(parseNumberInput(currentHp, safeMax), 0, safeMax, safeMax);
  const safeTarget = clampNumber(parseNumberInput(targetHp, 0), 0, safeMax, 0);
  const safeHours = clampNumber(parseNumberInput(hours, grade.hours), 0.25, 720, grade.hours);

  const hpPerHour = safeMax / safeHours;
  const pctPerHour = 100 / safeHours;
  const timeToZero = (safeCurrent / safeMax) * safeHours;
  const timeToTarget =
    (Math.max(0, safeCurrent - safeTarget) / safeMax) * safeHours;
  const decayedPct = ((safeMax - safeCurrent) / safeMax) * 100;

  const timeline = useMemo(
    () =>
      TIMELINE_HOURS.map((h) => {
        const left = Math.max(0, safeCurrent - hpPerHour * h);
        return { h, left, pct: (left / safeMax) * 100 };
      }),
    [safeCurrent, safeMax, hpPerHour]
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_SOUND, soundOn ? "on" : "off");
  }, [soundOn]);

  useEffect(() => {
    if (timer) {
      localStorage.setItem(STORAGE_TIMER, JSON.stringify(timer));
    } else {
      localStorage.removeItem(STORAGE_TIMER);
    }
  }, [timer]);

  useEffect(() => {
    if (!timer) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timer]);

  const remainingMs = timer ? Math.max(0, timer.endsAt - now) : 0;
  const finished = !!timer && remainingMs <= 0;

  function getAudio(): AudioContext | null {
    try {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      if (!audioRef.current) audioRef.current = new Ctx();
      if (audioRef.current.state === "suspended") {
        audioRef.current.resume().catch(() => undefined);
      }
      return audioRef.current;
    } catch {
      return null;
    }
  }

  function playBeep() {
    const ctx = getAudio();
    if (!ctx) return;
    const start = ctx.currentTime;
    [0, 0.38, 0.76].forEach((offset, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = index === 2 ? 1046 : 830;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.28, start + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.32);
    });
  }

  // Звуковой сигнал в момент окончания таймера (срабатывает один раз).
  useEffect(() => {
    if (!timer) {
      finishedRef.current = false;
      return;
    }
    if (remainingMs <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      if (soundOn) playBeep();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingMs, timer, soundOn]);

  function selectGrade(next: Grade) {
    setGradeId(next.id);
    setMaxHp(String(next.hp));
    setCurrentHp(String(next.hp));
    setTargetHp("0");
    setHours(String(next.hours));
    setTimer(null);
  }

  function commitMaxHp() {
    const next = clampNumber(parseNumberInput(maxHp, grade.hp), 1, 1_000_000, grade.hp);
    setMaxHp(String(next));
    setCurrentHp((hp) => {
      const current = parseNumberInput(hp, next);
      return String(clampNumber(current, 0, next, next));
    });
    setTargetHp((th) => {
      const target = parseNumberInput(th, 0);
      return String(clampNumber(target, 0, next, 0));
    });
  }

  function startTimer() {
    if (timeToZero <= 0) return;
    const totalMs = timeToZero * 3600 * 1000;
    if (soundOn) getAudio();
    finishedRef.current = false;
    setNow(Date.now());
    setTimer({
      endsAt: Date.now() + totalMs,
      totalMs,
      label: `${t ? grade.ru : grade.en} · ${formatNumber(safeCurrent, language)} HP`,
    });
  }

  function stopTimer() {
    finishedRef.current = false;
    setTimer(null);
  }

  const isDefaultHours = Math.abs(safeHours - grade.hours) < 1e-9;
  const timerTotal = timer?.totalMs || 1;
  const timerProgress = timer ? Math.min(100, Math.max(0, (1 - remainingMs / timerTotal) * 100)) : 0;

  return (
    <section className="page" aria-labelledby="decay-title">
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t ? "RUST DECAY CALCULATOR" : "RUST DECAY CALCULATOR"}</div>
          <h1 id="decay-title">
            {t ? "Калькулятор гниения" : "Decay calculator"}
          </h1>
          <p>
            {t
              ? "Рассчитай, когда постройка потеряет прочность, и запусти таймер со звуком."
              : "Estimate when a structure loses health and run a timer with sound."}
          </p>
        </div>
        <div className="heading-icon" aria-hidden="true">
          <Icon name="timer" size={26} />
        </div>
      </div>

      <div className="panel tools-filter-panel">
        <div className="field-label">
          {t ? "МАТЕРИАЛ ПОСТРОЙКИ" : "BUILDING GRADE"}
        </div>
        <div className="grade-options" role="group" aria-label={t ? "Материал" : "Grade"}>
          {GRADES.map((g) => {
            const active = g.id === gradeId;
            return (
              <button
                type="button"
                key={g.id}
                className={`grade-option grade-${g.id} ${active ? "grade-option-active" : ""}`}
                aria-pressed={active}
                onClick={() => selectGrade(g)}
              >
                <strong>{t ? g.ru : g.en}</strong>
                <span className="num">{g.hp.toLocaleString("ru-RU")} HP</span>
                <small className="num">
                  {t ? `${g.hours} ч по умолчанию` : `${g.hours} h default`}
                </small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="decay-layout">
        <div className="panel decay-inputs">
          <h2>{t ? "Параметры блока" : "Block parameters"}</h2>

          <div className="decay-field-grid">
            <div className="form-field">
              <label className="field-label" htmlFor="decay-max-hp">
                {t ? "МАКС. ПРОЧНОСТЬ, HP" : "MAX HEALTH, HP"}
              </label>
              <input
                id="decay-max-hp"
                className="tool-input num"
                type="number"
                inputMode="numeric"
                min={1}
                max={1000000}
                value={maxHp}
                onChange={(e) => {
                  setMaxHp(e.target.value);
                  setTimer(null);
                }}
                onBlur={commitMaxHp}
              />
            </div>

            <div className="form-field">
              <label className="field-label" htmlFor="decay-current-hp">
                {t ? "ТЕКУЩАЯ ПРОЧНОСТЬ, HP" : "CURRENT HEALTH, HP"}
              </label>
              <input
                id="decay-current-hp"
                className="tool-input num"
                type="number"
                inputMode="numeric"
                min={0}
                max={safeMax}
                value={currentHp}
                onChange={(e) => {
                  setCurrentHp(e.target.value);
                  setTimer(null);
                }}
                onBlur={() => setCurrentHp(String(safeCurrent))}
              />
            </div>

            <div className="form-field">
              <label className="field-label" htmlFor="decay-target-hp">
                {t ? "ЦЕЛЕВАЯ ПРОЧНОСТЬ, HP" : "TARGET HEALTH, HP"}
              </label>
              <input
                id="decay-target-hp"
                className="tool-input num"
                type="number"
                inputMode="numeric"
                min={0}
                max={safeMax}
                value={targetHp}
                onChange={(e) => {
                  setTargetHp(e.target.value);
                  setTimer(null);
                }}
                onBlur={() => setTargetHp(String(safeTarget))}
              />
            </div>

            <div className="form-field">
              <label className="field-label" htmlFor="decay-hours">
                {t ? "ПОЛНОЕ ГНИЕНИЕ 100% → 0, ЧАСОВ" : "FULL DECAY 100% → 0, HOURS"}
              </label>
              <div className="decay-hours-row">
                <input
                  id="decay-hours"
                  className="tool-input num"
                  type="number"
                  inputMode="decimal"
                  min={0.25}
                  max={720}
                  step={0.25}
                  value={hours}
                  onChange={(e) => {
                    setHours(e.target.value);
                    setTimer(null);
                  }}
                  onBlur={() => setHours(String(safeHours))}
                />
                {!isDefaultHours && (
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      setHours(String(grade.hours));
                      setTimer(null);
                    }}
                  >
                    {t ? "Сброс" : "Reset"}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="decay-slider-row">
            <span>{t ? "Текущая прочность" : "Current health"}</span>
            <input
              className="decay-slider"
              type="range"
              min={0}
              max={safeMax}
              step={Math.max(1, Math.round(safeMax / 500))}
              value={safeCurrent}
              onChange={(e) => {
                setCurrentHp(e.target.value);
                setTimer(null);
              }}
              aria-label={t ? "Текущая прочность" : "Current health"}
            />
            <strong className="num">
              {formatNumber(safeCurrent, language)} / {formatNumber(safeMax, language)} HP
            </strong>
          </div>

          <div className="decay-progress" aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.max(0, decayedPct))}%` }} />
          </div>
          <div className="decay-progress-caption">
            <span>
              {t ? "Разрушено" : "Decayed"}:{" "}
              <strong className="num">{formatNumber(decayedPct, language, 1)}%</strong>
            </span>
            <span>
              {t ? "Осталось" : "Remaining"}:{" "}
              <strong className="num">{formatNumber(100 - decayedPct, language, 1)}%</strong>
            </span>
          </div>
        </div>

        <div className="decay-results">
          <div className="decay-stat-grid">
            <div className="decay-stat">
              <span>{t ? "Скорость гниения" : "Decay rate"}</span>
              <strong className="num">{formatNumber(pctPerHour, language, 2)}%/ч</strong>
              <small className="num">
                {formatNumber(hpPerHour, language, 1)} HP/{t ? "ч" : "h"}
              </small>
            </div>
            <div className="decay-stat">
              <span>{t ? "До полного разрушения" : "Time to full decay"}</span>
              <strong className="num">{formatHours(timeToZero, language)}</strong>
              <small>
                {t ? "при пустом шкафу" : "with empty TC"}
              </small>
            </div>
            <div className="decay-stat">
              <span>
                {t ? "До" : "Until"} {formatNumber(safeTarget, language)} HP
              </span>
              <strong className="num">{formatHours(timeToTarget, language)}</strong>
              <small>
                {safeCurrent <= safeTarget
                  ? t
                    ? "цель уже достигнута"
                    : "target already reached"
                  : t
                    ? `−${formatNumber(safeCurrent - safeTarget, language)} HP`
                    : `−${formatNumber(safeCurrent - safeTarget, language)} HP`}
              </small>
            </div>
          </div>

          <div className="panel decay-timeline">
            <div className="section-heading">
              <div>
                <h2>{t ? "Прогноз по часам" : "Hour-by-hour forecast"}</h2>
                <span>
                  {t
                    ? `${t ? grade.ru : grade.en} · линейная модель`
                    : `${grade.en} · linear model`}
                </span>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t ? "Через" : "After"}</th>
                    <th>{t ? "Осталось HP" : "HP left"}</th>
                    <th>{t ? "Осталось %" : "Left %"}</th>
                  </tr>
                </thead>
                <tbody>
                  {timeline.map((row) => (
                    <tr key={row.h}>
                      <td>
                        {row.h} {t ? "ч" : "h"}
                      </td>
                      <td className="num">{formatNumber(row.left, language, 1)}</td>
                      <td className="num">{formatNumber(row.pct, language, 1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className={`panel decay-timer ${finished ? "decay-timer-finished" : ""}`}>
        <div className="decay-timer-info">
          <div className="eyebrow">{t ? "ТАЙМЕР ГНИЕНИЯ" : "DECAY TIMER"}</div>
          <div className="decay-countdown num">
            {timer
              ? formatCountdown(remainingMs, language)
              : formatCountdown(timeToZero * 3600 * 1000, language)}
          </div>
          <p>
            {timer
              ? finished
                ? t
                  ? "Время вышло: блок полностью сгнил."
                  : "Time is up: the structure has fully decayed."
                : `${timer.label} · ${t ? "до полного разрушения" : "until full decay"}`
              : t
                ? "Запусти таймер — приложение предупредит звуком, когда прочность упадёт до нуля."
                : "Start the timer — the app will beep when health reaches zero."}
          </p>
        </div>

        <div className="decay-timer-actions">
          <button
            type="button"
            className="primary-button"
            onClick={startTimer}
            disabled={timeToZero <= 0}
          >
            <Icon name="timer" size={16} />
            {timer
              ? t
                ? "Перезапустить"
                : "Restart"
              : t
                ? "Запустить таймер"
                : "Start timer"}
          </button>

          {timer && (
            <button type="button" className="ghost-button" onClick={stopTimer}>
              <Icon name="close" size={15} />
              {t ? "Остановить" : "Stop"}
            </button>
          )}

          <button
            type="button"
            className={`ghost-button decay-sound-toggle ${soundOn ? "decay-sound-on" : ""}`}
            aria-pressed={soundOn}
            onClick={() => {
              setSoundOn((v) => !v);
              if (!soundOn) getAudio();
            }}
          >
            <Icon name={soundOn ? "check" : "close"} size={14} />
            {soundOn ? (t ? "Звук вкл" : "Sound on") : t ? "Звук выкл" : "Sound off"}
          </button>
        </div>

        {timer && (
          <div className="decay-timer-progress" aria-hidden="true">
            <span style={{ width: `${timerProgress}%` }} />
          </div>
        )}
      </div>

      <div className="notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {t
            ? "Базовые таймеры полного гниения при пустом шкафу: солома — 1 ч, дерево — 3 ч, камень — 5 ч, металл — 8 ч, броня — 12 ч (ориентировочные значения для ванильного Rust). Если блок повреждён, оставшееся время пропорционально его HP. На модифицированных серверах скорость может отличаться — при необходимости измени время полного гниения вручную."
            : "Base full-decay timers with an empty tool cupboard: twig — 1 h, wood — 3 h, stone — 5 h, sheet metal — 8 h, armored — 12 h (approximate vanilla values). Damaged blocks decay proportionally to their current HP. Modded servers may differ — adjust the full decay time manually if needed."}
        </span>
      </div>
    </section>
  );
}
