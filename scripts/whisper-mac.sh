#!/usr/bin/env bash
# Compila whisper-cli para Mac (Apple Silicon) (la misma versión que el de Windows) en un
# solo binario, sin bibliotecas aparte, y lo deja en vendor/whisper-mac.
set -euo pipefail
VERSION=b5907
DESTINO="$(cd "$(dirname "$0")/.." && pwd)/vendor/whisper-mac"
if [ -f "$DESTINO/version.txt" ] && [ "$(cat "$DESTINO/version.txt")" = "$VERSION" ]; then
  echo "whisper.cpp $VERSION ya está en vendor/whisper-mac"; exit 0
fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone --depth 1 --branch "$VERSION" https://github.com/ggml-org/whisper.cpp "$TMP/whisper.cpp"
cmake -S "$TMP/whisper.cpp" -B "$TMP/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
  -DGGML_NATIVE=OFF -DGGML_METAL=OFF -DGGML_OPENMP=OFF \
  -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0 \
  -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DWHISPER_SDL2=OFF
cmake --build "$TMP/build" --target whisper-cli -j "$(sysctl -n hw.ncpu)"
rm -rf "$DESTINO"; mkdir -p "$DESTINO"
cp "$TMP/build/bin/whisper-cli" "$DESTINO/"
strip "$DESTINO/whisper-cli" || true
echo "$VERSION" > "$DESTINO/version.txt"
echo "whisper.cpp $VERSION compilado en vendor/whisper-mac"
