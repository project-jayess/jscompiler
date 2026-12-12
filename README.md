# Jayess Compiler

A standalone Jayess compiler with a command line and a desktop window.

## Run the executable

Double-click `dist/jayess-0.2.0.exe` on Windows, or run it without arguments to open
the GUI. You can copy the executable to another directory or machine. For CLI
use, put the executable on PATH or invoke it by its full path.

Transpilation runs inside the executable. Native builds use the installed Rust
toolchain, including Cargo on PATH and the linker required for the Rust target.

## Command line

```sh
jayess --version
jayess transpile hello.js --out-dir hello-rust --output hello.rs
jayess compile hello.js --out-dir hello-build --output hello
jayess compile hello.js -d branded --package-json settings/package.json --icon assets/logo.png
jayess compile hello.js -d build -o hello --versioned-build-dir --versioned-artifacts
```

- `transpile` emits a Cargo project. A custom filename changes the Rust entry
  under `src/` and updates `Cargo.toml`.
- `compile` generates the Cargo project and builds it. When you supply a
  filename, the executable is moved to the root of the output directory.
- Use `--out-dir` (`-d`) to choose a new or empty directory. The default is
  `build`. Choose separate directories to keep both results.
- Use `--output` (`-o`) for the filename. A Windows executable gains `.exe`
  when needed.
- Use `--package-json` to select a settings file. Otherwise the compiler
  searches upward from the entry source for the nearest `package.json`.
- Set `"jayess": { "icon": "assets/logo.png" }` in the settings file. The
  icon path is relative to that file. `--icon` overrides the setting and
  accepts an ICO or a supported raster image. Relative CLI paths resolve
  from the working directory.
- An executable gains the package's top-level `version` by default, such as
  `hello-1.2.3.exe`. Set `jayess.versionedArtifacts` to `false` to opt out in
  the package. Use `--versioned-artifacts` or `--no-versioned-artifacts` to
  override that setting for one build.
- Use `--versioned-build-dir` to append the package version to the output
  directory for either command, for example `build-1.2.3`. This option
  requires a package version.

Transpilation includes the image and the generated Cargo build files.
The native build embeds the executable icon on Windows MSVC.

The standalone library currently supports executable builds and a subset of
Jayess source features. Shared libraries, classes, closures, async functions,
Rust interop, and most standard-library modules remain in the Node.js compiler.

## Desktop window

Browse for the main `.js` source and output folder, then enter an optional
filename. The **Package settings** and **Executable icon** pickers override
the automatically discovered settings. Use **Clear** to return to the default.
After selecting a settings file, edit **Package version** and click **Save**
to write it to that file. The naming controls apply to the current build.
**Transpile** generates the Cargo project and **Compile** builds the native artifact.

## Build from source

Install Node.js 22 or newer and the native Rust build toolchain. The build
uses the Node.js API from `jayesstorust` 0.2.0 to compile the application.
The finished application imports the same package's Jayess entry point directly.

```sh
npm ci
npm run build
```

The result is `dist/jayess-<version>.exe` on Windows and
`dist/jayess-<version>` on other platforms.
Jayess embeds the in-window logo. The app's own `package.json` sets
`jayess.icon` for the Windows executable.

The public `jayess@latest` command still uses version 0.0.1. Use the local
build command until the public command supports the standalone library's
filesystem operations.
