#!/usr/bin/env bash
# Builds liblouis (the braille translator, LGPL-2.1-or-later) to WebAssembly and copies the result into the app.
# The built files are committed, so nobody needs Emscripten to build AbleMath; run this only to move to another
# liblouis version. No source file of liblouis or of its tables is changed.
#
#     source /path/to/emsdk/emsdk_env.sh      (Emscripten 7.0.5; also needs autoconf, automake, libtool, git)
#     scripts/build-liblouis.sh
set -euo pipefail

VERSION=3.40.0
# The two UEB tables and the display table for Unicode braille; the files they include are found from them.
TABLES="unicode.dis en-ueb-g1.ctb en-ueb-g2.ctb"

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git clone -q --depth 1 --branch "v$VERSION" https://github.com/liblouis/liblouis "$work/liblouis"
cd "$work/liblouis"
./autogen.sh
emconfigure ./configure --enable-ucs4 --disable-shared --without-yaml
emmake make -C gnulib
emmake make -C liblouis

code="$root/src/braille/liblouis"
tables="$root/public/liblouis/tables"
rm -rf "$tables"
mkdir -p "$code" "$tables"
# No eval in the glue (DYNAMIC_EXECUTION=0): the page's policy allows WebAssembly, not 'unsafe-eval'.
# liblouis keeps large arrays on the stack: Emscripten's 64 KB is too little.
emcc -Oz liblouis/.libs/liblouis.a gnulib/.libs/libgnu.a -o "$code/liblouis.js" \
  -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=web -sDYNAMIC_EXECUTION=0 -sFILESYSTEM=1 -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=2MB \
  -sINCOMING_MODULE_JS_API=wasmBinary,print,printErr \
  -sEXPORTED_FUNCTIONS=_lou_translateString,_lou_checkTable,_lou_charSize,_lou_version,_lou_setLogLevel,_malloc,_free \
  -sEXPORTED_RUNTIME_METHODS=FS,HEAP32,HEAPU32,stringToNewUTF8,UTF8ToString

# Each table and everything it includes.
list=$TABLES
seen=""
while [ -n "$list" ]; do
  next=""
  for name in $list; do
    case " $seen " in *" $name "*) continue ;; esac
    seen="$seen $name"
    cp "tables/$name" "$tables/$name"
    next="$next $(sed -n 's/^[[:space:]]*include[[:space:]]\{1,\}\([^[:space:]]*\).*/\1/p' "tables/$name" | tr -d '\r' | tr '\n' ' ')"
  done
  list=$(echo "$next" | xargs)
done
printf '%s\n' $seen >"$tables/index.txt"
cp COPYING.LESSER "$root/public/liblouis/COPYING.LESSER"
