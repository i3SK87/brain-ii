#!/usr/bin/env bash
# Compila whisper-cli para Linux (la misma versión que el de Windows) en un
# solo binario, sin bibliotecas aparte, y lo deja en vendor/whisper-linux.
# Para procesadores con AVX2 (de 2013 en adelante). Solo en Linux.
set -euo pipefail
VERSION=b5907
DESTINO="$(cd "$(dirname "$0")/.." && pwd)/vendor/whisper-linux"
if [ -f "$DESTINO/version.txt" ] && [ "$(cat "$DESTINO/version.txt")" = "$VERSION" ]; then
  echo "whisper.cpp $VERSION ya está en vendor/whisper-linux"; exit 0
fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone --depth 1 --branch "$VERSION" https://github.com/ggml-org/whisper.cpp "$TMP/whisper.cpp"
cmake -S "$TMP/whisper.cpp" -B "$TMP/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
  -DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
  -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DWHISPER_SDL2=OFF
cmake --build "$TMP/build" --target whisper-cli -j "$(nproc)"
rm -rf "$DESTINO"; mkdir -p "$DESTINO"
cp "$TMP/build/bin/whisper-cli" "$DESTINO/"
strip "$DESTINO/whisper-cli" || true
echo "$VERSION" > "$DESTINO/version.txt"
echo "whisper.cpp $VERSION compilado en vendor/whisper-linux"
