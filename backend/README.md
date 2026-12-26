# PairPortal Backend (Signaling & Relay Server)

Self-contained Node.js + TypeScript + WebSocket signaling server for PairPortal. Zero database and zero file storage—all presence, rooms, and pairing codes stay strictly in memory.

## Local Development

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The server starts on `http://localhost:3001` with WebSocket endpoint `ws://localhost:3001/ws`.

## Scripts

- `npm run dev` — Start development server with `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled production server
- `npm test` — Run Vitest unit and WebSocket integration tests

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | HTTP & WebSocket server port |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins (or `*`) |
| `TRUST_PROXY` | `true` | Respect `X-Forwarded-For` header behind reverse proxies |
| `WS_FALLBACK_ENABLED` | `true` | Enable WebSocket binary/JSON relay fallback when WebRTC ICE fails |
| `TURN_URL` | _(empty)_ | Optional TURN server URL (e.g. `turn:turn.example.com:3478`) |
| `TURN_USERNAME` | _(empty)_ | Optional TURN username |
| `TURN_CREDENTIAL` | _(empty)_ | Optional TURN credential |

## Deployment (Render / Railway / VPS)

1. Point your deployment service root directory to `backend/`.
2. Set build command to `npm install && npm run build` and start command to `npm start`.
3. Set `CORS_ORIGINS` to your deployed frontend URL (e.g. `https://your-app.vercel.app`).
4. Or build and run via Docker:
   ```bash
   docker build -t pairportal-backend .
   docker run -p 3001:3001 --env-file .env pairportal-backend
   ```
