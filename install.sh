#!/usr/bin/env bash
# Install Charte into Claude Code: registers the MCP server (user scope) and links the /brand skill.
#
#   ./install.sh
#
# Safe to re-run: it replaces the previous Charte entry only and touches no other MCP server.
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER="$DIR/src/server.js"
SKILL_SRC="$DIR/skill/brand"
SKILL_DST="$HOME/.claude/skills/brand"

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "✗ Charte needs Node.js 20 or newer (found: $(node -v 2>/dev/null || echo none))."
  echo "  Install it from https://nodejs.org, then run ./install.sh again."
  exit 1
fi
if ! command -v claude >/dev/null 2>&1; then
  echo "✗ Claude Code not found. Install it (https://claude.com/claude-code), then run ./install.sh again."
  echo "  Any other MCP client can run:  node \"$SERVER\"   (stdio)"
  exit 1
fi

echo "==> Installing npm dependencies"
( cd "$DIR" && npm install --silent --no-audit --no-fund )

echo "==> Registering the MCP server with Claude Code (user scope)"
claude mcp remove charte --scope user >/dev/null 2>&1 || true
claude mcp add charte --scope user -- node "$SERVER"

echo "==> Linking the /brand skill"
mkdir -p "$HOME/.claude/skills"
if [ -e "$SKILL_DST" ] && [ ! -L "$SKILL_DST" ]; then
  BACKUP="$SKILL_DST.backup-$(date +%Y%m%d-%H%M%S)"
  mv "$SKILL_DST" "$BACKUP"
  echo "    (an existing 'brand' skill was kept at $BACKUP)"
fi
ln -sfn "$SKILL_SRC" "$SKILL_DST"

echo
echo "✅ Charte is installed. Restart Claude Code, then type:  /brand"
