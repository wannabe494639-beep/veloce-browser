#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 4 ]]; then
  echo "Usage: $0 APPIMAGE VERSION OUTPUT_DIR local|release" >&2
  exit 2
fi

appimage=$(realpath "$1")
version=$2
output_dir=$3
mode=$4
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
template="$repo_root/nix/flake.nix.in"

if [[ ! -s "$appimage" ]]; then
  echo "AppImage not found or empty: $appimage" >&2
  exit 1
fi

case "$mode" in
  local)
    source_expr="./VeloceBrowser-Linux-x64.AppImage"
    ;;
  release)
    hash=$(nix hash file --type sha256 --sri "$appimage")
    url="https://github.com/wannabe494639-beep/veloce-browser/releases/download/v${version}/VeloceBrowser-Linux-x64.AppImage"
    source_expr="pkgs.fetchurl { url = \"${url}\"; hash = \"${hash}\"; }"
    ;;
  *)
    echo "Mode must be 'local' or 'release'." >&2
    exit 2
    ;;
esac

mkdir -p "$output_dir"
cp "$repo_root/nix/veloce-browser.desktop" "$output_dir/veloce-browser.desktop"
cp "$repo_root/src-tauri/icons/128x128.png" "$output_dir/veloce-browser.png"
if [[ "$mode" == "local" ]]; then
  cp "$appimage" "$output_dir/VeloceBrowser-Linux-x64.AppImage"
fi

python3 - "$template" "$output_dir/flake.nix" "$version" "$source_expr" <<'PY'
from pathlib import Path
import sys

template, output, version, source = sys.argv[1:]
contents = Path(template).read_text(encoding="utf-8")
contents = contents.replace("@@VERSION@@", version)
contents = contents.replace("@@APPIMAGE_SOURCE@@", source)
if "@@" in contents:
    raise SystemExit("Unexpanded template marker remains in flake.nix")
Path(output).write_text(contents, encoding="utf-8")
PY
