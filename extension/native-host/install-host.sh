#!/usr/bin/env bash
# Register the UX Review native messaging host for Chrome on macOS.
# Run once after loading the unpacked extension.
#
# Usage:  ./install-host.sh <chrome-extension-id>
#   The extension ID is shown on chrome://extensions after loading unpacked dist/.
set -euo pipefail

EXT_ID="${1:?Pass the extension ID as the first argument (from chrome://extensions)}"

HOST_NAME="com.redhat.ux_review"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST_BINARY="${SCRIPT_DIR}/ux-review-host.mjs"
MANIFEST_DIR="${HOME}/Library/Application Support/Google/Chrome/NativeMessagingHosts"

mkdir -p "${MANIFEST_DIR}"

MANIFEST="${MANIFEST_DIR}/${HOST_NAME}.json"

cat > "${MANIFEST}" <<ENDJSON
{
  "name": "${HOST_NAME}",
  "description": "UX Review – write findings to ~/ux-review-outbox",
  "path": "${HOST_BINARY}",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://${EXT_ID}/"
  ]
}
ENDJSON

echo "Installed native messaging host manifest:"
echo "  ${MANIFEST}"
echo ""
echo "Host binary: ${HOST_BINARY}"
echo "Allowed extension: ${EXT_ID}"
echo ""
echo "Restart Chrome if it was already running."
