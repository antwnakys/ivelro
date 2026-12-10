# AI check machine

One Google Sheet that does five jobs for us. Each job has its own tab.

| Job | Tab | How it starts |
| --- | --- | --- |
| 1. Free AI check of a lead, with a first email | `Checks` | **IVELRO → Run AI check on this row** |
| 2. Monthly AI report for each client | `Monitor` (results in `History`) | On the 1st of each month, by itself |
| 3. Welcome pack when a lead becomes a client | `Log` | Every hour, by itself |
| 4. Proposal as a Google Doc and a PDF | `Proposals` | **IVELRO → Make proposal from this row** |
| 5. Study: how AI tools describe Athens businesses | `Study` | **IVELRO → Build the study from finished checks** |

A person always reads every draft before anything goes to a client. No one can guarantee what an AI
tool says, so we never promise rankings or results.

- Sheet: Drive → IVELRO → **IVELRO AI Check Machine**
- Code: `Code.gs` (Google Apps Script, bound to the sheet)
- Tests: `node tools/ai-check/test.mjs` (offline, with fake Google, Gemini and Notion)

## Setup (once, about 15 minutes)

**1. Free Gemini key**
1. Open aistudio.google.com and sign in with the IVELRO Google account.
2. Click **Get API key** → **Create API key**. Copy it. Don't paste it anywhere else.
3. If Google asks for billing, stop: we stay on the free tier.

**2. Notion key**
1. Open notion.so/profile/integrations → **New integration**. Name: `IVELRO AI check`. Workspace: IVELRO. Type: Internal.
2. Copy the **Internal Integration Secret**.
3. In Notion, open **IVELRO HQ** → `⋯` (top right) → **Connections** → add `IVELRO AI check`.
   Connect it to the whole HQ page, not just one database: the machine writes to the Free AI Check
   Log, Clients & Leads, Projects, AI Monitoring Reports and HQ itself.

**3. Put the code in the sheet**
1. Open the sheet → **Extensions** → **Apps Script**.
2. Delete what's in `Code.gs` and paste this folder's `Code.gs`. Click **Save**.
3. Click the gear (**Project Settings**) → **Script properties** → **Add script property**:
   - `GEMINI_API_KEY` = the Gemini key
   - `NOTION_TOKEN` = the Notion secret
4. Close Apps Script and reload the sheet. The **IVELRO** menu appears.
5. **IVELRO → Set up the sheet (first time)**. Google asks for permission the first time: choose
   your account → **Advanced** → **Go to …** → **Allow**. It asks for Drive, Docs, Sheets and
   triggers, because the machine makes folders, proposals and tracker rows.
6. **IVELRO → Test the keys**. Every line should say ok.
7. **IVELRO → Switch on automatic jobs**. This sets the monthly reports (1st of the month, about
   09:00 Athens) and the new-client check (every hour).

## 1. Free AI checks (tab Checks)
- Fill in Business, City / area, Type of business, Checked by and Purpose (**Lead**).
  Website is optional: if it's empty, Gemini searches for it and writes what it found in the row.
  Check that it's really theirs.
- **Run AI check on this row** for one, or **Run all rows without a status** for a batch
  (it stops after about 5 minutes; run it again for the rest).
- The draft goes to Notion → **Free AI Check Log**. It has the report, a short **first email** in
  Greek and in English (signed by whoever is in Checked by, from their own address), and Gemini's
  answers word for word.
- **Score** (0–100) is our own measure of how correct the answers are: 1 point for each right
  answer, ½ for unclear, 0 for wrong or missing, out of 10 answers. Never call it a ranking.
- ChatGPT and Perplexity screenshots stay manual.

## Client reports (Doc + PDF)
- When a lead says "yes, send the report": open its Notion draft, read and fix it (add the ChatGPT
  screenshots by hand later in the Doc if you have them).
- Click the row in Checks → **IVELRO → Make client report (Doc + PDF) from this row**.
- The machine reads the draft as you left it, takes the client part (from the "Free AI search check"
  title down to the line before "For the team") and lays it out in IVELRO's black and white with the
  Jost font, in Drive → IVELRO → **Free AI check reports (Sales)**, as a Google Doc and a PDF.
  Team notes, the hook and the "(Add ChatGPT…)" reminder are left out; {contact name} becomes the
  business name.
