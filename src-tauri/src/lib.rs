use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct SteamPlayer {
    pub steamid: String,
    pub personaname: String,
    pub avatarfull: String,
    pub profileurl: String,
    pub personastate: u8,
    pub gameextrainfo: Option<String>,
}

#[derive(Deserialize)]
struct SteamResponse {
    response: SteamPlayers,
}

#[derive(Deserialize)]
struct SteamPlayers {
    players: Vec<SteamPlayer>,
}

#[tauri::command]
async fn get_steam_player(steam_id: String) -> Result<SteamPlayer, String> {
    // Загружаем локальный .env для разработки.
    let _ = dotenvy::dotenv();
let _ = dotenvy::from_path("src-tauri/.env");
let _ = dotenvy::from_path("../.env");

    // Проверяем формат SteamID64.
    if steam_id.len() != 17 || !steam_id.chars().all(|c| c.is_ascii_digit()) {
        return Err("Введите корректный SteamID64 (17 цифр)".into());
    }

    let api_key = std::env::var("STEAM_API_KEY")
        .map_err(|_| "Не найден STEAM_API_KEY в файле .env".to_string())?;

    let client = reqwest::Client::new();

    let result = client
        .get("https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/")
        .query(&[
            ("key", api_key.as_str()),
            ("steamids", steam_id.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("Ошибка соединения со Steam: {e}"))?
        .error_for_status()
        .map_err(|_| "Steam API вернул ошибку HTTP".to_string())?
        .json::<SteamResponse>()
        .await
        .map_err(|e| format!("Не удалось прочитать ответ Steam: {e}"))?;

    result.response.players
        .into_iter()
        .next()
        .ok_or_else(|| "Игрок не найден или профиль недоступен".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![get_steam_player])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}