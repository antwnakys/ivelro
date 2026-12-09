# Local AI demo kit (law and accounting firms)

A private assistant that answers from a firm's own documents and runs **only on the Mac in front of
you**: no cloud, no account, and it keeps answering with Wi-Fi off. It's the live demo for
**Local AI for Companies** (Iasonas's law and accounting leads).

- Model: Gemma 3 through **Ollama** (`gemma3:12b` on Macs with 16 GB or more, else `gemma3:4b`)
- Chat screen: **Open WebUI** in the browser, at http://127.0.0.1:8080 (only this Mac can open it)
- Sample documents: `documents/` (a made-up law office and a made-up accounting office, Greek and English)
- What the assistant is told: `system-prompt.txt`
- Script for the meeting: `demo-script.md`

Everything in `documents/` is fictional. Never load a real client's files into the demo Mac.

## One-time setup (Antonis's Mac, about 30 minutes, needs internet)
1. Install Homebrew from brew.sh if the Mac doesn't have it.
2. In Terminal (if the ivelro repo is somewhere other than `~/ivelro`, use that folder):
   ```bash
   cd ~/ivelro/tools/local-ai-demo
   ./setup-mac.sh
   ```
   It installs Ollama, uv and Open WebUI, downloads the model and opens the browser.
3. In the browser, create the admin account (it stays on this Mac). Then press **Ctrl+C** in Terminal.
4. Start it again with `./start-demo.sh` and set up the two demo assistants (names can differ a
   little between Open WebUI versions):
   1. **Workspace → Knowledge → +**. Name: `Lexis Demo Law Office`. Upload the four files in
      `documents/law-firm/`.
   2. Again **+**: `Isozygio Demo Accounting`, with the four files in `documents/accounting-firm/`.
   3. **Workspace → Models → +**. Name: `Δικηγορικό γραφείο (demo)`. Base model: the gemma3 one.
      System prompt: paste `system-prompt.txt`. Knowledge: `Lexis Demo Law Office`. **Save**.
   4. Same again: `Λογιστικό γραφείο (demo)` with `Isozygio Demo Accounting`.
5. Ask one question from `demo-script.md` to each. If the answer is right and names its source,
   setup is done.

## Before every demo
```bash
cd ~/ivelro/tools/local-ai-demo && ./start-demo.sh
```
The browser opens by itself. Pick the assistant at the top of a new chat. Leave Terminal open.
To stop: **Ctrl+C** in Terminal, then `brew services stop ollama`.

## If something goes wrong
- "Open WebUI is not installed yet": run `./setup-mac.sh` again.
- The first answer is slow: normal for the first question after starting; the next ones are faster.
- Answers are poor in Greek: try the bigger model with `IVELRO_MODEL=gemma3:12b ./setup-mac.sh`
  (needs 16 GB of memory), then pick it as the base model of the two assistants.
- A wrong answer in front of a client: say so. It's a demo on made-up files; a real project is
  tuned and tested on the firm's own documents. No one can promise an AI is always right.
