import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "../icons";
import {
  useRaidAlarm,
  type RaidAlarmConfig,
  type RaidAlarmSensor,
} from "../lib/RaidAlarmContext";
import {
  normalizeServerHost,
  validateCredentials,
  type CredentialField,
} from "../lib/rustplusClient";
import "./raidAlarm.css";

type Language = "ru" | "en";

type ConnectionDraft = {
  server: string;
  port: string;
  playerId: string;
  playerToken: string;
  useProxy: boolean;
};

type SensorRuntime = "off" | "unknown" | "idle" | "triggered" | "error";

function draftFromConfig(config: RaidAlarmConfig): ConnectionDraft {
  return {
    server: config.server,
    port: config.port,
    playerId: config.playerId,
    playerToken: config.playerToken,
    useProxy: config.useProxy,
  };
}

function cleanDraft(draft: ConnectionDraft): ConnectionDraft {
  return {
    server: normalizeServerHost(draft.server),
    port: draft.port.trim(),
    playerId: draft.playerId.trim(),
    playerToken: draft.playerToken.trim(),
    useProxy: draft.useProxy,
  };
}

function isDraftDirty(draft: ConnectionDraft, config: RaidAlarmConfig): boolean {
  const cleaned = cleanDraft(draft);
  return (
    cleaned.server !== normalizeServerHost(config.server) ||
    cleaned.port !== config.port.trim() ||
    cleaned.playerId !== config.playerId.trim() ||
    cleaned.playerToken !== config.playerToken.trim() ||
    cleaned.useProxy !== config.useProxy
  );
}

function credentialMessage(issue: CredentialField, ru: boolean): string {
  if (issue === "server") {
    return ru
      ? "Укажи IP или домен сервера — например, play.example.com."
      : "Enter the server IP or hostname, e.g. play.example.com.";
  }
  if (issue === "port") {
    return ru
      ? "App-порт — число от 1 до 65535 (обычно 28082)."
      : "App port must be a number from 1 to 65535 (usually 28082).";
  }
  if (issue === "playerId") {
    return ru
      ? "Steam ID64 должен состоять ровно из 17 цифр."
      : "Steam ID64 must contain exactly 17 digits.";
  }
  return ru
    ? "playerToken — целое число из Rust+ (может быть отрицательным)."
    : "playerToken is an integer from Rust+ (it may be negative).";
}

