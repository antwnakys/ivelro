#!/bin/bash
# IVELRO Local AI demo kit: start the demo (works without internet once setup is done).
set -euo pipefail
brew services start ollama >/dev/null 2>&1 || true
for _ in $(seq 1 30); do curl -fs http://127.0.0.1:11434/api/version >/dev/null && break; sleep 1; done
MODEL="$(cat "$HOME/.ivelro-demo-model" 2>/dev/null || echo gemma3:4b)"
# Load the model now so the first question is quick.
curl -fs http://127.0.0.1:11434/api/generate -d "{\"model\":\"$MODEL\",\"prompt\":\"\",\"keep_alive\":\"60m\"}" >/dev/null || true
( for _ in $(seq 1 120); do curl -fs http://127.0.0.1:8080 >/dev/null && open "http://127.0.0.1:8080" && break; sleep 1; done ) &
echo "Starting the demo at http://127.0.0.1:8080 (Ctrl+C to stop)…"
WEBUI="$(uv tool dir --bin)/open-webui"
[[ -x "$WEBUI" ]] || { echo "Open WebUI is not installed yet: run ./setup-mac.sh first."; exit 1; }
DATA_DIR="$HOME/.ivelro-demo/open-webui" OLLAMA_BASE_URL="http://127.0.0.1:11434" ENABLE_OPENAI_API=false \
  "$WEBUI" serve --host 127.0.0.1 --port 8080
