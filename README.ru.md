# Шаблон игры на TGB

[English](README.md) · Русский

Заготовка многопользовательской браузерной игры на **[TGB (Team Game Box)](https://tgb.kovalev.app)**: комнаты по коду, анонимные игроки, общее состояние, сообщения в реальном времени и смена хоста — без своего игрового сервера. Внутри рабочий пример (**Fastest Finger**, «Кто быстрее»), Vite + TypeScript и всё, что нужно ИИ-агенту, чтобы помочь тебе сделать свою игру в рамках лимитов платформы.

## Что внутри

| | |
|---|---|
| `src/game.ts`, `src/main.ts` | Пример игры: правила (у хоста) и интерфейс. Замени на свою |
| `@team-game-box/sdk` | SDK TGB с типами, зависимость из npm. `pnpm update @team-game-box/sdk` обновляет его |
| `scripts/` | `pnpm register` (получить ключи), `pnpm origins` (разрешить свой сайт) |
| `AGENTS.md`, `CLAUDE.md` | Знания о платформе для ИИ-агентов (Codex, Claude Code, Cursor и др.) |
| `.claude/skills/tgb-game/` | Скилл Claude Code: как шаг за шагом делать игру |

## 1. Настройка

Нужен Node.js 20+.

```sh
pnpm install
pnpm register "Моя игра"   # регистрирует игру на TGB и сохраняет ключи
pnpm dev                      # http://localhost:5173
```

`pnpm register` записывает:
- `.env.local` → `VITE_TGB_KEY`, **публичный** ключ. Он уходит в браузер, так и задумано.
- `.tgb/secret.json` → **секретный** ключ. Держи его при себе: не импортируй в `src/` и не коммить (`.tgb/` в `.gitignore`).

Открой http://localhost:5173 в двух-трёх окнах (приватное окно — отдельный игрок), создай комнату в одном и войди по коду в остальных.

## 2. Делай свою игру с ИИ-агентом

Файлы для агентов уже на месте:
- **Claude Code**: открой проект и попроси, например, *«Сделай из этого игру в рисование и угадывание до 8 игроков»*. `CLAUDE.md`, скилл `tgb-game` и MCP-сервер `tgb` (`.mcp.json`) подключатся сами (разреши MCP-сервер, когда спросит).
- **Codex**: читает `AGENTS.md`, MCP-сервер в `.codex/config.toml`.
- **Другие агенты** (Cursor и т. д.): укажи им на `AGENTS.md` и добавь MCP-сервер `https://tgb.kovalev.app/mcp` ([как](https://tgb.kovalev.app/docs/sdk/agents)).

MCP-сервер живёт на TGB, локально ничего не запускается. Документация и проверка состояния работают без ключа. Для `tgb_game_info`, `tgb_inspect_room` и `tgb_set_allowed_origins` задай ключ до запуска агента: `export TGB_GAME_KEY=<VITE_TGB_KEY из .env.local>` (секретный ключ из `.tgb/secret.json` ещё разрешает `tgb_set_allowed_origins`). В Codex ещё раскомментируй строку `bearer_token_env_var` в `.codex/config.toml`.

Инструменты MCP: `tgb_docs` (SDK, API, приёмы), `tgb_game_info` (лимиты), `tgb_check_state` (влезет ли состояние), `tgb_inspect_room` (живая комната по коду), `tgb_set_allowed_origins`.

## 3. Публикация на Vercel

```sh
pnpm dlx vercel                      # первый раз: войти, согласиться с настройками (Vite определится сам)
```

В проекте Vercel → *Settings → Environment Variables* добавь `VITE_TGB_KEY` со значением из `.env.local` (и `VITE_TGB_URL`, если менял). Затем:

```sh
pnpm dlx vercel --prod
pnpm origins https://<твой-проект>.vercel.app   # разрешить сайту пользоваться публичным ключом
```

Любой статический хостинг — так же: `pnpm build`, выложить `dist/`, разрешить сайт через `pnpm origins`.

## Лимиты

Состояние комнаты до 2 МБ, до 32 игроков в комнате, 50 открытых комнат на игру, 300 сообщений WebSocket в секунду на подключение, 3000 HTTP-запросов в минуту на ключ. Точные значения для твоей игры: `tgb_game_info`. Как в них уложиться: `AGENTS.md`.

## Документация

- SDK: https://tgb.kovalev.app/ru/docs/sdk/
- API: https://tgb.kovalev.app/ru/docs/api/
