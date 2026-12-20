#!/usr/bin/env bash
# Writes site/lines.json and generates any missing site/audio/<id>-<lang>.mp3 voice files
# (Swedish: sv-SE-SofieNeural, English: en-US-JennyNeural, via edge-tts).
#
# Usage:
#   scripts/build-audio.sh                    generate only the missing files
#   scripts/build-audio.sh --force ID [ID..]  delete these line ids (both languages) first,
#                                             e.g. --force tower_win mix_pick
# Behind a proxy, set HTTPS_PROXY; edge-tts needs to reach speech.platform.bing.com.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -x venv/bin/python ] || { echo "Run scripts/setup.sh first" >&2; exit 1; }

if [ "${1:-}" = "--force" ]; then
  shift
  for id in "$@"; do
    rm -f "site/audio/${id}-sv.mp3" "site/audio/${id}-en.mp3"
  done
fi

exec venv/bin/python build_audio.py
