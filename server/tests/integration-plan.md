# Nexo integration QA plan

1. Streaming:
   - POST /api/chat
   - Assert chat_id, status, delta sequence, done
   - Abort request and assert no orphan provider stream
   - Force provider failure and assert fallback event

2. Branching:
   - Create chat
   - Send message
   - Edit prior user message
   - Assert original branch remains and new branch version increments

3. RAG citations:
   - Upload PDF/DOCX/XLSX/TXT
   - Assert extraction job
   - Query document
   - Assert documentId/page/sheet/row/offset/excerpt in citation

4. Exports:
   - Export Markdown/JSON/CSV/HTML
   - Assert PII redaction in each format

5. Security:
   - Reject missing/expired approval token
   - Verify webhook HMAC
   - Verify API key encryption and revocation
   - Verify Viewer cannot mutate project/chat
