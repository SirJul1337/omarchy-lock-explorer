#!/bin/bash
# Builds the compiled shaders the designs load (designs/shaders/*.frag.qsb)
# from their GLSL sources, with one pinned version of Qt's qsb. Run locally
# and in CI (see .github/workflows/shaders.yml).
#
#   build.sh build     compile every listed .frag into its .frag.qsb
#   build.sh check     compile into a temporary directory and compare byte
#                      for byte with the committed .qsb files; on a mismatch
#                      print the difference between the `qsb --dump` outputs
#                      and exit non-zero
#   build.sh version   print the pinned Qt version (read by the CI workflow)
#
# qsb is taken from $QSB, or from PATH. The official Qt binaries have it:
#
#   pip install aqtinstall==3.3.0
#   aqt install-qt linux desktop 6.10.3 linux_gcc_64 -m qtshadertools --archives qtbase icu
#   QSB=6.10.3/gcc_64/bin/qsb designs/shaders/build.sh check
#
# A qsb from any other Qt version is refused: the output is only reproducible
# with the same shader compiler, and a newer Qt may write a .qsb format that
# the Qt on older Omarchy installs cannot read.
set -euo pipefail

QT_VERSION=6.10.3

cd "$(dirname "$(realpath "$0")")" || exit 1

# One line per shader: the source in this directory, then the qsb arguments
# that come before `-o`. The output is always the source name plus .qsb, so
# the exact command for a line is `qsb <args> -o <source>.qsb <source>`.
# --qt6 is the default target set of Qt Quick: SPIR-V, GLSL 100 es, 120 and
# 150, HLSL 50 and MSL 12.
shaders() {
  cat <<'EOF'
lightspeed.frag --qt6
solclock.frag --qt6
waves.frag --qt6
EOF
}

die() {
  echo "build.sh: $*" >&2
  exit 1
}

mode="${1:-}"
case "$mode" in
  version) echo "$QT_VERSION"; exit 0 ;;
  build|check) ;;
  *) die "usage: build.sh build|check|version" ;;
esac

# Every source has a line, every line has a source, every .qsb has a source.
listed=" "
while read -r src _; do
  [[ -f $src ]] || die "$src is listed but does not exist"
  listed+="$src "
done < <(shaders)
problems=0
for f in *.frag; do
  [[ -e $f ]] || continue
  if [[ $listed != *" $f "* ]]; then
    echo "build.sh: $f has no line in shaders() in build.sh" >&2
    problems=1
  fi
done
for f in *.qsb; do
  [[ -e $f ]] || continue
  if [[ $listed != *" ${f%.qsb} "* ]]; then
    echo "build.sh: $f has no listed source ${f%.qsb}" >&2
    problems=1
  fi
done
[[ $problems == 0 ]] || exit 1

qsb="${QSB:-qsb}"
command -v "$qsb" >/dev/null 2>&1 || die "qsb not found; install Qt $QT_VERSION shadertools and set QSB (see the top of this file)"
have=$("$qsb" --version | tr -d '\r')
echo "qsb: $(command -v "$qsb") ($have)"
echo "pinned Qt: $QT_VERSION"
[[ $have == "qsb $QT_VERSION" ]] || die "this qsb is not from Qt $QT_VERSION; the shaders are built with that version only"

if [[ $mode == build ]]; then
  out="."
else
  out=$(mktemp -d)
  trap 'rm -rf "$out"' EXIT
fi

fail=0
while read -r src args; do
  # Word splitting of the argument list is intended: it is the constant
  # list above, not outside input.
  # shellcheck disable=SC2086
  set -- $args -o "$out/$src.qsb" "$src"
  echo "+ qsb $args -o $src.qsb $src"
  "$qsb" "$@" </dev/null
  if [[ $mode == check ]]; then
    if [[ ! -f $src.qsb ]]; then
      echo "MISSING: $src.qsb is not committed" >&2
      fail=1
    elif cmp -s "$out/$src.qsb" "$src.qsb"; then
      echo "ok: $src.qsb is identical"
    else
      echo "MISMATCH: $src.qsb differs from what $src compiles to" >&2
      diff -u --label "$src.qsb (committed)" --label "$src.qsb (built)" \
        <("$qsb" --dump "$src.qsb" | tr -d '\r') \
        <("$qsb" --dump "$out/$src.qsb" | tr -d '\r') >&2 \
        || true
      fail=1
    fi
  fi
done < <(shaders)

if [[ $mode == check ]]; then
  if [[ $fail == 0 ]]; then
    echo "shaders: every .qsb matches its source"
  else
    echo "shaders: rebuild with 'designs/shaders/build.sh build' using Qt $QT_VERSION" >&2
  fi
fi
exit $fail
