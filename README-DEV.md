# Nexo AI Development

Run the backend, Vite frontend, and local companion agent together:

```powershell
cd "C:\Users\admin\Desktop\Ai chat\Ai chat"
npm run dev
```

If dependencies are not installed yet:

```powershell
npm --prefix server install
npm --prefix client install
npm --prefix local-agent install
```

Create the required environment files:

- `server/.env`
- `client/.env`
- `local-agent/.env`

The local agent token must be identical in `local-agent/.env` and `client/.env`:

```env
AGENT_TOKEN=replace-with-a-long-random-secret
VITE_LOCAL_AGENT_TOKEN=replace-with-the-same-secret
```

Troubleshooting:

- **Token mismatch:** update `VITE_LOCAL_AGENT_TOKEN` to exactly match `AGENT_TOKEN`, restart Vite/local agent.
- **Agent offline:** confirm `http://127.0.0.1:4789/health` is reachable and Windows/macOS/Linux firewall permits local loopback traffic.
- **CORS blocked:** only `http://localhost:5173` and `http://127.0.0.1:5173` are accepted. Run Vite on one of those origins.
- **MongoDB fallback:** when MongoDB is unavailable, Nexo uses a persistent local disk fallback at `server/data/chats.json`. Chats survive server restarts, and old chats are recalled by topic/date. MongoDB is still recommended for multi-device/production durability. Production blocks the fallback.
- **Desktop Control:** set `GROQ_API_KEY` in `local-agent/.env` for vision-action loop proposals. Keep `VITE_LOCAL_AGENT_TOKEN` identical to `AGENT_TOKEN`. Desktop Control uses per-step approval; emergency stop locks input until unlock.
