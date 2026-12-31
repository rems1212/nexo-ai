# Nexo Local Agent

Secure Windows-first local companion agent for Nexo AI.

## Setup

```powershell
cd "C:\Users\admin\Desktop\Ai chat\Ai chat\local-agent"
npm install
Copy-Item .env.example .env
```

Edit `.env` and set:

- `AGENT_TOKEN` to a long random secret.
- `AGENT_PORT` to `4789` unless you need another port.
- `ALLOWED_FILES_ROOT` to the directory that may be opened.

## Run

```powershell
npm start
```

Development watch mode:

```powershell
npm run dev
```

## Verify

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:4789/health" -Headers @{"x-agent-token"="YOUR_TOKEN"}
```

Open an allowlisted system location:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:4789/open" -Headers @{"x-agent-token"="YOUR_TOKEN";"Content-Type"="application/json"} -Body '{"kind":"system","target":"documents"}'
```

Open a file inside `ALLOWED_FILES_ROOT`:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:4789/open" -Headers @{"x-agent-token"="YOUR_TOKEN";"Content-Type"="application/json"} -Body '{"kind":"file","target":"example.pdf"}'
```

The agent binds only to `127.0.0.1`, accepts requests only from the configured Nexo frontend origins, requires `x-agent-token`, rejects traversal and symlinks, and appends audit entries to `logs/actions.log`.

## Cross-platform launch

The agent selects a clean OS adapter automatically:

- Windows: `explorer.exe`
- macOS: `open`
- Linux: `xdg-open`

Recycle Bin is Windows-only. Unsupported targets return a clear `501` response.

## Desktop Control

The separate desktop automation module uses `@jitsi/robotjs`, `screenshot-desktop`, and `active-win`.

- `GET /desktop/observe` captures the current monitor and active-window metadata.
- `POST /desktop/act` performs mouse/key/text actions with risk classification.
- `POST /desktop/window` focuses/activates/restores/resizes the active window.
- `POST /desktop/ground` supports OCR or Windows UI-tree grounding.
- `POST /desktop/task` streams the bounded vision-action loop as SSE.
- `POST /desktop/task/:id/approve` approves/cancels a proposed step.
- `POST /desktop/stop` emergency-stops and locks input.
- `POST /desktop/unlock` explicitly unlocks input.
- `POST /execute` requires `approved:true` and is current-agent-OS only.

Set `GROQ_API_KEY` in `local-agent/.env` for the vision-action loop. The React Desktop Control drawer uses the same `VITE_LOCAL_AGENT_TOKEN`.

Desktop Control defaults to Strict mode. Assisted mode allows low-risk actions only; high-risk actions always require approval. Sensitive/destructive targets and key combos are blocked.

## Audit viewer

Authenticated `GET /audit?limit=25` returns recent structured JSONL entries. The frontend Activity button opens the same read-only recent activity.
