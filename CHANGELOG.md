# Changelog

## 1.2.7 - 2026-12-28

### Changed

- javascript-obfuscator upgraded from 5.12.0 to 5.12.3. The options are unchanged. Fixes that affect this extension:
  - `disableConsoleOutput` replaces the console methods once, when the script starts, instead of on every call of the
    function its code was placed in, which kept using more memory.
  - `controlFlowFlattening` no longer produces invalid code for quoted class member names, or evaluates the arguments
    of an optional call (`fn?.(++count)`) when the function is `null` or `undefined`.
  - `transformObjectKeys` no longer moves an object literal out of a loop condition or update expression, or produces
    invalid code for object methods that use `super`.
  - `renameProperties` no longer breaks private brand checks (`#foo in obj`).
  - The options of a dynamic `import()`, such as `{ with: { type: 'json' } }`, are kept.
  - Strings with lone surrogates, and escape sequences in code passed to `eval`, keep their values.
  - `rc4` strings decode correctly when another script defines a read-only indexed property on `Array.prototype`.
  - Obfuscation is faster (7-27% according to the library's changelog).

## 1.2.0 - 2026-12-09

### Fixed

- Node.js scripts obfuscated with the `high` preset no longer run forever. When `target` is `node`,
  `debugProtectionInterval` is set to `0`, so debug protection runs once instead of on a timer that kept the process
  alive. Set `debugProtectionInterval` in `.obfuscatorrc.json` to keep a timer anyway.

### Changed

- Obfuscation runs on a background thread, so VS Code no longer freezes on large files or with the `high` preset.
  **Cancel** in the progress notification now stops the file being obfuscated at once instead of waiting for it to
  finish, and that file is not written. File, preview and selection commands can be cancelled too.
- The extension loads faster: the obfuscator and TypeScript are only loaded, on that thread, when you first obfuscate.
- javascript-obfuscator upgraded from 5.9.0 to 5.12.0. The options are unchanged. Fixes that affect this extension:
  - The helper code added by `selfDefending`, `disableConsoleOutput`, `debugProtection` and `domainLock` is no longer
    placed before a `'use strict'` directive, which turned strict mode off. This affected the `low`, `medium` and `high`
    presets.
  - `controlFlowFlattening` (`medium` and `high` presets) no longer turns `let`/`const` into `var` inside some
    callbacks, breaks `#x in obj` private brand checks, or drops the `?.` in `foo?.(x).bar()`.
  - `numbersToExpressions` no longer produces invalid code for numeric class member keys, and `splitStrings` and the
    string array no longer break a quoted `constructor` class key.
  - Identifiers in functions nested inside class field initializers are now renamed.
  - Template literals become `String.prototype.concat` calls instead of `+`, so an object inside `${}` is converted
    with `toString()` rather than `valueOf()`, as in the original code.
  - Functions marked with a `/* javascript-obfuscator:vm */` comment are left unobfuscated, for the library's paid VM
    obfuscation.

## 1.1.5 - 2026-11-29

### Added

- Run report: after obfuscating, the notification shows the size before and after, the growth ratio and the time taken
  (totals for several files). Folder runs list the same for each file in the **JS Obfuscator Pro** output panel.
- Output check: the output of file and folder runs is parsed to make sure it is still valid JavaScript (each inline
  script, for HTML pages), with a warning that gives the position of any syntax error. Turn it off with
  `jsObfuscator.output.checkSyntax`.
- **Check Obfuscated Output** command: syntax-checks the active file, or JavaScript and HTML files and folders from the
  Explorer, without running them. **Go to Error** jumps to the problem.

### Changed

- New runtime dependency: [Acorn](https://github.com/acornjs/acorn) 8.15, used for the output check.

## 1.1.0 - 2026-10-22

### Added

- Folder runs give each file its own `identifiersPrefix` part, a short hash of its path, so separately obfuscated
  scripts loaded on one page can't collide on the obfuscator's global helper functions. The prefix is added after any
  `identifiersPrefix` you set, and HTML pages still get their per-script `s1`, `s2`, … on top. On by default; turn it
  off with `jsObfuscator.output.uniquePrefixes`.
- Unit tests (Mocha) for the obfuscation pipeline and integration tests that drive every command inside VS Code,
  tested on the latest VS Code and on 1.95, the oldest supported version.
- ESLint with type-aware checks for unhandled promises.
- GitHub Actions: CI on Linux, macOS and Windows, and a release workflow that publishes to Open VSX and the VS Code
  Marketplace when a version tag is pushed.

### Changed

- Errors about invalid `.obfuscatorrc.json` files and failing inline scripts keep the original error as their `cause`.
- javascript-obfuscator upgraded from 5.8.0 to 5.9.0. This brings in the 5.8.1 fixes for `controlFlowFlattening`
  breaking short-circuit evaluation of `&&`, `||` and `??` (used by the `medium` and `high` presets), and for
  `transformObjectKeys` sharing default parameter objects between calls. The options are unchanged.
- `@types/vscode` updated to 1.140 (the minimum VS Code version is still 1.95).

## 1.0.0 - 2026-10-02

### Added

- **JS Obfuscator Pro: Obfuscate File to New File** writes `<name>.obfuscated.js` next to the current file, or next to each
  JavaScript file selected in the Explorer. The original is never modified, and you confirm before an existing output is overwritten.
- **JS Obfuscator Pro: Obfuscate File As…** asks where to save the obfuscated file.
- **JS Obfuscator Pro: Obfuscate Selection** replaces the selected code in place as one undoable edit. Multiple selections are supported.
- **JS Obfuscator Pro: Obfuscate All JavaScript in Folder** (Command Palette and Explorer folder menu) mirrors obfuscated copies
  of every `.js`/`.mjs`/`.cjs` file into `obfuscated/`, with a progress notification, Cancel, and a log of failures in the
  **JS Obfuscator Pro** output panel.
- Presets `default`, `low`, `medium` and `high`, and **JS Obfuscator Pro: Select Obfuscation Preset**.
- Settings for 20 common obfuscator options (`jsObfuscator.options.*`), the output suffix, the output folder and exclude globs.
- Per-folder `.obfuscatorrc.json` accepting every javascript-obfuscator option, with completion and validation in the
  editor, and **JS Obfuscator Pro: Create .obfuscatorrc.json**.
- TypeScript (`.ts`, `.mts`, `.cts`): transpiled with the nearest `tsconfig.json`'s compiler options, then obfuscated
  into `.js`/`.mjs`/`.cjs`. Works in the file, preview and folder commands. Declaration files are skipped.
- HTML (`.html`, `.htm`): the code in inline JavaScript `<script>` elements is obfuscated and the rest of the page is
  kept byte for byte, written to `<name>.obfuscated.html`. Folder runs now mirror HTML pages too.
- **JS Obfuscator Pro: Preview Obfuscation** shows the original and obfuscated code in a diff editor. **Save Obfuscated Output**
  in the preview's title bar writes exactly what was previewed.
- The status bar shows the preset for the active file, and whether it comes from a `.obfuscatorrc.json`. Click it to
  change the preset or open the config file. `jsObfuscator.statusBar.enabled` hides it.
- Source maps: with `sourceMap` on, `<output>.map` is written next to each obfuscated file (or embedded with
  `sourceMapMode: "inline"`), pointing back at the original. TypeScript maps point at the `.ts` source.
  `sourceMap` and `sourceMapMode` are now settings too.

### Behavior notes

- Every preset encodes all string literals. javascript-obfuscator's own `default` and `low` presets leave strings readable,
  and its `medium` preset skips a quarter of them.
- Unknown option names in `.obfuscatorrc.json` are reported as errors; javascript-obfuscator would silently ignore them.
- The `high` preset's debug protection keeps a timer running, so obfuscated Node.js scripts never exit. Use it for browser code.
- javascript-obfuscator's Pro advertisement (`advertisement` option) is turned off.
- javascript-obfuscator always writes `"sourceMap"` as the map's source name and ignores `inputFileName`. The extension
  rewrites `sources` to the original file's path, relative to the map. `sourceMapFileName` is ignored: maps are named after the output.
- Scripts in one HTML page get different `identifiersPrefix` values (`s1`, `s2`, …) so the obfuscator's global helper
  functions can't collide. This happens even with a fixed `seed`.
- `</script` in obfuscated inline script code is written as `<\/script` so it can't end the element early.

### Internal

- The extension is bundled with esbuild, so the `javascript-obfuscator` dependency ships inside the package.
- Settings and the `.obfuscatorrc.json` schema are generated by `npm run generate-config`.
- `typescript`, `parse5` and `@jridgewell/remapping` are bundled runtime dependencies. `npm run package` minifies the
  bundle (about 6 MB).
- `tsconfig.json` uses `moduleResolution: "Bundler"` to match esbuild. The `@jridgewell` packages' CommonJS typings don't
  parse under `Node16`.
- The extension activates when a JavaScript, TypeScript or HTML file is opened, for the status bar.

## 0.0.1

- Initial project skeleton.
