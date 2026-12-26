# RUST TRACK

Rust Desktop Application (Tauri 2 + React + TypeScript + Vite).

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Секреты и настройка

В проекте используются три секрета. **Их нельзя коммитить в репозиторий** — он публичный.

### 1. Локальная разработка

1. Скопируйте `.env.example` в `.env` в корне проекта.
2. Впишите значения:

```env
STEAM_API_KEY=ваш_ключ_steam_web_api
VITE_SUPABASE_URL=https://ваш-проект.supabase.co
VITE_SUPABASE_ANON_KEY=ваш_anon_ключ_supabase
```

Файл `.env` уже в `.gitignore` и на GitHub не попадёт.

### 2. Сборка на GitHub Actions

Добавьте секреты в репозитории: **Settings → Secrets and variables → Actions → New repository secret**.

| Name | Где взять |
| --- | --- |
| `STEAM_API_KEY` | https://steamcommunity.com/dev/apikey |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |

Workflow `.github/workflows/release.yml` передаёт их в сборку.

> `VITE_*` переменные попадают в клиентский бандл и видны пользователям — для Supabase нужно использовать именно `anon` ключ, не `service_role`.
>
> `STEAM_API_KEY` при сборке через Actions вшивается в исполняемый файл (функция `get_steam_player` в `src-tauri/src/lib.rs` использует его как запасной вариант, если переменной нет в окружении). Технически ключ можно извлечь из собранного приложения, поэтому считайте его полупубличным: при утечке перевыпустите ключ в Steam.

### Запуск

```bash
npm install
npm run tauri dev
```
