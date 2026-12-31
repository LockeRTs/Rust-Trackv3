import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "../icons";
import { alarmSound } from "./alarmSound";
import {
  RustPlusAppError,
  RustPlusClient,
  toCredentials,
  validateCredentials,
  type RustPlusStatus,
} from "./rustplusClient";
import type {
  RustPlusEntityChanged,
  RustPlusServerInfo,
} from "./rustplusProto";

const STORAGE_CONFIG = "rust-track-raid-alarm-config-v1";
const STORAGE_SENSORS = "rust-track-raid-alarm-sensors-v1";
const STORAGE_EVENTS = "rust-track-raid-alarm-events-v1";

const ALERT_DEDUPE_MS = 15000;
const RAID_SOUND_MS = 90000;
const TEST_SOUND_MS = 8000;
const MAX_EVENTS = 60;

export type RaidAlarmConfig = {
  server: string;
  port: string;
  playerId: string;
  playerToken: string;
  useProxy: boolean;
  armed: boolean;
  soundEnabled: boolean;
  nativeNotifications: boolean;
  volume: number;
};

export type RaidAlarmSensor = {
  id: string;
  name: string;
  entityId: number;
  enabled: boolean;
  addedAt: number;
  lastTriggeredAt?: number;
};

export type RaidAlarmEvent = {
  id: string;
  kind: "trigger" | "test";
  sensorName: string;
  entityId?: number;
  at: number;
};

export type SensorRuntimeState = "idle" | "triggered" | "error";

export type RaidConnectionIssue = "credentials" | "sensors" | "auth";

export type RaidConnection = {
  status: "disconnected" | "connecting" | "connected" | "reconnecting" | "error";
  issue?: RaidConnectionIssue;
  attempt?: number;
  retryInMs?: number;
};

type AddSensorResult =
  | { ok: true; sensor: RaidAlarmSensor }
  | { ok: false; reason: "duplicate" };

type RaidAlarmContextValue = {
  config: RaidAlarmConfig;
  updateConfig: (patch: Partial<RaidAlarmConfig>) => void;
  sensors: RaidAlarmSensor[];
  addSensor: (name: string, entityId: number) => AddSensorResult;
  updateSensor: (id: string, patch: Partial<Omit<RaidAlarmSensor, "id">>) => void;
  removeSensor: (id: string) => void;
  clearSensors: () => void;
  events: RaidAlarmEvent[];
  clearEvents: () => void;
  connection: RaidConnection;
  reconnect: () => void;
  serverInfo: RustPlusServerInfo | null;
  sensorStates: Record<number, SensorRuntimeState>;
  activeAlarm: RaidAlarmEvent | null;
  soundPlaying: boolean;
  testAlarm: () => void;
  dismissAlarm: () => void;
  stopSound: () => void;
  unlockAudio: () => void;
  requestNativePermission: () => Promise<boolean>;
};

const DEFAULT_CONFIG: RaidAlarmConfig = {
  server: "",
  port: "28082",
  playerId: "",
  playerToken: "",
  useProxy: true,
  armed: false,
  soundEnabled: true,
  nativeNotifications: true,
  volume: 80,
};

