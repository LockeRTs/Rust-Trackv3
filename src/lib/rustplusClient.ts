import {
  decodeRustPlusMessage,
  encodeRustPlusRequest,
  type RustPlusEntityChanged,
  type RustPlusRequest,
  type RustPlusResponse,
  type RustPlusTeamMessage,
} from "./rustplusProto";

/** Сервер Rust+ вернул прикладную ошибку (неверный токен, неизвестный entity id и т.п.). */
export class RustPlusAppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RustPlusAppError";
  }
}

export type RustPlusConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export type RustPlusStatus = {
  state: RustPlusConnectionState;
  attempt?: number;
  retryInMs?: number;
};

export type RustPlusCredentialsInput = {
  server: string;
  port: string | number;
  playerId: string;
  playerToken: string | number;
};

export type RustPlusCredentials = {
  server: string;
  port: number;
  playerId: string;
  playerToken: number;
  useProxy: boolean;
};

export type CredentialField = "server" | "port" | "playerId" | "playerToken";

/** Убирает протокол, путь и :порт из адреса сервера. */
export function normalizeServerHost(raw: string): string {
  let host = raw.trim();
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  host = host.split("/")[0]?.split("?")[0]?.split("#")[0] ?? "";
  // Если пользователь вставил "host:port", порт берётся из отдельного поля.
  if (!host.startsWith("[")) host = host.replace(/:\d+$/, "");
  return host.trim().toLowerCase();
}

