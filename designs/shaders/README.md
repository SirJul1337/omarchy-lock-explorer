# Shaders

Lightspeed, Sol Clock and Waves draw with a fragment shader. The GLSL source
is the `.frag` file and the lock screen loads the compiled `.frag.qsb` next to
it. Every `.qsb` here is built from its `.frag` by `build.sh`, and CI checks
that the committed file is exactly what that build gives.

## Toolchain

- Qt 6.10.3, the official binaries, `qsb` from the `qtshadertools` module
- installed with aqtinstall 3.3.0
- each shader is built with `qsb --qt6 -o <name>.frag.qsb <name>.frag`, the
  standard Qt Quick target set: SPIR-V, GLSL 100 es, 120 and 150, HLSL 50 and
  MSL 12, written as `.qsb` format version 9

`build.sh` holds the version and the list of shaders with their commands, and
refuses a `qsb` from any other Qt version. The output does not depend on the
operating system: the Linux and Windows builds of this `qsb` give the same
bytes.

## Rebuilding

```sh
python3 -m venv aqt && aqt/bin/pip install aqtinstall==3.3.0
aqt/bin/aqt install-qt linux desktop 6.10.3 linux_gcc_64 -m qtshadertools --archives qtbase icu -O qt
export QSB=$PWD/qt/6.10.3/gcc_64/bin/qsb
designs/shaders/build.sh build    # write the .qsb files
designs/shaders/build.sh check    # compare with the committed files
```

On Linux, `qsb` also needs `libegl1`, `libgl1` and `libxkbcommon0`. On
Windows, install `windows desktop 6.10.3 win64_msvc2022_64` instead and point
`QSB` at `qsb.exe`; run the script from Git Bash.

## CI

`.github/workflows/shaders.yml` runs on every push and pull request. It reads
the Qt version from `build.sh`, installs that `qsb` with the pinned
aqtinstall, runs `build.sh check` and prints the sha256 of every source and
compiled shader. A mismatch fails the run and shows the difference between
the `qsb --dump` of the committed and the rebuilt file.

`tests/shaders.test.cjs` makes sure every `.qsb` has its `.frag` and a line in
`build.sh`, and that every `fragmentShader` in a design points at one of them.

## Adding a shader

Add the `.frag` here and a line for it in `shaders()` in `build.sh`, then run
`build.sh build`. A community design may send the `.qsb` it built, but the
maintainer rebuilds it with the pinned Qt before merging, and CI fails until
the committed file matches that build.
