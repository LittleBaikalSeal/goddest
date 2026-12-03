# Frontend «Богини»

React, TypeScript, Vite и Tailwind CSS. В одной сборке находятся публичный сайт (`/`) и Telegram Mini App (`/admin/`).

Из этого каталога:

```bash
npm ci
npm run dev -- --port 5173 --strictPort
```

Для API нужен запущенный backend на `127.0.0.1:3001`. Инструкция по запуску обеих частей, окружению, Telegram и production находится в [корневом README](../README.md).

```bash
npm run lint
npm run build
```

Сборка сохраняется в `dist/`; в production её раздаёт Express.
