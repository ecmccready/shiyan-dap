#!/usr/bin/env bash
# Fetch pinned llama.cpp and openly licensed GGUF models, verify SHA-256, build CPU binaries.
# Does not commit weights or binaries. Cache lives under .cache/ (gitignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
CACHE="$ROOT/.cache"
SRC="$CACHE/llama.cpp-b13735"
BIN="$CACHE/bin"
MODELS="$CACHE/models"
mkdir -p "$CACHE" "$MODELS" "$BIN"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing required tool: $1" >&2; exit 1; }; }
need curl
need tar
need sha256sum
need cmake
need python3

python3 - "$ROOT/PINS.json" "$CACHE" "$MODELS" <<'PY'
import hashlib, json, os, sys, urllib.request
pins = json.load(open(sys.argv[1]))
cache, models = sys.argv[2], sys.argv[3]

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

def fetch(url, dest, expected):
    if os.path.exists(dest) and sha256_file(dest) == expected:
        print("cached", dest)
        return
    tmp = dest + ".part"
    print("fetch", url)
    urllib.request.urlretrieve(url, tmp)
    got = sha256_file(tmp)
    if got != expected:
        os.remove(tmp)
        raise SystemExit(f"checksum mismatch {dest}: {got} != {expected}")
    os.replace(tmp, dest)
    print("verified", dest, got)

tarball = os.path.join(cache, "llama-b13735.tar.gz")
fetch(pins["llamaCpp"]["tarballUrl"], tarball, pins["llamaCpp"]["tarballSha256"])
for m in pins["models"]:
    fetch(m["url"], os.path.join(models, m["file"]), m["sha256"])
print("FETCH_OK")
PY

if [ ! -x "$SRC/build/bin/llama-cli" ] || [ ! -x "$SRC/build/bin/llama-server" ]; then
  rm -rf "$SRC"
  mkdir -p "$SRC"
  tar -xzf "$CACHE/llama-b13735.tar.gz" -C "$CACHE"
  CC="${CC:-gcc}" CXX="${CXX:-g++}" cmake -S "$CACHE/llama.cpp-b13735" -B "$SRC/build" \
    -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=ON -DGGML_CUDA=OFF -DLLAMA_CURL=OFF -DLLAMA_BUILD_UI=OFF
  cmake --build "$SRC/build" -j"$(nproc)" --target llama-cli llama-bench llama-server
fi

ln -sfn "$SRC/build/bin/llama-cli" "$BIN/llama-cli"
ln -sfn "$SRC/build/bin/llama-bench" "$BIN/llama-bench"
ln -sfn "$SRC/build/bin/llama-server" "$BIN/llama-server"
echo "BUILD_OK $BIN/llama-cli"
"$BIN/llama-cli" --version || true
