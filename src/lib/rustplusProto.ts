/**
 * Минимальный protobuf-кодек для Rust+ (AppRequest / AppMessage).
 *
 * Полная схема rustplus.proto содержит десятки сообщений, но приложению для
 * щита базы нужны только: подключение, информация о сервере, состав команды,
 * состояние Smart Alarm и broadcast об изменении сущности.
 *
 * Формат провода: https://protobuf.dev/programming-guides/encoding/
 */

export type RustPlusRequest =
  | { kind: "getInfo" }
  | { kind: "getEntityInfo"; entityId: number }
  | { kind: "getTeamInfo" };

export type RustPlusServerInfo = {
  name: string;
  players: number;
  maxPlayers: number;
};

export type RustPlusTeamMember = {
  steamId: string;
  name: string;
  isOnline: boolean;
};

export type RustPlusEntityInfo = {
  /** 1 — Switch, 2 — Alarm, 3 — Storage Monitor. */
  type: number;
  value: boolean;
};

export type RustPlusEntityChanged = {
  entityId: number;
  value: boolean;
};

export type RustPlusTeamMessage = {
  steamId: string;
  name: string;
  message: string;
  time: number;
};

export type RustPlusResponse = {
  seq: number;
  success: boolean;
  error?: string;
  info?: RustPlusServerInfo;
  entityInfo?: RustPlusEntityInfo;
  teamInfo?: RustPlusTeamMember[];
};

export type RustPlusBroadcast = {
  entityChanged?: RustPlusEntityChanged;
  teamMessage?: RustPlusTeamMessage;
  teamMembers?: RustPlusTeamMember[];
};

export type RustPlusDecodedMessage = {
  response?: RustPlusResponse;
  broadcast?: RustPlusBroadcast;
};

type WireValue = bigint | Uint8Array;
type ProtoFields = Map<number, WireValue[]>;

const textDecoder = new TextDecoder();

function encodeVarint(input: bigint | number): number[] {
  let value = typeof input === "bigint" ? input : BigInt(Math.trunc(input));
  // Отрицательные int32 в protobuf кодируются как 64-битное дополнение до двух.
  if (value < 0n) value = BigInt.asUintN(64, value);

  const bytes: number[] = [];
  do {
    let byte = Number(value & 0x7fn);
    value >>= 7n;
    if (value > 0n) byte |= 0x80;
    bytes.push(byte);
  } while (value > 0n);
  return bytes;
}

function tag(fieldNumber: number, wireType: number): number[] {
  return encodeVarint((fieldNumber << 3) | wireType);
}

function fieldVarint(fieldNumber: number, value: bigint | number): number[] {
  return [...tag(fieldNumber, 0), ...encodeVarint(value)];
}

function fieldBytes(fieldNumber: number, bytes: number[] | Uint8Array): number[] {
  return [
    ...tag(fieldNumber, 2),
    ...encodeVarint(bytes.length),
    ...Array.from(bytes),
  ];
}

function readVarint(buffer: Uint8Array, start: number): [bigint, number] {
  let result = 0n;
  let shift = 0n;
  let position = start;

  while (position < buffer.length) {
    const byte = buffer[position++];
    result |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [result, position];
    shift += 7n;
    if (shift > 70n) throw new Error("Некорректный varint в ответе Rust+");
  }

  throw new Error("Обрезанный varint в ответе Rust+");
}

function decodeFields(buffer: Uint8Array): ProtoFields {
  const fields: ProtoFields = new Map();
  let position = 0;

  const push = (fieldNumber: number, value: WireValue) => {
    const list = fields.get(fieldNumber);
    if (list) list.push(value);
    else fields.set(fieldNumber, [value]);
  };

  while (position < buffer.length) {
    const [rawTag, afterTag] = readVarint(buffer, position);
    position = afterTag;

    const fieldNumber = Number(rawTag >> 3n);
    const wireType = Number(rawTag & 7n);
    if (fieldNumber <= 0) throw new Error("Некорректный номер поля Rust+");

    if (wireType === 0) {
      const [value, next] = readVarint(buffer, position);
      position = next;
      push(fieldNumber, value);
    } else if (wireType === 1) {
      if (position + 8 > buffer.length) throw new Error("Обрезанное 64-битное поле");
      push(fieldNumber, buffer.subarray(position, position + 8));
      position += 8;
    } else if (wireType === 2) {
      const [rawLength, next] = readVarint(buffer, position);
      position = next;
      const length = Number(rawLength);
      if (
        !Number.isFinite(length) ||
        length < 0 ||
        position + length > buffer.length
      ) {
        throw new Error("Обрезанное поле ответа Rust+");
      }
      push(fieldNumber, buffer.subarray(position, position + length));
      position += length;
    } else if (wireType === 5) {
      if (position + 4 > buffer.length) throw new Error("Обрезанное 32-битное поле");
      push(fieldNumber, buffer.subarray(position, position + 4));
      position += 4;
    } else {
      throw new Error(`Неподдерживаемый wire type ${wireType} в ответе Rust+`);
    }
  }

  return fields;
}

function getVarint(fields: ProtoFields, fieldNumber: number): bigint | undefined {
  const value = fields.get(fieldNumber)?.[0];
  return typeof value === "bigint" ? value : undefined;
}

function getBytes(fields: ProtoFields, fieldNumber: number): Uint8Array | undefined {
  const value = fields.get(fieldNumber)?.[0];
  return value instanceof Uint8Array ? value : undefined;
}

function getAllBytes(fields: ProtoFields, fieldNumber: number): Uint8Array[] {
  const values = fields.get(fieldNumber) ?? [];
  return values.filter((value): value is Uint8Array => value instanceof Uint8Array);
}

