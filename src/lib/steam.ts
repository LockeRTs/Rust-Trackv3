import { supabase } from "./supabase";

export type SteamPlayer = {
  steamid: string;
  personaname: string;
  avatarfull: string;
  profileurl: string;
  personastate: number;
  gameextrainfo?: string;
  /** Unix-время (сек) последнего входа в Steam, если Steam его вернул. */
  lastlogon?: number;
  /** Unix-время (сек) последнего выхода из сети Steam, если Steam его вернул. */
  lastlogoff?: number;
};

const CHUNK_SIZE = 100;

async function requestSteamPlayers(
  steamIds: string[]
): Promise<SteamPlayer[]> {
  const { data, error } = await supabase.functions.invoke<{
    players?: SteamPlayer[];
    error?: string;
  }>("steam-player", {
    body: { steamIds },
  });

  if (error) {
    let message = "Не удалось получить данные Steam. Проверьте подключение.";

    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = (await context.clone().json()) as { error?: unknown };
        if (typeof payload?.error === "string" && payload.error.trim()) {
          message = payload.error;
        }
      } catch {
        // Ответ не JSON — оставляем общее сообщение.
      }

      if (context.status === 404) {
        message =
          "Сервер Steam недоступен: функция steam-player не развёрнута в Supabase.";
      }
    }

    throw new Error(message);
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.players ?? [];
}

/** Загружает игроков через серверную функцию Supabase (Steam API ключ скрыт на сервере). */
export async function fetchSteamPlayers(
  steamIds: string[]
): Promise<SteamPlayer[]> {
  const uniqueIds = Array.from(new Set(steamIds)).filter(Boolean);
  if (uniqueIds.length === 0) return [];

  const players: SteamPlayer[] = [];
  for (let index = 0; index < uniqueIds.length; index += CHUNK_SIZE) {
    const chunk = uniqueIds.slice(index, index + CHUNK_SIZE);
    const chunkPlayers = await requestSteamPlayers(chunk);
    players.push(...chunkPlayers);
  }
  return players;
}
