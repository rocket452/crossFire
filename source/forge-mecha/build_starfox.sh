#!/usr/bin/env bash
# Builds the "Star Fox" runtime version of a FORGE mecha from its untouched original GLB: about 2k big flat-shaded
# facets in solid palette colours (no textures), with the original skeleton, skin and every animation unchanged.
#   source/forge-mecha/build_starfox.sh titan-06 [target_triangles=1900] [planar_degrees=18] [palette_size=6] [hull_gap=0.055]
# Input:  assets/robots/<name>-original.glb   (never modified)
# Output: assets/robots/<name>-starfox.glb    and the runtime copy dist/city-assets/forge-mecha/<name>-starfox.glb
# Needs Blender 4.x (headless), Python 3 and Node 22.
set -euo pipefail
name=${1:?usage: build_starfox.sh <name> [triangles] [angle] [palette] [hull_gap]}
target=${2:-1900}; angle=${3:-18}; palette=${4:-6}; gap=${5:-0.055}
root=$(cd "$(dirname "$0")/../.." && pwd)
original="$root/assets/robots/$name-original.glb"
output="$root/assets/robots/$name-starfox.glb"
runtime="$root/dist/city-assets/forge-mecha/$name-starfox.glb"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
test -f "$original" || { echo "missing $original" >&2; exit 1; }
blender -b -P "$root/source/forge-mecha/starfox_mecha.py" -- "$original" "$work/starfox-mesh.glb" "$target" "$angle" "$palette" hull "$gap" | grep STARFOX_RESULT
python3 "$root/source/forge-mecha/transplant_mesh.py" "$original" "$work/starfox-mesh.glb" "$output" --flat-colors > "$work/transplant.json"
mkdir -p "$(dirname "$runtime")"; cp "$output" "$runtime"
node "$root/source/forge-mecha/verify-lowpoly.mjs" "$original" "$output"
