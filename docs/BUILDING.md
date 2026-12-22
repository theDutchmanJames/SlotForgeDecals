# Building SlotForge Decals

The app is plain HTML/CSS/JavaScript with Electron 45.1.0. Use **Node.js 24**, npm and Git. Install dependencies on the target OS and architecture; never copy Windows node_modules to a Mac or Linux machine.

## Run from source

```sh
npm ci
npm run check
npm test
npm run setup:converter
npm start
```

EPS import needs the bundled converter. PNG, SVG, PDF and the editor do not need a system Ghostscript installation. Windows converter setup requires 7-Zip at its standard location, or set SEVEN_ZIP to its executable. It extracts the official installer without running it.

macOS needs Xcode Command Line Tools (`xcode-select --install`). Linux needs a C/C++ compiler, make and the usual desktop libraries. For Ubuntu 24.04:

```sh
sudo apt-get update
sudo apt-get install build-essential xvfb libnss3 libatk-bridge2.0-0 libgtk-3-0 libasound2t64 libgbm1 fonts-dejavu-core
```

Storage uses the bundled Node/Electron `node:sqlite` module in a worker; it does not add a native npm binding or require a system SQLite installation. Keep `src/sqlite-worker.cjs` in packaged files. Unit tests exercise migration and backup/restore; `node tests/sqlite-desktop.cts` verifies the source or `SLOTFORGE_TEST_EXE` packaged app with an isolated workspace. `node tests/sqlite-scale.cts` measures a repeated-artwork fixture with 1,000 saved sheets and up to 1,000 decals.

Run builds as your normal user.

## Code formatting

First-party JavaScript and CSS are formatted with Prettier (pinned in devDependencies, settings in `.prettierrc.json`). Run `npm run format` after editing and `npm run format:check` to verify. Vendored code, `src/pdf-lib.cjs`, HTML and Markdown are excluded via `.prettierignore`. The one-time reformat commit is listed in `.git-blame-ignore-revs`; use `git config blame.ignoreRevsFile .git-blame-ignore-revs` so `git blame` skips it.

## TypeScript

Decals is written in TypeScript 7 (`typescript` 7.0.2, the native compiler), as Livery and Circuit are. The window code is `renderer/*.ts`: the data model and calculation modules (`model.ts` is `DM`, `layout.ts`, `creation.ts`, `cutlines.ts`, `art.ts` for drawing and print files, …), the screens (`import-bay.ts`, `make-tools.ts`, `car-page.ts`, …) and `app.ts`, which holds the editor and the state every window file shares (`project`, `settings`, `selected`, `undoSteps`) and the shared helpers (`mutate`, `toast`, `fail`, `showDialog`…). The three background workers are `renderer/*-worker.ts`. The desktop side is `src/*.cts`, the preload included. The tests and scripts are `tests/*.cts` and `scripts/*.cts`, which Node 24 runs directly: it strips the types, and nothing is compiled.

What stays JavaScript, and why:

- `renderer/car-bounds.js`, generated from the car images by `scripts/build-car-bounds.cts` (never edited by hand; its test checks it is current).
- `src/pdf-lib.cjs`, the bundled pdf-lib (third-party code; `src/pdf-lib.d.cts` gives it a type).
- `vendor/`: third-party code as shipped (Clipper2, paper.js).
- `design-preview/`: throwaway screen previews, ignored by git and not part of the app.