- The PDF link goes in the column **Client report**. Open it once before you attach it to the email.

## 2. Monthly reports (tab Monitor)
- One row per client with AI Search Presence. New clients are added by job 3; check their
  City / area and Type of business. Language **EL** or **EN** is the language of the report.
  Set Active to **No** to pause a client.
- On the 1st of each month every active client is checked again. The draft goes to Notion →
  **AI Monitoring Reports** with the score, the change since last month and what changed per
  question. A line goes to tab History.
- Read it, fix anything odd, send it to the client, then set its Status in Notion to **Sent**.
- **Run monthly reports now** runs it straight away (clients already done this month are skipped).

## 3. New clients
- When someone sets a lead's **Stage** to **Client** in Notion → Clients & Leads, within an hour the
  machine makes:
  - a folder in Drive → IVELRO → Clients (Sales), with Proposal & agreement, From the client,
    Delivered and Invoices
  - a project in Notion → Projects (Stage Signed, with a start checklist)
  - a row in the Client projects tracker (skipped if the business is already there)
  - a Monitor row if they bought AI Search Presence
  - a welcome pack on the lead's page: links, to-dos (support@ folder, welcome email, the
    "Πελάτης: Τι χρειαζόμαστε από εσάς" doc, discovery call) and the welcome email in Greek and English
- Then it ticks **Onboarded** on the lead. Untick it to make the pack again. Tab Log shows what
  happened, and errors.
- **Check for new clients now** does it straight away.

## 4. Proposals (tab Proposals)
- One row per proposal: Client, Contact person, Language (EL/EN), Prepared by, Item 1 and Price 1,
  optional Item 2 and Price 2, Discount %, Monthly option and Monthly (€), Weeks.
- Click the row, then **Make proposal from this row**. A copy of the Greek or English template goes
  to Drive → IVELRO → Proposals (Sales), with the client, dates, prices, discount, total, timeline
  weeks and your name filled in. Empty items, discount or monthly option are removed.
- Open the doc and fill in what's still in [square brackets]: what they need, our suggestion, the
  deliverables and what we need from them.
- Then **Make PDF of this proposal**. The PDF goes in the same folder.

## 5. The study (tab Study)
- Rows with Purpose **Study** are checked like leads but make no Notion page; they only keep the
  numbers. 30 Athens businesses (hotels, dental and dermatology clinics, yoga and pilates, law and
  accounting) are already in the sheet.
- When at least 10 checks are done, **Build the study from finished checks** combines every
  finished check (leads and study rows) by sector in tab Study, and writes a draft in Notion under
  IVELRO HQ: key numbers, a table per sector and per question, patterns, advice, an Instagram
  carousel and a paragraph for the press.
- No business is ever named: names and web addresses are removed before anything goes to Gemini,
  and again from what comes back. Check the numbers against tab Study before publishing.

## Free tier limits
- Google doesn't give Google Search inside Gemini on the free tier for the newer models. When Google
  refuses it, the machine switches search off by itself (Script property `GEMINI_SEARCH` = `off`) and
  checks carry on with Gemini's own answers. The "with Google Search" column then says "not checked",
  and the score counts only the answers that were checked. **Test the keys** shows which case you're in
  and turns search back on if Google allows it again.
- Without search a check uses 3 Gemini requests; with search, 5 (6 if it has to find the website).
- The free tier also limits requests per minute and per day. Per-minute limits are retried. When the
  daily limit is used up, Status says so; run the rest the next day. With 60 rows, spread them over a
  few days.

## When Google renames the model
The script uses `gemini-3.5-flash-lite`. If Test the keys says Gemini answered 404 ("model is no longer
available"), add a Script property `GEMINI_MODEL` with the name Google suggests in that message. No code
change needed.

## Changing it
Edit `Code.gs`, run the tests, commit, then paste it into Apps Script again and save.
