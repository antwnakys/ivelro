# AI check machine

A Google Sheet that runs the free AI search check for us. Type a business on a row and choose
**IVELRO → Run AI check on this row**. The script then:

1. reads the business's website (home page plus the contact page)
2. asks Gemini our 5 check questions, in English and in Greek, from memory and with Google Search
3. compares the answers with the website (right, wrong, missing or unclear)
4. writes a draft report in Notion → **Free AI Check Log**, in the Handbook's report layout
5. writes the status, the link to the Notion draft and a short summary back to the sheet

ChatGPT and Perplexity screenshots stay manual. Always read and fix the draft before it goes to a
client. No one can guarantee what an AI tool says.

- Sheet: Drive → IVELRO → **IVELRO AI Check Machine** (tab `Checks`)
- Code: `Code.gs` (Google Apps Script, bound to the sheet)
- Tests: `node tools/ai-check/test.mjs` (offline, with fake Google, Gemini and Notion)

## Setup (once, about 10 minutes)

**1. Free Gemini key**
1. Open aistudio.google.com and sign in with the IVELRO Google account.
2. Click **Get API key** → **Create API key**. Copy it. Don't paste it anywhere else.
3. If Google asks for billing, stop: we stay on the free tier.

**2. Notion key**
1. Open notion.so/profile/integrations → **New integration**. Name: `IVELRO AI check`. Workspace: IVELRO. Type: Internal.
2. Copy the **Internal Integration Secret**.
3. In Notion, open **Free AI Check Log** → `⋯` (top right) → **Connections** → add `IVELRO AI check`.

**3. Put the code in the sheet**
1. Open the sheet → **Extensions** → **Apps Script**.
2. Delete what's in `Code.gs` and paste this folder's `Code.gs`. Click **Save**.
3. Click the gear (**Project Settings**) → **Script properties** → **Add script property**:
   - `GEMINI_API_KEY` = the Gemini key
   - `NOTION_TOKEN` = the Notion secret
4. Close Apps Script and reload the sheet. The **IVELRO** menu appears.
5. **IVELRO → Test the keys**. Google asks for permission the first time: choose your account →
   **Advanced** → **Go to …** → **Allow**. Both lines should say OK.

## Daily use
- Fill in Business, Website, City / area, Type of business and Checked by.
- **Run AI check on this row** for one, or **Run all rows without a status** for a batch
  (it stops after about 5 minutes; run it again for the rest).
- Status shows `Running…`, then `Draft ready: check it in Notion` or `Error: …`.
- A check uses 5 Gemini requests. The free tier limits requests per minute and per day; when it
  says 429, the script waits and retries, and a row that still fails can simply be run again later.

## Changing it
Edit `Code.gs`, run the tests, commit, then paste it into Apps Script again and save.