function loadConfig(): RaidAlarmConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<RaidAlarmConfig>;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_CONFIG };

    const volume =
      typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
        ? Math.min(100, Math.max(0, Math.round(parsed.volume)))
        : DEFAULT_CONFIG.volume;

    return {
      server: typeof parsed.server === "string" ? parsed.server : "",
      port: typeof parsed.port === "string" ? parsed.port : DEFAULT_CONFIG.port,
      playerId: typeof parsed.playerId === "string" ? parsed.playerId : "",
      playerToken:
        typeof parsed.playerToken === "string" ? parsed.playerToken : "",
      useProxy:
        typeof parsed.useProxy === "boolean"
          ? parsed.useProxy
          : DEFAULT_CONFIG.useProxy,
      armed: parsed.armed === true,
      soundEnabled:
        typeof parsed.soundEnabled === "boolean"
          ? parsed.soundEnabled
          : DEFAULT_CONFIG.soundEnabled,
      nativeNotifications:
        typeof parsed.nativeNotifications === "boolean"
          ? parsed.nativeNotifications
          : DEFAULT_CONFIG.nativeNotifications,
      volume,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function loadSensors(): RaidAlarmSensor[] {
  try {
    const raw = localStorage.getItem(STORAGE_SENSORS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const result: RaidAlarmSensor[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const value = item as Partial<RaidAlarmSensor>;
      if (
        typeof value.id !== "string" ||
        typeof value.name !== "string" ||
        typeof value.entityId !== "number" ||
        !Number.isInteger(value.entityId) ||
        value.entityId <= 0 ||
        value.entityId > 0xffffffff
      ) {
        continue;
      }
      result.push({
        id: value.id,
        name: value.name,
        entityId: value.entityId,
        enabled: value.enabled !== false,
        addedAt: typeof value.addedAt === "number" ? value.addedAt : Date.now(),
        lastTriggeredAt:
          typeof value.lastTriggeredAt === "number"
            ? value.lastTriggeredAt
            : undefined,
      });
    }
    return result;
  } catch {
    return [];
  }
}

function loadEvents(): RaidAlarmEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_EVENTS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const result: RaidAlarmEvent[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const value = item as Partial<RaidAlarmEvent>;
      if (
        typeof value.id !== "string" ||
        typeof value.sensorName !== "string" ||
        typeof value.at !== "number" ||
        (value.kind !== "trigger" && value.kind !== "test")
      ) {
        continue;
      }
      result.push({
        id: value.id,
        kind: value.kind,
        sensorName: value.sensorName,
        entityId:
          typeof value.entityId === "number" ? value.entityId : undefined,
        at: value.at,
      });
    }
    return result.slice(0, MAX_EVENTS);
  } catch {
    return [];
  }
}

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    // Резервный вариант ниже.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

async function ensureNativePermission(): Promise<boolean> {
  try {
    if (isTauriRuntime()) {
      const notification = await import("@tauri-apps/plugin-notification");
      if (await notification.isPermissionGranted()) return true;
      return (await notification.requestPermission()) === "granted";
    }
    if (typeof Notification !== "undefined") {
      if (Notification.permission === "granted") return true;
      if (Notification.permission === "denied") return false;
      return (await Notification.requestPermission()) === "granted";
    }
  } catch (error) {
    console.warn("Не удалось запросить разрешение на уведомления:", error);
  }
  return false;
}

async function deliverNativeNotification(title: string, body: string) {
  try {
    const granted = await ensureNativePermission();
    if (!granted) return;

    if (isTauriRuntime()) {
      const notification = await import("@tauri-apps/plugin-notification");
      notification.sendNotification({ title, body });
    } else if (typeof Notification !== "undefined") {
      new Notification(title, { body });
    }
  } catch (error) {
    console.warn("Не удалось показать системное уведомление:", error);
  }
}

async function requestWindowAttention() {
  if (!isTauriRuntime()) return;
  try {
    const { getCurrentWindow, UserAttentionType } = await import(
      "@tauri-apps/api/window"
    );
    await getCurrentWindow().requestUserAttention(UserAttentionType.Critical);
  } catch (error) {
    console.warn("Не удалось привлечь внимание к окну:", error);
  }
}

const RaidAlarmContext = createContext<RaidAlarmContextValue | null>(null);

export function useRaidAlarm(): RaidAlarmContextValue {
  const value = useContext(RaidAlarmContext);
  if (!value) {
    throw new Error("useRaidAlarm должен использоваться внутри RaidAlarmProvider");
  }
  return value;
}

/** Маленький индикатор на кнопке раздела: горит, пока открыто окно тревоги. */
export function RaidAlarmNavDot() {
  const { activeAlarm } = useRaidAlarm();
  if (!activeAlarm) return null;
  return <span className="ra-nav-dot" aria-hidden="true" />;
}

