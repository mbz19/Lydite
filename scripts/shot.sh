#!/bin/sh
# Usage: scripts/shot.sh <url> <width> <height> <outfile>
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size="$2,$3" --screenshot="$4" --virtual-time-budget=4000 "$1" >/dev/null 2>&1
