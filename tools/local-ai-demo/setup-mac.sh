#!/bin/bash
# IVELRO Local AI demo kit: one-time setup on a Mac (Apple silicon recommended).
# Installs Ollama, uv and a local model, and warms up Open WebUI. Needs internet once.
set -euo pipefail

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

if [[ "$(uname)" != "Darwin" ]]; then echo "This script is for macOS."; exit 1; fi
if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew is missing. Install it from https://brew.sh and run this script again."; exit 1
fi

RAM_GB=$(( $(sysctl -n hw.memsize) / 1024 / 1024 / 1024 ))
if (( RAM_GB >= 16 )); then MODEL="gemma3:12b"; else MODEL="gemma3:4b"; fi
MODEL="${IVELRO_MODEL:-$MODEL}"
say "This Mac has ${RAM_GB} GB of memory: using the model ${MODEL}."

say "1/4 Installing Ollama and uv (skipped if already installed)"
brew list ollama >/dev/null 2>&1 || brew install ollama
brew list uv >/dev/null 2>&1 || brew install uv

say "2/4 Starting Ollama in the background"
brew services start ollama >/dev/null
for _ in $(seq 1 30); do curl -fs http://127.0.0.1:11434/api/version >/dev/null && break; sleep 1; done
curl -fs http://127.0.0.1:11434/api/version >/dev/null || { echo "Ollama did not start. Try: brew services restart ollama"; exit 1; }

say "3/4 Downloading ${MODEL} (a few GB, once)"
ollama pull "$MODEL"
echo "$MODEL" > "$HOME/.ivelro-demo-model"

say "4/4 Installing Open WebUI (once, a few minutes)"
uv tool install --python 3.11 open-webui >/dev/null || uv tool upgrade open-webui
WEBUI="$(uv tool dir --bin)/open-webui"
say "First start: it downloads a small search model, then opens in your browser. Create the admin account there, then press Ctrl+C here."
mkdir -p "$HOME/.ivelro-demo/open-webui"
DATA_DIR="$HOME/.ivelro-demo/open-webui" OLLAMA_BASE_URL="http://127.0.0.1:11434" ENABLE_OPENAI_API=false \
  "$WEBUI" serve --host 127.0.0.1 --port 8080 &
PID=$!
for _ in $(seq 1 600); do curl -fs http://127.0.0.1:8080 >/dev/null && break; sleep 1; done
open "http://127.0.0.1:8080" || true
wait "$PID" || true
say "Setup done. Next time, run ./start-demo.sh"
