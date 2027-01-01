// Server-side proxy for Steam Web API.
// The Steam API key lives only in Supabase Edge Function secrets (STEAM_API_KEY)
// and is never sent to the client application.

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const STEAM_ID_RE = /^\d{17}$/;
const MAX_IDS = 100;
const CACHE_TTL_MS = 15_000;

type SteamPlayer = {
  steamid: string;
  personaname: string;
  avatarfull: string;
  profileurl: string;
  personastate: number;
  gameextrainfo?: string;
  lastlogon?: number;
  lastlogoff?: number;
};

type RawSteamPlayer = {
  steamid?: unknown;
  personaname?: unknown;
  avatarfull?: unknown;
  profileurl?: unknown;
  personastate?: unknown;
  gameextrainfo?: unknown;
  lastlogon?: unknown;
  lastlogoff?: unknown;
};

type SteamApiResponse = {
  response?: {
    players?: RawSteamPlayer[];
  };
};

const cache = new Map<string, { at: number; player: SteamPlayer }>();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function normalizePlayer(raw: RawSteamPlayer): SteamPlayer | null {
  if (typeof raw.steamid !== "string" || !STEAM_ID_RE.test(raw.steamid)) {
    return null;
  }

  const player: SteamPlayer = {
    steamid: raw.steamid,
    personaname:
      typeof raw.personaname === "string" && raw.personaname.length > 0
        ? raw.personaname
        : raw.steamid,
    avatarfull: typeof raw.avatarfull === "string" ? raw.avatarfull : "",
    profileurl:
      typeof raw.profileurl === "string" && raw.profileurl.length > 0
        ? raw.profileurl
        : `https://steamcommunity.com/profiles/${raw.steamid}`,
    personastate:
      typeof raw.personastate === "number" ? raw.personastate : 0,
  };

  if (
    typeof raw.gameextrainfo === "string" &&
    raw.gameextrainfo.length > 0
  ) {
    player.gameextrainfo = raw.gameextrainfo;
  }

  if (typeof raw.lastlogon === "number" && raw.lastlogon > 0) {
    player.lastlogon = raw.lastlogon;
  }

  if (typeof raw.lastlogoff === "number" && raw.lastlogoff > 0) {
    player.lastlogoff = raw.lastlogoff;
  }

  return player;
}

async function requireUser(req: Request): Promise<Response | null> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !supabaseAnonKey) {
    return json(
      {
        error:
          "Сервер RUST TRACK не настроен: отсутствуют переменные Supabase.",
      },
      500
    );
  }

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ")) {
    return json({ error: "Требуется авторизация RUST TRACK." }, 401);
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: authorization,
        apikey: supabaseAnonKey,
      },
    });

    if (!response.ok) {
      return json(
        { error: "Сессия истекла. Войдите в аккаунт RUST TRACK заново." },
        401
      );
    }
  } catch {
    return json({ error: "Не удалось проверить сессию пользователя." }, 502);
  }

  return null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ error: "Метод не поддерживается." }, 405);
  }

  const authError = await requireUser(req);
  if (authError) return authError;

  const steamKey = Deno.env.get("STEAM_API_KEY")?.trim();
  if (!steamKey) {
    return json(
      {
        error:
          "Steam API не настроен на сервере. Добавьте секрет STEAM_API_KEY в Supabase Edge Functions.",
      },
      500
    );
  }

  let body: { steamId?: unknown; steamIds?: unknown };
  try {
    body = (await req.json()) as { steamId?: unknown; steamIds?: unknown };
  } catch {
    return json({ error: "Некорректный запрос." }, 400);
  }

  const rawIds: unknown[] = Array.isArray(body.steamIds)
    ? body.steamIds
    : typeof body.steamId === "string"
      ? [body.steamId]
      : [];

  if (rawIds.length === 0) {
    return json({ error: "Не передан SteamID64." }, 400);
  }

  if (rawIds.length > MAX_IDS) {
    return json(
      {
        error: `Слишком много игроков в одном запросе (максимум ${MAX_IDS}).`,
      },
      400
    );
  }

  const ids = Array.from(
    new Set(
      rawIds.filter(
        (value): value is string =>
          typeof value === "string" && STEAM_ID_RE.test(value)
      )
    )
  );

  if (ids.length === 0) {
    return json({ error: "Введите корректный SteamID64 (17 цифр)." }, 400);
  }

  const now = Date.now();
  const missing = ids.filter((id) => {
    const entry = cache.get(id);
    return !entry || now - entry.at > CACHE_TTL_MS;
  });

  if (missing.length > 0) {
    const url = new URL(
      "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/"
    );
    url.searchParams.set("key", steamKey);
    url.searchParams.set("steamids", missing.join(","));

    let steamResponse: Response;
    try {
      steamResponse = await fetch(url.toString());
    } catch {
      return json({ error: "Не удалось соединиться со Steam API." }, 502);
    }

    if (!steamResponse.ok) {
      return json(
        {
          error: `Steam API вернул ошибку (HTTP ${steamResponse.status}).`,
        },
        502
      );
    }

    let payload: SteamApiResponse;
    try {
      payload = (await steamResponse.json()) as SteamApiResponse;
    } catch {
      return json({ error: "Не удалось прочитать ответ Steam API." }, 502);
    }

    const receivedAt = Date.now();
    const seen = new Set<string>();
    for (const raw of payload.response?.players ?? []) {
      const player = normalizePlayer(raw);
      if (player) {
        seen.add(player.steamid);
        cache.set(player.steamid, { at: receivedAt, player });
      }
    }

    // Запоминаем отсутствующих игроков, чтобы не дёргать Steam повторно.
    for (const id of missing) {
      if (!seen.has(id)) {
        cache.delete(id);
      }
    }
  }

  const players = ids
    .map((id) => {
      const entry = cache.get(id);
      return entry && Date.now() - entry.at <= CACHE_TTL_MS
        ? entry.player
        : null;
    })
    .filter((player): player is SteamPlayer => player !== null);

  return json({ players });
});
