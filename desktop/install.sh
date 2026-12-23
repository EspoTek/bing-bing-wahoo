#!/bin/bash
# Builds the game as a program and installs it for Steam on this machine: desktop/install.sh
# Run it again after changing the game. The first time, follow it with:
#   node tools/look.mjs desktop/art.mjs && uv run desktop/add-to-steam.py      (with Steam closed)
set -euo pipefail
cd "$(dirname "$0")/.."
ELECTRON=45.8.2 WORK=work/desktop TO=~/.local/opt/bing-bing-wahoo
npm run build
rm -rf "$WORK/app"; mkdir -p "$WORK/app"
cp -r dist "$WORK/app/game"; cp desktop/main.mjs "$WORK/app/"
# The streaming display brings any window whose class starts with steam_app_ to the front, full screen,
# and Electron takes the window class from desktopName.
node -p "JSON.stringify({ name: 'bing-bing-wahoo', desktopName: 'steam_app_bing_bing_wahoo.desktop', version: require('./package.json').version, type: 'module', main: 'main.mjs' })" > "$WORK/app/package.json"
npx electron-packager "$WORK/app" engine --platform=linux --arch=x64 --electron-version="$ELECTRON" --out "$WORK" --overwrite --no-asar
install -m 755 desktop/bing-bing-wahoo "$WORK/engine-linux-x64/"
magick -background none -density 600 assets/icon.svg -resize 256x256 "$WORK/engine-linux-x64/icon.png"
mkdir -p "$TO"; rsync -a --delete "$WORK/engine-linux-x64/" "$TO/"
echo "installed in $TO, $(du -sh "$TO" | cut -f1)"
