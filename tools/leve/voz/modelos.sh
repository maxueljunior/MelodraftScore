#!/usr/bin/env bash
# Item L26: puts the two models of the voice (Whisper small and base) in .cache/leve/voice/, which is not in Git, the same ones the
# item was measured with: what the browser asks for is checked at the end. Safe to run again.
#   bash tools/leve/voz/modelos.sh
# Needs: curl, node, 1 GB of disk, and Python with onnx 1.24.0 and numpy 2.5.5 (PYTHON, or python3).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
W="$ROOT/.cache/leve/voice-dl"

# <size> <revision at Hugging Face> <heads of its attention> <version that cortar_modelo.mjs gives>
while read -r size revision heads version; do
  mkdir -p "$W/$size-onnx" "$W/$size"
  for part in encoder_model decoder_model decoder_with_past_model; do
    file="$W/$size-onnx/${part}_int8.onnx"
    [ -f "$file" ] || { curl -fsSL --retry 3 -o "$file.part" "https://huggingface.co/onnx-community/whisper-$size/resolve/$revision/onnx/${part}_int8.onnx"; mv "$file.part" "$file"; }
  done
  # (pedacos.py's list for these models: made again from today's grammar it would be another, and so another model to download)
  cp "$ROOT/tools/leve/voz/vocabulary.json" "$W/$size/"
  printf '{"heads":%s}' "$heads" > "$W/$size/model.json"
  "${PYTHON:-python3}" -B "$ROOT/tools/leve/voz/montar_modelo.py" "$W/$size-onnx" "$W/$size"
  node "$ROOT/tools/leve/voz/cortar_modelo.mjs" "$W/$size" "$size"
  grep -q "\"version\":\"$version\"" "$ROOT/.cache/leve/voice/$size/index.json" || { echo "$size: not the model of the item ($version)"; exit 1; }
done <<'MODELS'
small 36050c46d777d46dc4b5f43f6d90574fc38f8732 12 de19e9da4204
base 27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c 8 89c83d9df1bd
MODELS
