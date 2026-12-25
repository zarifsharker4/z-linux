#!/usr/bin/env bash
# Installs OpenCode 2.6.7 with the official installer and starts the web server on port 4096.
# Codespaces runs this on create and on every start.
set -e

export PATH="$HOME/.opencode/bin:$PATH"

if ! command -v opencode >/dev/null 2>&1; then
  echo "Installing OpenCode with the official installer..."
  curl -fsSL https://opencode.ai/install | bash
  export PATH="$HOME/.opencode/bin:$PATH"
fi

echo "OpenCode version: $(opencode --version)"

PASSWORD="${OPENCODE_PASSWORD:-zlinux-codespace}"

# The server must listen on 0.0.0.0, or the forwarded port cannot reach it.
opencode service set hostname 0.0.0.0 >/dev/null 2>&1 || true
opencode service set port 4096 >/dev/null 2>&1 || true
opencode service set password "$PASSWORD" >/dev/null 2>&1 || true
opencode service start >/dev/null 2>&1 || true

sleep 2
opencode service status || true

cat <<EOF

OpenCode is running on port 4096.
Password: $PASSWORD

Next steps:
1. In the Ports tab, set port 4096 to Public.
2. Run: opencode pair
3. Copy the https link and paste it into Z Linux, tab OpenCode.
EOF