type RaidAlarmProviderProps = {
  language: "ru" | "en";
  onOpenShield: () => void;
  children: ReactNode;
};

export function RaidAlarmProvider({
  language,
  onOpenShield,
  children,
}: RaidAlarmProviderProps) {
  const ru = language === "ru";

  const [config, setConfig] = useState<RaidAlarmConfig>(loadConfig);
  const [sensors, setSensors] = useState<RaidAlarmSensor[]>(loadSensors);
  const [events, setEvents] = useState<RaidAlarmEvent[]>(loadEvents);
  const [connection, setConnection] = useState<RaidConnection>({
    status: "disconnected",
  });
  const [retryNonce, setRetryNonce] = useState(0);
  const [serverInfo, setServerInfo] = useState<RustPlusServerInfo | null>(null);
  const [sensorStates, setSensorStates] = useState<
    Record<number, SensorRuntimeState>
  >({});
  const [activeAlarm, setActiveAlarm] = useState<RaidAlarmEvent | null>(null);
  const [soundPlaying, setSoundPlaying] = useState(false);

  const configRef = useRef(config);
  configRef.current = config;
  const sensorsRef = useRef(sensors);
  sensorsRef.current = sensors;
  const languageRef = useRef(language);
  languageRef.current = language;
  const onOpenShieldRef = useRef(onOpenShield);
  onOpenShieldRef.current = onOpenShield;
  const clientRef = useRef<RustPlusClient | null>(null);
  const lastAlertAtRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    localStorage.setItem(STORAGE_CONFIG, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SENSORS, JSON.stringify(sensors));
  }, [sensors]);

  useEffect(() => {
    localStorage.setItem(STORAGE_EVENTS, JSON.stringify(events.slice(0, MAX_EVENTS)));
  }, [events]);

  useEffect(() => {
    const unlock = () => alarmSound.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    return () => {
      clientRef.current?.stop();
      clientRef.current = null;
      alarmSound.stop();
      document.title = "RUST TRACK";
    };
  }, []);

  const updateConfig = useCallback((patch: Partial<RaidAlarmConfig>) => {
    if (patch.armed === false || patch.soundEnabled === false) {
      alarmSound.stop();
      setSoundPlaying(false);
    }
    setConfig((prev) => {
      const next: RaidAlarmConfig = { ...prev, ...patch };
      if (patch.volume !== undefined) {
        next.volume = Math.min(100, Math.max(0, Math.round(patch.volume)));
      }
      return next;
    });
  }, []);

  const addSensor = useCallback(
    (name: string, entityId: number): AddSensorResult => {
      if (sensorsRef.current.some((sensor) => sensor.entityId === entityId)) {
        return { ok: false, reason: "duplicate" };
      }
      const sensor: RaidAlarmSensor = {
        id: makeId(),
        name,
        entityId,
        enabled: true,
        addedAt: Date.now(),
      };
      sensorsRef.current = [...sensorsRef.current, sensor];
      setSensors((prev) => [...prev, sensor]);
      return { ok: true, sensor };
    },
    []
  );

  const updateSensor = useCallback(
    (id: string, patch: Partial<Omit<RaidAlarmSensor, "id">>) => {
      setSensors((prev) =>
        prev.map((sensor) =>
          sensor.id === id ? { ...sensor, ...patch } : sensor
        )
      );
    },
    []
  );

  const removeSensor = useCallback((id: string) => {
    const removed = sensorsRef.current.find((sensor) => sensor.id === id);
    setSensors((prev) => prev.filter((sensor) => sensor.id !== id));
    if (removed) {
      setSensorStates((prev) => {
        const next = { ...prev };
        delete next[removed.entityId];
        return next;
      });
    }
  }, []);

  const clearSensors = useCallback(() => {
    setSensors([]);
    setSensorStates({});
  }, []);

  const clearEvents = useCallback(() => setEvents([]), []);

  const reconnect = useCallback(() => setRetryNonce((value) => value + 1), []);

  const stopSound = useCallback(() => {
    alarmSound.stop();
    setSoundPlaying(false);
    if (isTauriRuntime()) {
      void import("@tauri-apps/api/window")
        .then(({ getCurrentWindow }) =>
          getCurrentWindow().requestUserAttention(null)
        )
        .catch(() => undefined);
    }
  }, []);

  const sendNativeAlarm = useCallback(async (event: RaidAlarmEvent) => {
    if (!configRef.current.nativeNotifications) return;

    const isRu = languageRef.current === "ru";
    const isTest = event.kind === "test";
    const title = isTest
      ? isRu
        ? "RUST TRACK — тест тревоги"
        : "RUST TRACK — alarm test"
      : isRu
        ? `🚨 ТРЕВОГА: датчик «${event.sensorName}»`
        : `🚨 ALARM: sensor “${event.sensorName}”`;
    const body = isTest
      ? isRu
        ? "Так выглядит уведомление о рейде. Проверь звук и баннер."
        : "This is how a raid alert looks. Check the sound and banner."
      : isRu
        ? "Сработал Smart Alarm. Возможен рейд — проверь базу!"
        : "Smart Alarm triggered. Your base may be under attack!";

    await deliverNativeNotification(title, body);
  }, []);

  const showAlarm = useCallback(
    (event: RaidAlarmEvent, soundDurationMs: number) => {
      setActiveAlarm(event);
      setEvents((prev) => [event, ...prev].slice(0, MAX_EVENTS));

      if (configRef.current.soundEnabled) {
        setSoundPlaying(true);
        alarmSound.start(configRef.current.volume, soundDurationMs, () =>
          setSoundPlaying(false)
        );
      } else {
        alarmSound.stop();
        setSoundPlaying(false);
      }

      void sendNativeAlarm(event);
      if (event.kind === "trigger") void requestWindowAttention();
    },
    [sendNativeAlarm]
  );

  const handleSensorValue = useCallback(
    (entityId: number, value: boolean) => {
      setSensorStates((prev) => ({
        ...prev,
        [entityId]: value ? "triggered" : "idle",
      }));

      if (!value) return;

      const sensor = sensorsRef.current.find(
        (item) => item.entityId === entityId && item.enabled
      );
      if (!sensor) return;

      const now = Date.now();
      const last = lastAlertAtRef.current.get(entityId) ?? 0;
      if (now - last < ALERT_DEDUPE_MS) return;
      lastAlertAtRef.current.set(entityId, now);

      setSensors((prev) =>
        prev.map((item) =>
          item.id === sensor.id ? { ...item, lastTriggeredAt: now } : item
        )
      );

      showAlarm(
        {
          id: makeId(),
          kind: "trigger",
          sensorName: sensor.name,
          entityId,
          at: now,
        },
        RAID_SOUND_MS
      );
    },
    [showAlarm]
  );

  const activeSensorKey = sensors
    .filter((sensor) => sensor.enabled)
    .map((sensor) => sensor.entityId)
    .sort((a, b) => a - b)
    .join(",");

  useEffect(() => {
    if (!config.armed) {
      clientRef.current = null;
      setConnection({ status: "disconnected" });
      setServerInfo(null);
      setSensorStates({});
      return;
    }

    if (validateCredentials(config)) {
      setConnection({ status: "error", issue: "credentials" });
      setServerInfo(null);
      setSensorStates({});
      return;
    }

    const enabledIds = Array.from(
      new Set(
        sensorsRef.current
          .filter((sensor) => sensor.enabled)
          .map((sensor) => sensor.entityId)
      )
    );
    if (enabledIds.length === 0) {
      setConnection({ status: "error", issue: "sensors" });
      setServerInfo(null);
      setSensorStates({});
      return;
    }

    const credentials = toCredentials(config, config.useProxy);
    let authFailed = false;

    setConnection({ status: "connecting" });
    setServerInfo(null);
    setSensorStates({});

    const mapStatus = (status: RustPlusStatus) => {
      if (authFailed) return;
      if (status.state === "connected") {
        setConnection({ status: "connected" });
      } else if (status.state === "connecting") {
        setConnection({ status: "connecting" });
      } else if (status.state === "reconnecting") {
        setConnection({
          status: "reconnecting",
          attempt: status.attempt,
          retryInMs: status.retryInMs,
        });
      }
    };

    const bootstrap = async (client: RustPlusClient) => {
      try {
        const info = await client.request({ kind: "getInfo" });
        if (clientRef.current !== client) return;
        if (info.info) setServerInfo(info.info);
      } catch (error) {
        if (clientRef.current !== client) return;
        if (error instanceof RustPlusAppError) {
          authFailed = true;
          client.stop();
          setConnection({ status: "error", issue: "auth" });
          return;
        }
        // Сетевая ошибка: клиент сам переподключится и повторит bootstrap.
        return;
      }

      for (const entityId of enabledIds) {
        if (clientRef.current !== client) return;
        try {
          const response = await client.request({
            kind: "getEntityInfo",
            entityId,
          });
          if (clientRef.current !== client) return;
          if (response.entityInfo) {
            const value = response.entityInfo.value;
            setSensorStates((prev) => ({
              ...prev,
              [entityId]: value ? "triggered" : "idle",
            }));
            if (value) handleSensorValue(entityId, true);
          }
        } catch (error) {
          if (clientRef.current !== client) return;
          if (error instanceof RustPlusAppError) {
            setSensorStates((prev) => ({ ...prev, [entityId]: "error" }));
          }
          console.warn(
            `Не удалось получить состояние датчика ${entityId}:`,
            error
          );
        }
      }
    };

    const client = new RustPlusClient(credentials, {
      onStatus: mapStatus,
      onOpen: () => {
        void bootstrap(client);
      },
      onEntityChanged: (change: RustPlusEntityChanged) => {
        if (clientRef.current !== client) return;
        handleSensorValue(change.entityId, change.value);
      },
      onProtocolError: (error) => {
        console.warn("Ошибка протокола Rust+:", error);
      },
    });

    clientRef.current = client;
    client.start();

    return () => {
      if (clientRef.current === client) clientRef.current = null;
      client.stop();
    };
    // Подключение перезапускается только при изменении данных Rust+ или списка датчиков.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config.armed,
    config.server,
    config.port,
    config.playerId,
    config.playerToken,
    config.useProxy,
    activeSensorKey,
    retryNonce,
    handleSensorValue,
  ]);

  const testAlarm = useCallback(() => {
    alarmSound.unlock();
    const sample = sensorsRef.current[0];
    const isRu = languageRef.current === "ru";
    showAlarm(
      {
        id: makeId(),
        kind: "test",
        sensorName:
          sample?.name ?? (isRu ? "Тестовый датчик" : "Test sensor"),
        entityId: sample?.entityId,
        at: Date.now(),
      },
      TEST_SOUND_MS
    );
  }, [showAlarm]);

  const dismissAlarm = useCallback(() => {
    alarmSound.stop();
    setSoundPlaying(false);
    setActiveAlarm(null);
    if (isTauriRuntime()) {
      void import("@tauri-apps/api/window")
        .then(({ getCurrentWindow }) =>
          getCurrentWindow().requestUserAttention(null)
        )
        .catch(() => undefined);
    }
  }, []);

  const openShieldFromAlarm = useCallback(() => {
    dismissAlarm();
    onOpenShieldRef.current();
  }, [dismissAlarm]);

  const requestNativePermission = useCallback(
    () => ensureNativePermission(),
    []
  );

  const unlockAudio = useCallback(() => {
    alarmSound.unlock();
  }, []);

  useEffect(() => {
    if (!activeAlarm) {
      document.title = "RUST TRACK";
      return;
    }
    if (activeAlarm.kind === "test") {
      document.title = ru
        ? "🔔 Тест тревоги — RUST TRACK"
        : "🔔 Alarm test — RUST TRACK";
    } else {
      document.title = ru ? "🚨 ТРЕВОГА — RUST TRACK" : "🚨 ALARM — RUST TRACK";
    }
  }, [activeAlarm, ru]);

  const toast = activeAlarm
    ? createPortal(
        <div className="ra-toast-layer" aria-live="assertive" aria-atomic="true">
          <section
            className={`ra-toast ${
              activeAlarm.kind === "test" ? "ra-toast-test" : "ra-toast-raid"
            }`}
            role="alertdialog"
            aria-label={
              ru ? "Уведомление о тревоге на базе" : "Base raid alert notification"
            }
          >
            <header className="ra-toast-head">
              <div className="ra-toast-avatar" aria-hidden="true">
                <Icon
                  name={activeAlarm.kind === "test" ? "bell" : "siren"}
                  size={19}
                />
              </div>
              <div className="ra-toast-app">
                <strong>RUST TRACK</strong>
                <span>{ru ? "щит базы" : "base shield"}</span>
              </div>
              <span className="ra-toast-time">{ru ? "сейчас" : "now"}</span>
              <button
                type="button"
                className="ra-toast-close"
                onClick={dismissAlarm}
                aria-label={ru ? "Закрыть уведомление" : "Dismiss notification"}
              >
                <Icon name="close" size={15} />
              </button>
            </header>

            <div className="ra-toast-content">
              <h3>
                {activeAlarm.kind === "test"
                  ? ru
                    ? "Тест тревоги"
                    : "Alarm test"
                  : ru
                    ? `Тревога: ${activeAlarm.sensorName}`
                    : `Alarm: ${activeAlarm.sensorName}`}
              </h3>
              <p>
                {activeAlarm.kind === "test"
                  ? ru
                    ? activeAlarm.entityId !== undefined
                      ? `Так придёт уведомление, если датчик «${activeAlarm.sensorName}» сработает на рейд.`
                      : "Так придёт уведомление, когда датчик рейда сработает на базе."
                    : "This is how the alert will look when your raid sensor triggers."
                  : ru
                    ? "Сработал датчик рейда. Возможна атака на базу — заходи в Rust и проверяй!"
                    : "Raid sensor triggered. Your base may be under attack — check Rust now!"}
              </p>
            </div>

            <footer className="ra-toast-footer">
              <span className="ra-toast-meta">
                {activeAlarm.entityId !== undefined
                  ? `Smart Alarm · ID ${activeAlarm.entityId}`
                  : "Rust+"}
              </span>
              <div className="ra-toast-actions">
                {soundPlaying && (
                  <button
                    type="button"
                    className="ra-toast-btn ra-toast-btn-quiet"
                    onClick={stopSound}
                  >
                    {ru ? "Стоп звук" : "Mute"}
                  </button>
                )}
                <button
                  type="button"
                  className="ra-toast-btn ra-toast-btn-primary"
                  onClick={openShieldFromAlarm}
                >
                  {ru ? "Открыть щит" : "Open shield"}
                </button>
              </div>
            </footer>
          </section>
        </div>,
        document.body
      )
    : null;

  return (
    <RaidAlarmContext.Provider
      value={{
        config,
        updateConfig,
        sensors,
        addSensor,
        updateSensor,
        removeSensor,
        clearSensors,
        events,
        clearEvents,
        connection,
        reconnect,
        serverInfo,
        sensorStates,
        activeAlarm,
        soundPlaying,
        testAlarm,
        dismissAlarm,
        stopSound,
        unlockAudio,
        requestNativePermission,
      }}
    >
      {children}
      {toast}
    </RaidAlarmContext.Provider>
  );
}