export function playerTokenToInt32(raw: string): number | null {
  const value = raw.trim();
  if (!/^-?\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return null;
  if (parsed < -2147483648 || parsed > 4294967295) return null;
  // На случай беззнаковой записи token из Rust+.
  return parsed > 2147483647 ? parsed - 4294967296 : parsed;
}

export function validateCredentials(
  input: RustPlusCredentialsInput
): CredentialField | null {
  const host = normalizeServerHost(input.server);
  if (
    !host ||
    host.length > 253 ||
    !/^[a-z0-9._:[\]-]+$/i.test(host)
  ) {
    return "server";
  }

  const portText = String(input.port).trim();
  if (!/^\d+$/.test(portText)) return "port";
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return "port";

  if (!/^\d{17}$/.test(input.playerId.trim())) return "playerId";
  if (playerTokenToInt32(String(input.playerToken)) === null) {
    return "playerToken";
  }

  return null;
}

export function toCredentials(
  input: RustPlusCredentialsInput,
  useProxy: boolean
): RustPlusCredentials {
  const token = playerTokenToInt32(String(input.playerToken));
  if (token === null) throw new Error("Некорректный playerToken");
  return {
    server: normalizeServerHost(input.server),
    port: Number(String(input.port).trim()),
    playerId: input.playerId.trim(),
    playerToken: token,
    useProxy,
  };
}

export type RustPlusClientHandlers = {
  onStatus?: (status: RustPlusStatus) => void;
  onOpen?: () => void;
  onEntityChanged?: (change: RustPlusEntityChanged) => void;
  onTeamMessage?: (message: RustPlusTeamMessage) => void;
  onProtocolError?: (error: unknown) => void;
};

type PendingRequest = {
  resolve: (response: RustPlusResponse) => void;
  reject: (error: Error) => void;
  timer: number;
};

const REQUEST_TIMEOUT_MS = 8000;
const MAX_RECONNECT_DELAY_MS = 30000;

/**
 * Клиент Rust+ WebSocket.
 *
 * Умеет:
 *  - подключаться напрямую или через официальный прокси Facepunch;
 *  - сопоставлять ответы с запросами по seq;
 *  - автоматически переподключаться с нарастающей задержкой;
 *  - передавать наверх broadcast об изменении Smart Alarm.
 */
export class RustPlusClient {
  private readonly credentials: RustPlusCredentials;
  private readonly handlers: RustPlusClientHandlers;

  private socket: WebSocket | null = null;
  private running = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private seq = 0;
  private readonly pending = new Map<number, PendingRequest>();

  constructor(
    credentials: RustPlusCredentials,
    handlers: RustPlusClientHandlers = {}
  ) {
    this.credentials = credentials;
    this.handlers = handlers;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  stop() {
    this.running = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      try {
        socket.close();
      } catch {
        // Сокет уже закрыт.
      }
    }

    this.rejectAllPending(new Error("Соединение с Rust+ остановлено"));
  }

  isOpen(): boolean {
    return !!this.socket && this.socket.readyState === WebSocket.OPEN;
  }

  private buildUrl(): string {
    const { server, port, useProxy } = this.credentials;
    if (useProxy) {
      return `wss://companion-rust.facepunch.com/game/${encodeURIComponent(server)}/${port}`;
    }
    const host = server.includes(":") && !server.startsWith("[")
      ? `[${server}]`
      : server;
    return `ws://${host}:${port}`;
  }

  private openSocket() {
    if (!this.running) return;

    this.handlers.onStatus?.({
      state: "connecting",
      attempt: this.reconnectAttempt,
      retryInMs: 0,
    });

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.buildUrl());
    } catch (error) {
      this.handlers.onProtocolError?.(error);
      this.scheduleReconnect();
      return;
    }

    this.socket = socket;
    socket.binaryType = "arraybuffer";

    socket.onopen = () => {
      if (!this.running || this.socket !== socket) {
        socket.close();
        return;
      }
      this.reconnectAttempt = 0;
      this.handlers.onStatus?.({ state: "connected", attempt: 0, retryInMs: 0 });
      this.handlers.onOpen?.();
    };

    socket.onmessage = (event: MessageEvent) => {
      void this.handleIncoming(event.data);
    };

    socket.onerror = () => {
      // Подробности браузерный WebSocket не отдаёт; onclose запустит переподключение.
    };

    socket.onclose = () => {
      if (this.socket === socket) this.socket = null;
      this.rejectAllPending(new Error("Соединение с Rust+ потеряно"));
      if (this.running) this.scheduleReconnect();
    };
  }

  private scheduleReconnect() {
    if (!this.running || this.reconnectTimer !== null) return;

    this.reconnectAttempt += 1;
    const delay = Math.min(
      MAX_RECONNECT_DELAY_MS,
      1500 * 2 ** Math.min(this.reconnectAttempt - 1, 5)
    );

    this.handlers.onStatus?.({
      state: "reconnecting",
      attempt: this.reconnectAttempt,
      retryInMs: delay,
    });

    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private async handleIncoming(raw: unknown) {
    try {
      let buffer: Uint8Array;
      if (raw instanceof ArrayBuffer) {
        buffer = new Uint8Array(raw);
      } else if (ArrayBuffer.isView(raw)) {
        buffer = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      } else if (typeof Blob !== "undefined" && raw instanceof Blob) {
        buffer = new Uint8Array(await raw.arrayBuffer());
      } else {
        return;
      }

      const message = decodeRustPlusMessage(buffer);

      if (message.response) {
        const pending = this.pending.get(message.response.seq);
        if (pending) {
          window.clearTimeout(pending.timer);
          this.pending.delete(message.response.seq);
          if (message.response.error) {
            pending.reject(new RustPlusAppError(message.response.error));
          } else {
            pending.resolve(message.response);
          }
        }
      }

      if (message.broadcast?.entityChanged) {
        this.handlers.onEntityChanged?.(message.broadcast.entityChanged);
      }
      if (message.broadcast?.teamMessage) {
        this.handlers.onTeamMessage?.(message.broadcast.teamMessage);
      }
    } catch (error) {
      this.handlers.onProtocolError?.(error);
    }
  }

  request(
    request: RustPlusRequest,
    timeoutMs = REQUEST_TIMEOUT_MS
  ): Promise<RustPlusResponse> {
    return new Promise((resolve, reject) => {
      const socket = this.socket;
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        reject(new Error("Нет соединения с Rust+"));
        return;
      }

      const seq = this.seq + 1 > 0xffffffff ? 1 : this.seq + 1;
      this.seq = seq;

      const timer = window.setTimeout(() => {
        this.pending.delete(seq);
        reject(new Error("Rust+ не ответил вовремя"));
      }, timeoutMs);

      this.pending.set(seq, { resolve, reject, timer });

      try {
        const payload = encodeRustPlusRequest(
          seq,
          this.credentials.playerId,
          this.credentials.playerToken,
          request
        );
        socket.send(payload);
      } catch (error) {
        window.clearTimeout(timer);
        this.pending.delete(seq);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private rejectAllPending(error: Error) {
    for (const pending of this.pending.values()) {
      window.clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }
}
