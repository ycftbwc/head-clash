#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
DIST="$DIR/dist"
PORT=4173
echo "Starting Head Clash at http://localhost:$PORT ..."
if command -v python3 >/dev/null 2>&1; then
  (sleep 0.6 && (xdg-open "http://localhost:$PORT" 2>/dev/null || open "http://localhost:$PORT" 2>/dev/null || true)) &
  exec python3 -m http.server "$PORT" --directory "$DIST"
elif command -v deno >/dev/null 2>&1; then
  exec deno run -A npm:vite preview --port "$PORT"
else
  echo "Please install Python 3 or open dist/ via any static HTTP server."
  exit 1
fi
