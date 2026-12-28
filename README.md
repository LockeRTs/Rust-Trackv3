# RUST TRACK

Rust Desktop Application (Tauri 2 + React + TypeScript + Vite).

## Возможности

RUST TRACK — бесплатное приложение для игроков Rust. Все функции доступны авторизованным пользователям без подписок и ограничений.

- **Отслеживание игроков Steam** — онлайн-статус, игра, заметки, группы/кланы, история ников и сессии онлайна (хранятся локально на ПК).
- **Калькулятор рейда** — сколько взрывчатки нужно на стены, двери и постройки.
- **Справочник предметов** — 1300+ предметов Rust: крафт, обратный список «из чего крафтится», переработка, источники лута, характеристики оружия, брони, еды и медицины.
- **Калькулятор переработчика** — зелёный, жёлтый и красный переработчики, очередь предметов, итоговый выход ресурсов и время.
- **Коды камер CCTV** — все коды по монументам с поиском и копированием в один клик.
- **Калькулятор гниения** — расчёт времени потери прочности по грейдам и HP, прогноз по часам и таймер со звуковым сигналом.
- **Помощник скрещивания** — ввод генов семян, план посадки 3×3, разбор по слотам и поиск схем до идеального клона `GGGYYY`.

## Данные и источники

- Данные предметов, рецептов, переработки, свойств и иконки взяты из открытого датасета [bobosneefdev/rust-items-json](https://github.com/bobosneefdev/rust-items-json) (MIT), который извлекается из файлов игры.
- Коды камер CCTV и параметры переработчиков также подготовлены на основе этого датасета.
- Все данные и изображения игры Rust принадлежат Facepunch Studios. RUST TRACK — неофициальный фанатский проект и не связан с Facepunch Studios.
- Таймеры гниения — ориентировочные пресеты (солома 1 ч, дерево 3 ч, камень 5 ч, металл 8 ч, броня 12 ч при пустом шкафу); на модифицированных серверах их можно скорректировать вручную в калькуляторе.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Секреты и настройка

Приложение не содержит Steam API ключ и не хранит его в `.env`. Запросы к Steam идут через серверную функцию Supabase Edge Function `supabase/functions/steam-player`: ключ хранится только в секретах Supabase и никогда не попадает в клиент или собранный `.exe`.

### 1. Локальная разработка (frontend)

1. Скопируйте `.env.example` в `.env` в корне проекта.
2. Впишите значения из Supabase → Project Settings → API:

```env
VITE_SUPABASE_URL=https://ваш-проект.supabase.co
VITE_SUPABASE_ANON_KEY=ваш_anon_ключ_supabase
```

`VITE_*` переменные попадают в клиентский бандл и видны пользователям — используйте именно `anon` ключ, не `service_role`. Файл `.env` уже в `.gitignore` и на GitHub не попадёт.

### 2. Серверная функция Steam (один раз)

Функция находится в `supabase/functions/steam-player`. Ей нужен секрет `STEAM_API_KEY` в Supabase Edge Functions.

Через Supabase CLI (нужен [access token](https://supabase.com/dashboard/account/tokens) и project ref из URL проекта):

```bash
npx supabase login
npx supabase functions deploy steam-player --project-ref ваш-project-ref
npx supabase secrets set STEAM_API_KEY=ваш_ключ_steam_web_api --project-ref ваш-project-ref
```

Либо вручную в Supabase Dashboard:

1. **Edge Functions → Deploy new function** — задеплойте папку `supabase/functions/steam-player` (или вставьте её код в редакторе).
2. **Edge Functions → Manage secrets** — добавьте секрет `STEAM_API_KEY` со значением ключа Steam Web API.
3. Убедитесь, что у функции включена проверка JWT (в репозитории это задано в `supabase/config.toml`).

Также можно запустить workflow **Deploy Steam proxy** вручную из вкладки Actions: он задеплоит функцию и загрузит ключ в Supabase. Для этого добавьте секреты репозитория `SUPABASE_ACCESS_TOKEN` (https://supabase.com/dashboard/account/tokens), `SUPABASE_PROJECT_ID` (ref из URL проекта) и `STEAM_API_KEY` (новый ключ Steam Web API).

Ключ Steam Web API создаётся на https://steamcommunity.com/dev/apikey. В `.env` и клиентское приложение он не попадает; сборка релиза его не использует.

### 3. Сборка на GitHub Actions

Добавьте секреты в репозитории: **Settings → Secrets and variables → Actions → New repository secret**.

| Name | Где взять |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API |

Workflow `.github/workflows/release.yml` передаёт их в сборку. `STEAM_API_KEY` в сборку не передаётся.

### Запуск

```bash
npm install
npm run tauri dev
```
