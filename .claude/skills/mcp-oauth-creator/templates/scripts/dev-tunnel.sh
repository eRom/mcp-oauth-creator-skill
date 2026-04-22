#!/usr/bin/env bash
# Expose the local MCP HTTP server through a Cloudflare tunnel.
# Writes the public URL into .env as MCP_PUBLIC_URL so the OAuth issuer is
# correctly configured on next server restart.
#
# Requires: cloudflared (brew install cloudflared)
# Alternative: ngrok http $PORT — replace below.

set -euo pipefail

PORT="${PORT:-3000}"
ENV_FILE=".env"

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "ERROR: cloudflared not installed. brew install cloudflared" >&2
  echo "Alternative: ngrok http $PORT" >&2
  exit 1
fi

echo "Starting cloudflared tunnel for http://localhost:$PORT ..."
TMP_LOG=$(mktemp)
cloudflared tunnel --url "http://localhost:$PORT" 2>&1 | tee "$TMP_LOG" &
TUNNEL_PID=$!

# Wait up to 30s for the trycloudflare URL
for i in {1..30}; do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$TMP_LOG" | head -1 || true)
  if [ -n "$URL" ]; then break; fi
  sleep 1
done

if [ -z "${URL:-}" ]; then
  echo "ERROR: tunnel URL not detected within 30s" >&2
  kill $TUNNEL_PID 2>/dev/null || true
  exit 1
fi

echo ""
echo "==> Public URL: $URL"
echo ""

# Update .env
if [ -f "$ENV_FILE" ]; then
  if grep -q '^MCP_PUBLIC_URL=' "$ENV_FILE"; then
    # macOS sed
    sed -i '' "s|^MCP_PUBLIC_URL=.*|MCP_PUBLIC_URL=$URL|" "$ENV_FILE"
  else
    echo "MCP_PUBLIC_URL=$URL" >> "$ENV_FILE"
  fi
else
  echo "MCP_PUBLIC_URL=$URL" > "$ENV_FILE"
fi

echo "==> Wrote MCP_PUBLIC_URL to $ENV_FILE"
echo "==> RESTART your server to apply: bun run dev:http"
echo ""
echo "Tunnel running (PID $TUNNEL_PID). Ctrl-C to stop."
wait $TUNNEL_PID