function getString(fields: ProtoFields, fieldNumber: number): string | undefined {
  const bytes = getBytes(fields, fieldNumber);
  return bytes ? textDecoder.decode(bytes) : undefined;
}

function getUint(fields: ProtoFields, fieldNumber: number): number | undefined {
  const value = getVarint(fields, fieldNumber);
  return value === undefined ? undefined : Number(value & 0xffffffffn);
}

function decodeBoolean(fields: ProtoFields, fieldNumber: number): boolean {
  const value = getVarint(fields, fieldNumber);
  return value !== undefined && value !== 0n;
}

function decodeServerInfo(fields: ProtoFields): RustPlusServerInfo {
  return {
    name: getString(fields, 1) ?? "",
    players: getUint(fields, 7) ?? 0,
    maxPlayers: getUint(fields, 8) ?? 0,
  };
}

function decodeTeamInfo(fields: ProtoFields): RustPlusTeamMember[] {
  return getAllBytes(fields, 2).map((memberBytes) => {
    const member = decodeFields(memberBytes);
    return {
      steamId: (getVarint(member, 1) ?? 0n).toString(),
      name: getString(member, 2) ?? "",
      isOnline: decodeBoolean(member, 5),
    };
  });
}

function decodeEntityPayload(fields: ProtoFields): boolean {
  return decodeBoolean(fields, 1);
}

function decodeEntityInfo(fields: ProtoFields): RustPlusEntityInfo {
  const payloadBytes = getBytes(fields, 3);
  const payload = payloadBytes ? decodeFields(payloadBytes) : new Map();
  return {
    type: getUint(fields, 1) ?? 0,
    value: decodeEntityPayload(payload),
  };
}

function decodeTeamMessage(fields: ProtoFields): RustPlusTeamMessage {
  return {
    steamId: (getVarint(fields, 1) ?? 0n).toString(),
    name: getString(fields, 2) ?? "",
    message: getString(fields, 3) ?? "",
    time: getUint(fields, 5) ?? 0,
  };
}

function decodeResponse(bytes: Uint8Array): RustPlusResponse {
  const fields = decodeFields(bytes);
  const errorBytes = getBytes(fields, 5);
  const infoBytes = getBytes(fields, 6);
  const teamBytes = getBytes(fields, 9);
  const entityBytes = getBytes(fields, 11);

  let error: string | undefined;
  if (errorBytes) {
    error = getString(decodeFields(errorBytes), 1) ?? "Ошибка Rust+";
  }

  return {
    seq: getUint(fields, 1) ?? 0,
    success: fields.has(4),
    error,
    info: infoBytes ? decodeServerInfo(decodeFields(infoBytes)) : undefined,
    teamInfo: teamBytes ? decodeTeamInfo(decodeFields(teamBytes)) : undefined,
    entityInfo: entityBytes
      ? decodeEntityInfo(decodeFields(entityBytes))
      : undefined,
  };
}

function decodeBroadcast(bytes: Uint8Array): RustPlusBroadcast {
  const fields = decodeFields(bytes);
  const broadcast: RustPlusBroadcast = {};

  const teamChangedBytes = getBytes(fields, 4);
  if (teamChangedBytes) {
    const changed = decodeFields(teamChangedBytes);
    const teamBytes = getBytes(changed, 2);
    if (teamBytes) broadcast.teamMembers = decodeTeamInfo(decodeFields(teamBytes));
  }

  const teamMessageBytes = getBytes(fields, 5);
  if (teamMessageBytes) {
    const wrapper = decodeFields(teamMessageBytes);
    const messageBytes = getBytes(wrapper, 1);
    if (messageBytes) {
      broadcast.teamMessage = decodeTeamMessage(decodeFields(messageBytes));
    }
  }

  const entityChangedBytes = getBytes(fields, 6);
  if (entityChangedBytes) {
    const changed = decodeFields(entityChangedBytes);
    const payloadBytes = getBytes(changed, 2);
    const entityId = getUint(changed, 1);
    if (entityId !== undefined) {
      broadcast.entityChanged = {
        entityId,
        value: payloadBytes
          ? decodeEntityPayload(decodeFields(payloadBytes))
          : false,
      };
    }
  }

  return broadcast;
}

/**
 * Собирает AppRequest для Rust+.
 * playerId — SteamID64 строкой (не помещается в безопасный number),
 * playerToken — int32 (может быть отрицательным).
 */
export function encodeRustPlusRequest(
  seq: number,
  playerId: string,
  playerToken: number,
  request: RustPlusRequest
): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [
    ...fieldVarint(1, seq),
    ...fieldVarint(2, BigInt(playerId)),
    ...fieldVarint(3, playerToken),
  ];

  if (request.kind === "getInfo") {
    bytes.push(...fieldBytes(8, []));
  } else if (request.kind === "getTeamInfo") {
    bytes.push(...fieldBytes(11, []));
  } else {
    bytes.push(
      ...fieldVarint(4, request.entityId),
      ...fieldBytes(14, [])
    );
  }

  return Uint8Array.from(bytes);
}

/** Декодирует AppMessage, полученный от Rust+ WebSocket. */
export function decodeRustPlusMessage(data: Uint8Array): RustPlusDecodedMessage {
  const fields = decodeFields(data);
  const message: RustPlusDecodedMessage = {};

  const responseBytes = getBytes(fields, 1);
  if (responseBytes) message.response = decodeResponse(responseBytes);

  const broadcastBytes = getBytes(fields, 2);
  if (broadcastBytes) message.broadcast = decodeBroadcast(broadcastBytes);

  return message;
}
