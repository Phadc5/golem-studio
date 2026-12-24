#!/usr/bin/env bash
# Golem Studio — build da casca nativa Windows (Neutralinojs)
# criado por Pedrão_PH
set -euo pipefail
cd "$(dirname "$0")"
npm install
npx neu update
npx neu build --release
mkdir -p dist-windows
cp -f dist/GolemStudio/GolemStudio-win_x64.exe dist-windows/GolemStudio.exe
cp -f dist/GolemStudio/resources.neu dist-windows/resources.neu
cp -f dist-windows/GolemStudio.exe dist-windows/resources.neu ../payload/
ls -lh dist-windows/
