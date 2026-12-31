# Nexo API contracts

## POST /api/chat

Request (`multipart/form-data`):

- `message`: string
- `chatId`: string
- `model`: `balanced | fast | reasoning`
- `compare`: `true | false`
- `projectId`: string
- `projectInstructions`: string
- `pinnedFiles`: JSON
- `memories`: JSON
- `responseStyle`: `Concise | Balanced | Detailed`
- `files`: one or more files
- `allowLocalActions`: `true | false` (opt-in; defaults to false)

When enabled and the message requests an allowlisted local action, the SSE stream includes:

```json
{"type":"local_action","localAction":{"kind":"system","target":"downloads","label":"Open Downloads","confidence":"high"}}
```

Local actions are approval intents only. The server never executes OS commands. Supported system targets are `recycle_bin`, `pictures`, `downloads`, and `documents`. File targets must be relative paths and cannot contain traversal, drive letters, or shell syntax.

## GET /api/health

```json
{"ok":true,"storageMode":"mongo","mongoConnected":true,"uptimeSec":42}
```

In production, `storageMode: "memory"` additionally includes:

```json
{"warning":"Production is using temporary memory storage. MongoDB is required for durable chat data."}
```

## SSE event shapes

```json
{"type":"chat_id","chatId":"..."}
{"type":"status","status":"started","model":"..."}
{"type":"delta","content":"..."}
{"type":"reasoning","status":"analyzing","text":"..."}
{"type":"citation","id":1,"documentId":"...","fileName":"brief.pdf","page":4,"sheet":"Sheet1","row":18,"startOffset":120,"endOffset":420,"excerpt":"..."}
{"type":"tool","id":"search-1","name":"Web search","status":"complete","durationMs":1800,"input":{},"output":{}}
{"type":"approval_required","id":"approval-1","action":"send_webhook","reason":"External action","expiresInSeconds":300}
{"type":"done","chatId":"...","inputTokens":120,"outputTokens":340,"latencyMs":950}
{"type":"error","code":"PROVIDER_FAILURE","message":"..."}
```

All SSE events are JSON encoded and separated by blank lines.