**Building.** `npm run build` (`scripts/build-ts.cts`) turns each `renderer/*.ts` into the `.js` file beside it, which is what `index.html`, the workers, the desktop side and the tests load. It uses Node's type stripping (`module.stripTypeScriptTypes`), which replaces the types with spaces, so the `.js` keeps every line and column of the `.ts`: error lines, the coverage map and debugging point straight at the source, with no source maps. `erasableSyntaxOnly` in the tsconfig keeps every `.ts` file strippable (no `enum`, `namespace` or parameter properties). Type stripping is still marked experimental in Node 24; if it ever changes, `tsc` can emit the same files. The built files are listed in `.gitignore` and left out of the source archive; `npm ci` builds them (`prepare`), and so do `npm start`, `npm test`, `test:desktop`, `test:package`, `coverage`, `monkey`, `pack` and the `dist:*` scripts. After editing a `.ts` file, run `npm run build` before running a single test file with `node tests/….cts`. `npm run check` fails when a built file is out of date. Edit the `.ts`, never its `.js`.

**The desktop side** is CommonJS, which Electron runs directly. A typed CommonJS file needs `import x = require('…')` and `export =`, which type stripping can't turn into JavaScript, so `npm run build` compiles them with TypeScript 7's `tsc -p src/tsconfig.json` (TypeScript 7 has no compiler API to call from code). It writes into a temporary folder and copies only each `src/*.cjs` back beside its `.cts`; compiling `src/` also emits the window files it uses, which the window build makes itself. `module: preserve` keeps a real `import()` (`converter.cts` loads mupdf, an ES module, that way) and `useDefineForClassFields: false` keeps class fields as types only, as in the JavaScript Decals had. The code is the same but laid out by the compiler, so line numbers in a desktop-side error refer to the built `.cjs`, not the `.cts`. Give each `require` its type in place, `const fs: typeof import('node:fs') = require('node:fs')` (destructuring works the same: `const { spawn }: typeof import('node:child_process') = require(…)`), or write `import path = require('node:path')` at the top level as `storage.cts` does. A `require` used inline (`require('./catalog.cjs').upgrade(…)`, kept lazy because catalog and sqlite-store load each other) stays untyped. End the file with `const api = { … }; export = api;` (a named object: an object literal written straight after `export =` can't be destructured by the JavaScript files that still `require` it). The packaged app gets the built `.cjs` files only.

**Checking.** `npm run check` runs the type check after the syntax checks (or run `npm run typecheck` on its own). All projects share `tsconfig.base.json`: TypeScript's full `strict` mode, with nothing held back, plus Livery's four extra checks, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` and `noFallthroughCasesInSwitch`. An unused parameter that has to stay (a callback's position) starts with `_`. There are four projects, checked in this order:

- `renderer/tsconfig.json`: the window. `index.html` loads its files as classic scripts that share globals, so `types/renderer/globals.d.ts` says what each shared name is; the files declare their own globals as top-level `var X = …`. Looked-up elements (`$`, `$$`, `querySelector`, `closest`) are a `PageElement`, an HTML element with the form and dialog members the code uses, as in Livery; event targets are cast to it. This project also writes declarations of the window scripts to `.types/renderer` (ignored by git), which the next two projects read.
- `renderer/tsconfig.worker.json`: the workers, with the worker's own globals (its `postMessage` takes a transfer list), against the declarations of the window scripts they load.
- `src/tsconfig.json`: the desktop side. `types/desktop.d.ts` is the `desktop` object the preload gives the window; `src/preload.cts` is typed with it, so a new method goes in both.
- `tsconfig.tools.json`: the tests and scripts, as in Livery. Code inside `page.evaluate()` runs in the app window and is checked against the window's declarations. Give each `require` its type in place, `const fs: typeof import('node:fs/promises') = require('node:fs/promises')`; a desktop file is `typeof import('../src/x.cjs')`, and `require('../renderer/model.js')` is `DMApi`. Use only TypeScript that Node can strip (no `enum`, `namespace`, `import x = require` or parameter properties), or the file won't run.

`types/sheet.d.ts` describes a sheet, a decal, a font and the cut settings for both sides. `model.ts` is a plain script (so the window gets the global `DM`), which leaves `require('./model.js')` without exports; `renderer/model.types.ts` (and `sheet-files.types.ts`, which the desktop side also requires) answers that require with the same type, found first through `moduleSuffixes`, and is never built. They are the only `@ts-ignore`s: their `export =` is not erasable syntax, which the window project forbids, and a `.d.ts` can't take their place because TypeScript tries `model.ts` before a `.d.ts`. `types/sqlite.d.ts` types the database (`DB`) with plain-record rows; `get()` has no row when nothing matches, while `count(*)`, `sum(…)` and `PRAGMA` queries always have one, so those reads say `get()!`.

**A new file:** a window file is `renderer/x.ts` (add `x.js` to `.gitignore` and to `exclude` in `renderer/tsconfig.json`); a desktop file is `src/x.cts` (add `src/x.cjs` to `.gitignore`) with its `require`s and `export =` in the forms above; a test or script is a `.cts` file.

## Native builders

- macOS: `bash "Build macOS.command" --no-pause`
- Linux: `bash "Build Linux.sh" --no-pause`

These install locked dependencies, check syntax, run unit tests, build Ghostscript for the host architecture and produce native packages in `dist/v<version>/`. They accept `--arch x64` or `--arch arm64`, which must match the host. `--quick` reuses matching dependencies and skips checks; it is for local iteration, not official release verification.

The lower-level commands, after dependency/converter setup:

```sh
npm run build:icons
npm run dist:win -- --x64 --publish never
npm run dist:mac -- --arm64 --publish never
npm run dist:linux -- --x64 --publish never
```

Run only the command for the current operating system and architecture. Each platform produces an installer and a portable version:

| Platform | Installer | Portable |
| --- | --- | --- |
| Windows | `-Setup-x64.exe` (NSIS, per-user, choosable folder) | `-Portable-x64.exe` |
| macOS | `.dmg` | `.zip` |
| Linux | `.deb` | `.AppImage` |

Installed and portable versions share the same workspace in Documents/SlotForge Decals. The Windows uninstaller leaves that workspace untouched. Linux x64 file names use x86_64 for AppImage and amd64 for Debian.

Electron-builder 26.18.0 is pinned. Windows packages are unsigned; Mac apps use ad-hoc signing with hardened runtime disabled and are not notarized. Linux packages target Ubuntu 24.04-compatible systems. AppImage users may need FUSE support. No installer disables the Chromium sandbox.

## GitHub Actions releases

[Native desktop release](../.github/workflows/native-release.yml) runs on pushes to main and can be started manually from Actions. It builds natively on:

| Runner | Packages |
| --- | --- |
| windows-2025 | Windows x64 setup installer and portable EXE |
| macos-15-intel | Intel Mac DMG / ZIP |
| ubuntu-24.04 | Linux x64 AppImage / DEB |
| ubuntu-24.04-arm | Linux ARM64 AppImage / DEB |

Apple Silicon runs separately on the macOS 15 ARM64 runner after the main release workflow succeeds. It builds and tests the exact released source, then adds the ARM64 DMG, ZIP and checksums to that public release. A delayed or failed Apple Silicon job does not hold up the other platforms.

Every platform runs syntax/unit tests. Windows also runs the full desktop regression suite. All four included packaged apps run the import/PDF/persistence integration test, all eight review regressions, and the editor/export UI test. Linux GUI tests use Xvfb and configure the setuid sandbox helper only on the isolated unpacked CI copy.

Only after all native builds and corresponding sources pass does the publisher verify checksums, create a draft release, upload every expected download, verify the uploaded digests, and publish it. The version tag must point to the exact tested commit. Existing published versions are never overwritten; bump package.json and package-lock.json for another release. Update RELEASE_NOTES.md in the same commit; keep release history out of the README introduction. Manual runs publish only when requested and run from main.

Pull requests run read-only syntax and unit checks. Publishing permissions are limited to the final job; build jobs have read-only repository access. No signing or publishing secrets are required beyond GitHub's scoped workflow token.

The [Apple Silicon workflow](../.github/workflows/recover-apple-release.yml) also supports manual retries: supply the completed native workflow's run ID and full source commit SHA. It requires successful source, Windows, Intel Mac and both Linux jobs, plus unexpired artifacts from that same commit. It checks out the original source, runs the normal Apple Silicon tests, and verifies the original downloads against the public release before uploading new assets. Existing files are never overwritten. The release notes are updated after upload verification. If the original release is still a draft, the normal complete-release publisher is used. Later application changes are not included in the recovered binary.

## Corresponding source and licences

Ghostscript **10.08.0** is built unmodified on macOS/Linux with embedded resources, using `scripts/build-ghostscript.sh`. On Windows the unmodified official binaries are extracted. Native builds reject runner-local dynamic library links.

- Windows installer: gs10080w64.exe from Artifex's [gs10080 release](https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/tag/gs10080).
- Installer SHA256: `52a91b8bf09298788d7a57b9206127026c23eacd75405f0a131e26dc381dce50`.
- Ghostscript source SHA256: `c20492bc8ebb96c87fa2e52a0926e1cda8cde95d66145e018ac713fed5da38cf`.

MuPDF is the unmodified **mupdf@1.28.1** npm package, commit `20061bd45183f5a2bff8f43675e4da91e5ac2901`. Its complete source archive includes recursive submodules and upstream JavaScript/WASM build instructions in `platform/wasm/BUILDING.md`.

- Complete MuPDF archive SHA256: `421b6882db04c120dc8ec789fb830387b9434972bdebff421b6faa3917fc5c3f`.
- Submodule revision record SHA256: `63a215227e59a0c164ac29a6663b01543266cd67cb140eb662640c96e0ee13b0`.

`node scripts/collect-sources.cts` obtains those checksum-pinned archives from the existing SlotForge Livery v1.1.0 release (or local vendor/sources), and archives the exact committed Decals source. The Decals release publishes them as its own assets alongside the binaries. Download the source archives, BUILDING.md and MUPDF-SOURCE-REVISIONS.txt from the same release when rebuilding or redistributing.

Release installers contain the licence and third-party notices. Corresponding sources are separate downloads on that same release. The older local Windows folder builder, `npm run pack`, also places sources inside its Sources directory; it needs both converter archives and the revision file under vendor/sources and the full Windows Ghostscript distribution under vendor/ghostscript. It refuses to overwrite an existing output folder.

## Verification

```sh
npm run check
npm test
npm run test:desktop
npm run test:package
```

Run GUI tests sequentially. They use isolated test-output workspaces, never the normal library, and each test removes its own folder when it ends, also when it fails. Set `SLOTFORGE_KEEP_TESTS=1` to keep the folders with their screenshots; on GitHub a failed test keeps its folder, so the release build can upload the screenshots. The packaged test runner finds the native unpacked app in dist/v<version>. For a custom executable set SLOTFORGE_TEST_EXE before running an individual test, for example `node tests/integration.cts`. TEST_FONT can override the test font; defaults use Arial on Windows/macOS and DejaVu Sans on Linux.

Do not disable Electron's sandbox to fix a launch failure. In Linux CI, apply the documented root ownership and 4755 permissions to the test copy's chrome-sandbox helper, then use `xvfb-run -a npm run test:package`.

## Assets and vendored code

`assets/icon.svg` is the editable collection icon. `npm run build:icons` generates PNG and ICO files; electron-builder makes the Mac icon. The legacy Windows folder builder embeds/verifies ICO resources with resedit. Car illustrations and their provenance are documented in [ASSETS.md](ASSETS.md).

pdf-lib 1.17.1 is bundled unchanged and clipper2-ts 3.0.1 with its export list as one global, each with its notice. PNG tracing runs offline in a worker. See [THIRD-PARTY-NOTICES.txt](../THIRD-PARTY-NOTICES.txt) for all runtime and build-only components.
