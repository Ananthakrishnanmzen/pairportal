# PairPortal Frontend (React + Vite + WebRTC Client)

Self-contained React + TypeScript + Tailwind CSS client for peer-to-peer file and text sharing.

## Local Development

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The app runs on `http://localhost:5173` and connects to the signaling server configured in `.env`.

## Scripts

- `npm run dev` — Start Vite dev server on port 5173
- `npm run build` — Type-check and build production bundle to `dist/`
- `npm run preview` — Preview production build locally
- `npm run lint` — Run TypeScript type check (`tsc --noEmit`)
- `npm run generate:icons` — Regenerate PNG PWA icons in `public/icons/`

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:3001` | Base HTTP URL of the backend signaling server |
| `VITE_WS_URL` | `ws://localhost:3001/ws` | WebSocket URL (derived automatically from `VITE_API_URL` if omitted) |

## Deployment (Vercel / Netlify / Docker)

1. Point your Vercel or Netlify project root directory to `frontend/`.
2. Set `VITE_API_URL` (e.g. `https://pairportal-backend.onrender.com`) and `VITE_WS_URL` (`wss://pairportal-backend.onrender.com/ws`).
3. `vercel.json` handles SPA rewrites automatically.
4. Or deploy with Docker:
   ```bash
   docker build --build-arg VITE_API_URL=https://api.example.com --build-arg VITE_WS_URL=wss://api.example.com/ws -t pairportal-frontend .
   docker run -p 8080:80 pairportal-frontend
   ```
