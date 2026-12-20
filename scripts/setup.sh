#!/usr/bin/env bash
# One-time setup for the voice generator: creates ./venv and installs edge-tts.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v python3 >/dev/null || { echo "python3 is required" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (it converts and normalizes the mp3 files)" >&2; exit 1; }

python3 -m venv venv
venv/bin/pip install --quiet --upgrade pip
venv/bin/pip install --quiet -r requirements.txt
echo "Ready. Next: scripts/build-audio.sh"