function formatEventTime(at: number, language: Language): string {
  const date = new Date(at);
  const now = new Date();
  const locale = language === "ru" ? "ru-RU" : "en-US";
  const time = date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (date.toDateString() === now.toDateString()) {
    return language === "ru" ? `сегодня, ${time}` : `today, ${time}`;
  }

  return date.toLocaleString(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function runtimeState(
  sensor: RaidAlarmSensor,
  connected: boolean,
  sensorStates: Record<number, "idle" | "triggered" | "error">
): SensorRuntime {
  if (!sensor.enabled) return "off";
  const known = sensorStates[sensor.entityId];
  if (known === "error") return "error";
  if (!connected) return "unknown";
  const state = known ?? "idle";
  return state;
}

const RUNTIME_LABELS: Record<SensorRuntime, { ru: string; en: string }> = {
  off: { ru: "ВЫКЛЮЧЕН", en: "OFF" },
  unknown: { ru: "НЕТ СВЯЗИ", en: "OFFLINE" },
  idle: { ru: "НАБЛЮДЕНИЕ", en: "WATCHING" },
  triggered: { ru: "СИГНАЛ", en: "ALARM" },
  error: { ru: "ОШИБКА", en: "ERROR" },
};

export default function RaidAlarmPage({ language }: { language: Language }) {
  const ru = language === "ru";
  const {
    config,
    updateConfig,
    sensors,
    addSensor,
    updateSensor,
    removeSensor,
    events,
    clearEvents,
    connection,
    reconnect,
    serverInfo,
    sensorStates,
    activeAlarm,
    testAlarm,
    unlockAudio,
    requestNativePermission,
  } = useRaidAlarm();

  const [draft, setDraft] = useState<ConnectionDraft>(() =>
    draftFromConfig(config)
  );
  const [showToken, setShowToken] = useState(false);
  const [connectError, setConnectError] = useState("");
  const [saved, setSaved] = useState(false);
  const [sensorName, setSensorName] = useState("");
  const [sensorId, setSensorId] = useState("");
  const [sensorError, setSensorError] = useState("");
  const [nativeDenied, setNativeDenied] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const draftIssue = validateCredentials(draft);
  const dirty = isDraftDirty(draft, config);
  const enabledSensors = sensors.filter((sensor) => sensor.enabled);
  const connected = connection.status === "connected";
  const canConnect = !draftIssue && sensors.some((sensor) => sensor.enabled);

  const lastTrigger =
    events.find((event) => event.kind === "trigger") ?? null;

  type HeroMode = "active" | "connecting" | "reconnecting" | "error" | "disarmed";

  let heroMode: HeroMode = "disarmed";
  let heroTitle = ru ? "Защита выключена" : "Protection is off";
  let heroText =
    ru
      ? "Нажми «Подключить защиту», чтобы следить за датчиками базы."
      : "Click “Enable shield” to start monitoring your base sensors.";

  if (config.armed) {
    if (connection.status === "connected") {
      heroMode = "active";
      heroTitle = ru ? "Щит базы активен" : "Base shield is active";
      const serverLabel = serverInfo?.name
        ? ru
          ? `Сервер «${serverInfo.name}»`
          : `Server “${serverInfo.name}”`
        : "Rust+";
      heroText = ru
        ? `${serverLabel} · наблюдение за ${enabledSensors.length} датч. · сигнал придёт сразу`
        : `${serverLabel} · watching ${enabledSensors.length} sensor(s) · alerts arrive instantly`;
    } else if (connection.status === "connecting") {
      heroMode = "connecting";
      heroTitle = ru ? "Подключаемся к Rust+…" : "Connecting to Rust+…";
      heroText = ru
        ? "Устанавливаем соединение с сервером и проверяем датчики."
        : "Establishing a connection and checking your sensors.";
    } else if (connection.status === "reconnecting") {
      heroMode = "reconnecting";
      heroTitle = ru ? "Переподключение…" : "Reconnecting…";
      const seconds = Math.max(
        1,
        Math.ceil((connection.retryInMs ?? 1500) / 1000)
      );
      heroText = ru
        ? `Связь с Rust+ потеряна. Следующая попытка через ${seconds} с. Проверь IP, порт и playerToken.`
        : `Connection to Rust+ lost. Next attempt in ${seconds}s. Check the IP, port and playerToken.`;
    } else if (connection.status === "error") {
      heroMode = "error";
      if (connection.issue === "auth") {
        heroTitle = ru ? "Rust+ отклонил подключение" : "Rust+ rejected the connection";
        heroText = ru
          ? "Проверь playerToken и Steam ID64, затем сохрани данные заново."
          : "Check playerToken and Steam ID64, then save the details again.";
      } else if (connection.issue === "sensors") {
        heroTitle = ru ? "Нет активных датчиков" : "No active sensors";
        heroText = ru
          ? "Включи хотя бы один Smart Alarm в списке ниже."
          : "Enable at least one Smart Alarm in the list below.";
      } else {
        heroTitle = ru ? "Заполни данные Rust+" : "Complete Rust+ details";
        heroText = ru
          ? "Без корректных IP, порта, Steam ID64 и playerToken защита не запустится."
          : "The shield cannot start without a valid IP, port, Steam ID64 and playerToken.";
      }
    } else {
      heroMode = "connecting";
      heroTitle = ru ? "Подготовка подключения…" : "Preparing connection…";
    }
  } else if (
    validateCredentials(config) ||
    !sensors.some((sensor) => sensor.enabled)
  ) {
    heroTitle = ru ? "Настрой щит базы" : "Set up your base shield";
    heroText = ru
      ? "Сохрани данные Rust+ и добавь хотя бы один Smart Alarm — уведомление о рейде появится мгновенно."
      : "Save your Rust+ details and add at least one Smart Alarm — raid alerts will appear instantly.";
  }

  const requirements: string[] = [];
  if (!config.armed) {
    if (draftIssue) {
      requirements.push(
        ru
          ? "Заполни и сохрани данные Rust+ справа."
          : "Fill in and save the Rust+ details on the right."
      );
    }
    if (!sensors.some((sensor) => sensor.enabled)) {
      requirements.push(
        ru
          ? "Добавь и включи хотя бы один датчик."
          : "Add and enable at least one sensor."
      );
    }
  }

  function flashSaved() {
    setSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSaved(false);
      savedTimerRef.current = null;
    }, 2400);
  }

  function handleArmToggle() {
    if (config.armed) {
      updateConfig({ armed: false });
      return;
    }
    if (!canConnect) return;

    unlockAudio();
    if (dirty) {
      const cleaned = cleanDraft(draft);
      updateConfig(cleaned);
      setDraft(cleaned);
    }
    updateConfig({ armed: true });

    if (config.nativeNotifications) {
      void requestNativePermission().then((granted) => {
        if (!granted) setNativeDenied(true);
      });
    }
  }

  function handleTestAlarm() {
    unlockAudio();
    testAlarm();
  }

  function handleSaveConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = cleanDraft(draft);
    const issue = validateCredentials(cleaned);
    if (issue) {
      setConnectError(credentialMessage(issue, ru));
      return;
    }

    setConnectError("");
    updateConfig(cleaned);
    setDraft(cleaned);
    reconnect();
    flashSaved();
  }

  function handleAddSensor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rawId = sensorId.trim();

    if (!/^\d+$/.test(rawId)) {
      setSensorError(
        ru
          ? "Entity ID должен состоять только из цифр."
          : "Entity ID must contain digits only."
      );
      return;
    }

    const entityId = Number(rawId);
    if (
      !Number.isSafeInteger(entityId) ||
      entityId <= 0 ||
      entityId > 0xffffffff
    ) {
      setSensorError(
        ru
          ? "Entity ID вне допустимого диапазона (1–4 294 967 295)."
          : "Entity ID is out of range (1–4,294,967,295)."
      );
      return;
    }

    const name =
      sensorName.trim() ||
      `${ru ? "Датчик" : "Sensor"} ${sensors.length + 1}`;
    const result = addSensor(name, entityId);
    if (!result.ok) {
      setSensorError(
        ru
          ? "Датчик с таким Entity ID уже добавлен."
          : "A sensor with this Entity ID already exists."
      );
      return;
    }

    setSensorName("");
    setSensorId("");
    setSensorError("");
  }

  function handleNativeToggle(checked: boolean) {
    updateConfig({ nativeNotifications: checked });
    if (!checked) {
      setNativeDenied(false);
      return;
    }
    unlockAudio();
    void requestNativePermission().then((granted) => {
      setNativeDenied(!granted);
    });
  }

  return (
    <section className="page ra-page" aria-labelledby="ra-title">
      <div className="page-heading ra-page-heading">
        <div>
          <div className="eyebrow">BASE PROTECTION</div>
          <h1 id="ra-title">{ru ? "Щит базы" : "Base Shield"}</h1>
          <p>
            {ru
              ? "Мгновенное уведомление на ПК, если Smart Alarm в Rust+ зафиксировал рейд."
              : "Instant desktop alerts when a Rust+ Smart Alarm detects a raid."}
          </p>
        </div>

        <div className="heading-icon" aria-hidden="true">
          <Icon name="siren" size={26} />
        </div>
      </div>

      <div
        className={`ra-hero ra-hero-${heroMode} ${
          activeAlarm?.kind === "trigger" ? "ra-hero-alarm" : ""
        }`}
      >
        <div className="ra-hero-main">
          <div className="ra-radar" aria-hidden="true">
            <span className="ra-radar-ring ra-ring-1" />
            <span className="ra-radar-ring ra-ring-2" />
            <span className="ra-radar-ring ra-ring-3" />
            <span className="ra-radar-core">
              <Icon
                name={heroMode === "active" ? "shield" : "siren"}
                size={32}
              />
            </span>
          </div>

          <div className="ra-hero-copy">
            <span className="ra-hero-kicker">
              <span className="ra-hero-dot" aria-hidden="true" />
              {heroMode === "active"
                ? ru
                  ? "ЗАЩИТА АКТИВНА"
                  : "PROTECTION ACTIVE"
                : heroMode === "reconnecting" || heroMode === "connecting"
                  ? ru
                    ? "СОЕДИНЕНИЕ"
                    : "CONNECTION"
                  : heroMode === "error"
                    ? ru
                      ? "ТРЕБУЕТСЯ ВНИМАНИЕ"
                      : "ATTENTION NEEDED"
                    : ru
                      ? "ОЖИДАНИЕ"
                      : "STANDBY"}
            </span>
            <h2>{heroTitle}</h2>
            <p>{heroText}</p>

            {requirements.length > 0 && (
              <ul className="ra-hero-requirements">
                {requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="ra-hero-side">
          <div className="ra-hero-actions">
            <button
              type="button"
              className={`ra-hero-btn ${
                config.armed ? "ra-hero-btn-off" : "ra-hero-btn-on"
              }`}
              onClick={handleArmToggle}
              disabled={!config.armed && !canConnect}
              title={
                !config.armed && !canConnect
                  ? ru
                    ? "Сначала сохрани данные Rust+ и добавь хотя бы один датчик"
                    : "First save Rust+ details and add at least one sensor"
                  : undefined
              }
            >
              <Icon name={config.armed ? "close" : "shield"} size={17} />
              {config.armed
                ? ru
                  ? "Отключить защиту"
                  : "Disable shield"
                : ru
                  ? "Подключить защиту"
                  : "Enable shield"}
            </button>

            <button
              type="button"
              className="ra-hero-btn ra-hero-btn-test"
              onClick={handleTestAlarm}
            >
              <Icon name="bell" size={17} />
              {ru ? "Тест тревоги" : "Test alarm"}
            </button>
          </div>

          <div className="ra-hero-stats">
            <div className="ra-hero-stat">
              <span>{ru ? "Датчики" : "Sensors"}</span>
              <strong>
                {enabledSensors.length} / {sensors.length}
              </strong>
            </div>
            <div className="ra-hero-stat">
              <span>{ru ? "События" : "Events"}</span>
              <strong>{events.length}</strong>
            </div>
            <div className="ra-hero-stat">
              <span>{ru ? "Последняя тревога" : "Last alarm"}</span>
              <strong>
                {lastTrigger
                  ? formatEventTime(lastTrigger.at, language)
                  : "—"}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <div className="ra-grid">
        <div className="ra-col-main">
          <div className="panel ra-panel">
            <div className="ra-panel-head">
              <div>
                <span className="ra-panel-eyebrow">SMART ALARM</span>
                <h2>{ru ? "Датчики рейда" : "Raid sensors"}</h2>
                <p>
                  {ru
                    ? "Добавь Smart Alarm из Rust+. При срабатывании появится баннер и включится сирена."
                    : "Add a Rust+ Smart Alarm. When it triggers, you get a banner and a siren."}
                </p>
              </div>
              <div className="ra-panel-icon" aria-hidden="true">
                <Icon name="siren" size={20} />
              </div>
            </div>

            <form
              className="ra-sensor-form"
              onSubmit={handleAddSensor}
              noValidate
            >
              <div className="ra-form-field ra-sensor-name-field">
                <label htmlFor="ra-sensor-name">
                  {ru ? "Название" : "Name"}
                </label>
                <input
                  id="ra-sensor-name"
                  className="tool-input"
                  value={sensorName}
                  onChange={(event) => {
                    setSensorName(event.target.value);
                    if (sensorError) setSensorError("");
                  }}
                  placeholder={
                    ru ? "Например, вход в базу" : "e.g. Main entrance"
                  }
                  maxLength={48}
                  autoComplete="off"
                />
              </div>

              <div className="ra-form-field ra-sensor-id-field">
                <label htmlFor="ra-sensor-id">Entity ID</label>
                <input
                  id="ra-sensor-id"
                  className="tool-input num"
                  value={sensorId}
                  onChange={(event) => {
                    setSensorId(event.target.value);
                    if (sensorError) setSensorError("");
                  }}
                  placeholder="1234567"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>

              <button
                type="submit"
                className="primary-button ra-add-sensor-btn"
              >
                <Icon name="plus" size={16} />
                {ru ? "Добавить" : "Add"}
              </button>
            </form>

            {sensorError && (
              <div className="ra-inline-error" role="alert">
                <Icon name="info" size={14} />
                <span>{sensorError}</span>
              </div>
            )}

            {sensors.length === 0 ? (
              <div className="ra-empty">
                <div className="ra-empty-icon" aria-hidden="true">
                  <Icon name="siren" size={26} />
                </div>
                <strong>
                  {ru ? "Пока нет датчиков" : "No sensors yet"}
                </strong>
                <span>
                  {ru
                    ? "Укажи имя и Entity ID Smart Alarm, чтобы начать следить за базой."
                    : "Enter a name and the Smart Alarm Entity ID to start monitoring."}
                </span>
              </div>
            ) : (
              <div className="ra-sensor-list">
                {sensors.map((sensor) => {
                  const state = runtimeState(
                    sensor,
                    connected,
                    sensorStates
                  );
                  return (
                    <div
                      key={sensor.id}
                      className={`ra-sensor ra-sensor-${state}`}
                    >
                      <span
                        className={`ra-sensor-dot ra-dot-${state}`}
                        aria-hidden="true"
                      />

                      <div className="ra-sensor-info">
                        <strong>{sensor.name}</strong>
                        <span>
                          <span className="num">ID {sensor.entityId}</span>
                          {sensor.lastTriggeredAt
                            ? ` · ${
                                ru ? "тревога" : "alarm"
                              }: ${formatEventTime(
                                sensor.lastTriggeredAt,
                                language
                              )}`
                            : ""}
                        </span>
                      </div>

                      <span
                        className={`ra-sensor-status ra-status-${state}`}
                      >
                        {RUNTIME_LABELS[state][language]}
                      </span>

                      <label
                        className="ra-switch"
                        title={
                          sensor.enabled
                            ? ru
                              ? "Выключить датчик"
                              : "Disable sensor"
                            : ru
                              ? "Включить датчик"
                              : "Enable sensor"
                        }
                      >
                        <input
                          type="checkbox"
                          checked={sensor.enabled}
                          onChange={(event) =>
                            updateSensor(sensor.id, {
                              enabled: event.target.checked,
                            })
                          }
                          aria-label={
                            ru
                              ? `Следить за датчиком «${sensor.name}»`
                              : `Monitor sensor “${sensor.name}”`
                          }
                        />
                        <span className="ra-switch-track" aria-hidden="true">
                          <span className="ra-switch-thumb" />
                        </span>
                      </label>

                      <button
                        type="button"
                        className="ra-icon-btn"
                        onClick={() => removeSensor(sensor.id)}
                        title={ru ? "Удалить датчик" : "Remove sensor"}
                        aria-label={
                          ru
                            ? `Удалить датчик «${sensor.name}»`
                            : `Remove sensor “${sensor.name}”`
                        }
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="panel ra-panel">
            <div className="ra-panel-head">
              <div>
                <span className="ra-panel-eyebrow">ALERTS</span>
                <h2>{ru ? "Уведомления" : "Notifications"}</h2>
                <p>
                  {ru
                    ? "Настрой звук и системный баннер Windows для тревоги."
                    : "Configure the siren sound and Windows notification banner."}
                </p>
              </div>
              <div className="ra-panel-icon" aria-hidden="true">
                <Icon name="bell" size={20} />
              </div>
            </div>

            <div className="ra-setting-list">
              <div className="ra-setting-row">
                <div className="ra-setting-text">
                  <strong>{ru ? "Звук сирены" : "Siren sound"}</strong>
                  <span>
                    {ru
                      ? "Двухтональная сирена играет до 90 секунд, пока её не остановят."
                      : "A two-tone siren plays for up to 90 seconds until stopped."}
                  </span>
                </div>
                <label className="ra-switch">
                  <input
                    type="checkbox"
                    checked={config.soundEnabled}
                    onChange={(event) => {
                      unlockAudio();
                      updateConfig({ soundEnabled: event.target.checked });
                    }}
                    aria-label={ru ? "Звук сирены" : "Siren sound"}
                  />
                  <span className="ra-switch-track" aria-hidden="true">
                    <span className="ra-switch-thumb" />
                  </span>
                </label>
              </div>

              {config.soundEnabled && (
                <div className="ra-volume-row">
                  <Icon name="volume" size={17} />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={config.volume}
                    onChange={(event) =>
                      updateConfig({ volume: Number(event.target.value) })
                    }
                    className="ra-range"
                    aria-label={ru ? "Громкость сирены" : "Siren volume"}
                  />
                  <span className="num ra-volume-value">{config.volume}%</span>
                </div>
              )}

              <div className="ra-setting-row">
                <div className="ra-setting-text">
                  <strong>
                    {ru
                      ? "Уведомления Windows"
                      : "Windows notifications"}
                  </strong>
                  <span>
                    {ru
                      ? "Системный баннер появится, даже если окно RUST TRACK свёрнуто."
                      : "A system banner appears even when RUST TRACK is minimized."}
                  </span>
                </div>
                <label className="ra-switch">
                  <input
                    type="checkbox"
                    checked={config.nativeNotifications}
                    onChange={(event) =>
                      handleNativeToggle(event.target.checked)
                    }
                    aria-label={
                      ru ? "Уведомления Windows" : "Windows notifications"
                    }
                  />
                  <span className="ra-switch-track" aria-hidden="true">
                    <span className="ra-switch-thumb" />
                  </span>
                </label>
              </div>
            </div>

            {nativeDenied && (
              <div className="ra-inline-warning" role="status">
                <Icon name="info" size={14} />
                <span>
                  {ru
                    ? "Система не выдала разрешение на уведомления. Всплывающее окно внутри RUST TRACK продолжит работать."
                    : "The system denied notification permission. The in-app popup will keep working."}
                </span>
              </div>
            )}

            <div className="ra-preview-wrap">
              <div className="ra-preview" aria-hidden="true">
                <span className="ra-preview-avatar">
                  <Icon name="siren" size={16} />
                </span>
                <div className="ra-preview-body">
                  <div className="ra-preview-top">
                    <strong>RUST TRACK</strong>
                    <span>{ru ? "сейчас" : "now"}</span>
                  </div>
                  <b>{ru ? "Тревога: вход в базу" : "Alarm: main entrance"}</b>
                  <p>
                    {ru
                      ? "Сработал датчик рейда. Возможна атака на базу!"
                      : "Raid sensor triggered. Your base may be under attack!"}
                  </p>
                </div>
              </div>
              <span className="ra-preview-caption">
                {ru
                  ? "Так выглядит всплывающее окно. Нажми «Тест тревоги» вверху, чтобы проверить."
                  : "This is how the popup looks. Hit “Test alarm” above to try it."}
              </span>
            </div>
          </div>
        </div>

        <div className="ra-col-side">
          <div className="panel ra-panel">
            <div className="ra-panel-head">
              <div>
                <span className="ra-panel-eyebrow">RUST+ CONNECTION</span>
                <h2>
                  {ru ? "Подключение к Rust+" : "Rust+ connection"}
                </h2>
                <p>
                  {ru
                    ? "Данные сервера и игрока из Rust+ pairing."
                    : "Server and player details from your Rust+ pairing."}
                </p>
              </div>
              <div className="ra-panel-icon" aria-hidden="true">
                <Icon name="wifi" size={20} />
              </div>
            </div>

            <form
              className="ra-connection-form"
              onSubmit={handleSaveConnection}
              noValidate
            >
              <div className="ra-form-row">
                <div className="ra-form-field">
                  <label htmlFor="ra-server">
                    {ru ? "IP или домен сервера" : "Server IP or hostname"}
                  </label>
                  <input
                    id="ra-server"
                    className="tool-input"
                    value={draft.server}
                    onChange={(event) => {
                      setDraft((prev) => ({
                        ...prev,
                        server: event.target.value,
                      }));
                      if (connectError) setConnectError("");
                    }}
                    placeholder="play.example.com"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>

                <div className="ra-form-field ra-port-field">
                  <label htmlFor="ra-port">App-{ru ? "порт" : "port"}</label>
                  <input
                    id="ra-port"
                    className="tool-input num"
                    value={draft.port}
                    onChange={(event) => {
                      setDraft((prev) => ({
                        ...prev,
                        port: event.target.value,
                      }));
                      if (connectError) setConnectError("");
                    }}
                    placeholder="28082"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              </div>

              <div className="ra-form-field">
                <label htmlFor="ra-player-id">Steam ID64</label>
                <input
                  id="ra-player-id"
                  className="tool-input num"
                  value={draft.playerId}
                  onChange={(event) => {
                    setDraft((prev) => ({
                      ...prev,
                      playerId: event.target.value,
                    }));
                    if (connectError) setConnectError("");
                  }}
                  placeholder="76561198000000000"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>

              <div className="ra-form-field">
                <label htmlFor="ra-token">Player Token</label>
                <div className="ra-token-wrap">
                  <input
                    id="ra-token"
                    className="tool-input num"
                    type={showToken ? "text" : "password"}
                    value={draft.playerToken}
                    onChange={(event) => {
                      setDraft((prev) => ({
                        ...prev,
                        playerToken: event.target.value,
                      }));
                      if (connectError) setConnectError("");
                    }}
                    placeholder={ru ? "число из Rust+" : "number from Rust+"}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="ra-token-toggle"
                    onClick={() => setShowToken((value) => !value)}
                    aria-label={
                      showToken
                        ? ru
                          ? "Скрыть playerToken"
                          : "Hide playerToken"
                        : ru
                          ? "Показать playerToken"
                          : "Show playerToken"
                    }
                    title={
                      showToken
                        ? ru
                          ? "Скрыть"
                          : "Hide"
                        : ru
                          ? "Показать"
                          : "Show"
                    }
                  >
                    <Icon name={showToken ? "eyeOff" : "eye"} size={16} />
                  </button>
                </div>
              </div>

              <label className="ra-check-row">
                <input
                  type="checkbox"
                  checked={draft.useProxy}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      useProxy: event.target.checked,
                    }))
                  }
                />
                <span>
                  <strong>
                    {ru
                      ? "Через прокси Facepunch"
                      : "Via Facepunch proxy"}
                  </strong>
                  <small>
                    {ru
                      ? "Рекомендуется — тот же защищённый путь, что у официального Rust+."
                      : "Recommended — the same secure route the official Rust+ app uses."}
                  </small>
                </span>
              </label>

              {connectError && (
                <div className="ra-inline-error" role="alert">
                  <Icon name="info" size={14} />
                  <span>{connectError}</span>
                </div>
              )}

              <div className="ra-connection-actions">
                <button type="submit" className="primary-button">
                  <Icon
                    name={config.armed && dirty ? "refresh" : "check"}
                    size={16}
                  />
                  {saved && !dirty
                    ? ru
                      ? "Сохранено"
                      : "Saved"
                    : config.armed
                      ? ru
                        ? "Сохранить и переподключить"
                        : "Save & reconnect"
                      : ru
                        ? "Сохранить данные"
                        : "Save details"}
                </button>

                {dirty && (
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      setDraft(draftFromConfig(config));
                      setConnectError("");
                    }}
                  >
                    {ru ? "Сбросить" : "Reset"}
                  </button>
                )}
              </div>
            </form>

            <details className="ra-help">
              <summary>
                <span>
                  <Icon name="info" size={15} />
                  {ru ? "Где взять эти данные?" : "Where do I get these?"}
                </span>
                <span className="ra-help-chevron" aria-hidden="true">
                  ▾
                </span>
              </summary>
              <div className="ra-help-body">
                {ru ? (
                  <ol>
                    <li>
                      В игре открой Rust+ и нажми «Pair with Server». Порт
                      приложения обычно <code>28082</code>.
                    </li>
                    <li>
                      Возьми из Rust+ IP/домен, порт, Steam ID64 и playerToken.
                      Если используешь утилиту{" "}
                      <code>@liamcottle/rustplus.js</code>, подойдут данные из
                      вывода <code>fcm-listen</code>.
                    </li>
                    <li>
                      Поставь на базе Smart Alarm, нажми на нём «Pair» в игре и
                      добавь его Entity ID слева. Entity ID показывает команда{" "}
                      <code>lookingat_debug</code> (нужны права админа сервера).
                    </li>
                    <li>
                      Нажми «Сохранить данные», затем «Подключить защиту».
                      Приложение должно быть открыто — окно можно свернуть.
                    </li>
                  </ol>
                ) : (
                  <ol>
                    <li>
                      Open Rust+ in game and press “Pair with Server”. The app
                      port is usually <code>28082</code>.
                    </li>
                    <li>
                      Copy the IP/hostname, port, Steam ID64 and playerToken
                      from Rust+. With <code>@liamcottle/rustplus.js</code>,
                      use the output of <code>fcm-listen</code>.
                    </li>
                    <li>
                      Place a Smart Alarm at your base, press “Pair” on it in
                      game and add its Entity ID on the left. Entity IDs can be
                      shown with <code>lookingat_debug</code> (server admin
                      required).
                    </li>
                    <li>
                      Press “Save details”, then “Enable shield”. RUST TRACK
                      must stay open — you can minimize the window.
                    </li>
                  </ol>
                )}
                <p>
                  {ru
                    ? "playerToken хранится только в локальном хранилище этого ПК и отправляется напрямую в Rust+ или через прокси Facepunch."
                    : "playerToken is stored only in this PC's local storage and is sent directly to Rust+ or via the Facepunch proxy."}
                </p>
              </div>
            </details>
          </div>
        </div>
      </div>

      <div className="panel ra-panel ra-history">
        <div className="ra-panel-head">
          <div>
            <span className="ra-panel-eyebrow">EVENT LOG</span>
            <h2>{ru ? "Журнал тревог" : "Alarm history"}</h2>
            <p>
              {ru
                ? "Последние срабатывания датчиков и тесты уведомлений."
                : "Recent sensor triggers and notification tests."}
            </p>
          </div>

          <button
            type="button"
            className="ghost-button small-button"
            onClick={clearEvents}
            disabled={events.length === 0}
          >
            <Icon name="trash" size={14} />
            {ru ? "Очистить" : "Clear"}
          </button>
        </div>

        {events.length === 0 ? (
          <div className="ra-empty ra-empty-compact">
            <div className="ra-empty-icon" aria-hidden="true">
              <Icon name="history" size={24} />
            </div>
            <strong>{ru ? "Тревог пока не было" : "No alarms yet"}</strong>
            <span>
              {ru
                ? "Здесь появятся срабатывания Smart Alarm и тестовые уведомления."
                : "Smart Alarm triggers and test notifications will appear here."}
            </span>
          </div>
        ) : (
          <ul className="ra-history-list">
            {events.map((event) => {
              const isTrigger = event.kind === "trigger";
              return (
                <li
                  key={event.id}
                  className={`ra-history-item ${
                    isTrigger ? "ra-history-trigger" : ""
                  }`}
                >
                  <span className="ra-history-icon" aria-hidden="true">
                    <Icon
                      name={isTrigger ? "siren" : "bell"}
                      size={16}
                    />
                  </span>
                  <div className="ra-history-info">
                    <strong>
                      {isTrigger
                        ? ru
                          ? `Сработал датчик «${event.sensorName}»`
                          : `Sensor “${event.sensorName}” triggered`
                        : ru
                          ? "Тест уведомления"
                          : "Notification test"}
                    </strong>
                    <span>
                      {formatEventTime(event.at, language)}
                      {event.entityId !== undefined
                        ? ` · ID ${event.entityId}`
                        : ""}
                    </span>
                  </div>
                  <span
                    className={`ra-history-tag ${
                      isTrigger ? "ra-tag-alarm" : "ra-tag-test"
                    }`}
                  >
                    {isTrigger
                      ? ru
                        ? "ТРЕВОГА"
                        : "ALARM"
                      : ru
                        ? "ТЕСТ"
                        : "TEST"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="notice ra-notice" role="note">
        <Icon name="info" size={16} className="notice-icon" />
        <span>
          {ru
            ? "Rust не передаёт события рейда напрямую: сигнал приходит от Smart Alarm, привязанного к Rust+. Пока RUST TRACK открыт (окно можно свернуть), он слушает сервер и сразу показывает уведомление и включает сирену. RUST TRACK — неофициальный фанатский проект."
            : "Rust does not expose raid events directly: the signal comes from a Smart Alarm paired with Rust+. While RUST TRACK is open (you can minimize it), it listens to the server and instantly shows an alert and sounds the siren. RUST TRACK is an unofficial fan project."}
        </span>
      </div>
    </section>
  );
}
