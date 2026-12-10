# JS Obfuscator Pro

A Visual Studio Code extension for obfuscating JavaScript, TypeScript and the inline scripts of HTML pages, powered by
[javascript-obfuscator](https://github.com/javascript-obfuscator/javascript-obfuscator).

## Commands

All commands are in the Command Palette under **JS Obfuscator Pro**.

| Command | Where else | Output |
| --- | --- | --- |
| **Obfuscate File to New File** | Editor right-click, editor title bar (lock icon), Explorer right-click on JS/TS/HTML files | `app.obfuscated.js` (or `.html`) next to the original |
| **Obfuscate File As…** | Editor right-click, Explorer right-click on JS/TS/HTML files | Wherever you choose |
| **Preview Obfuscation** | Editor right-click, Explorer right-click on JS/TS/HTML files | Diff of the original and the obfuscated code; nothing is written |
| **Save Obfuscated Output** | Save icon in the preview's title bar | Writes the previewed code, like Obfuscate File to New File |
| **Obfuscate Selection** | Editor right-click when text is selected in a JavaScript file | Replaces the selection (one Undo reverts it) |
| **Obfuscate All JavaScript in Folder** | Explorer right-click on folders | Mirrored copy of the JS, TS and HTML files in `obfuscated/` |
| **Check Obfuscated Output** | Explorer right-click on JS/HTML files and folders | Reports any syntax error in the file, or in each inline script of an HTML page; nothing is run or written |
| **Select Obfuscation Preset** | Preset in the status bar | Changes `jsObfuscator.preset` |
| **Create .obfuscatorrc.json** | | Starter config in the workspace root |

## Features

### Obfuscate a file

Run **JS Obfuscator Pro: Obfuscate File to New File** on a JavaScript (`.js`, `.mjs`, `.cjs`), TypeScript (`.ts`, `.mts`, `.cts`)
or HTML (`.html`, `.htm`) file from:

- the Command Palette (`Cmd/Ctrl+Shift+P`): uses the active editor
- the editor context menu (right-click in the editor) or the lock icon in the editor title bar
- the Explorer context menu on one or more files, which don't need to be open

The obfuscated code is written to a new file next to the original: `app.js` becomes `app.obfuscated.js`
(the suffix is set by `jsObfuscator.output.suffix`). TypeScript becomes JavaScript (`app.ts` → `app.obfuscated.js`,
`app.mts` → `app.obfuscated.mjs`), and HTML stays HTML (`index.html` → `index.obfuscated.html`).
The original file is never modified. If the output file already exists, you are asked before it is overwritten.
Unsaved changes in an open editor are included, because the extension reads the current editor contents.
For an unsaved (untitled) editor, you are asked where to save the output.

**JS Obfuscator Pro: Obfuscate File As…** is available from the same places. It does the same thing but asks where to save,
suggesting `<name>.obfuscated.js`.

When it's done, a notification shows the size before and after, the growth ratio and the time taken, for example
`wrote app.obfuscated.js: 1.2 KB → 8.4 KB (7.0×) in 120 ms`. Sizes are of the code alone, without any source map.

Obfuscation runs on a background thread, so VS Code stays responsive even with large files or the `high` preset.
**Cancel** in the progress notification stops it straight away, and nothing is written for that file. This works the
same for the preview, selections and folder runs.

### Check the output

After obfuscating a file or folder, the output is parsed (not run) to make sure it is still valid JavaScript; for HTML
pages, each inline script is checked. If it isn't, you get a warning with the position of the error. The file is still
written so you can look at it. Turn the check off with `jsObfuscator.output.checkSyntax`.

Run **JS Obfuscator Pro: Check Obfuscated Output** to check files yourself: the active editor from the Command Palette,
or JavaScript and HTML files and folders from the Explorer, such as the whole `obfuscated/` folder. For a single file,
**Go to Error** jumps to the problem; for several, the errors are listed in the **JS Obfuscator Pro** output panel.
Code passes if it parses either as a classic script (CommonJS included) or as an ES module.

### TypeScript

TypeScript files are transpiled to JavaScript first, then obfuscated. The extension uses the compiler options of the
nearest `tsconfig.json` (searching up from the file, as `tsc` does), so the module format, target and decorator settings
match your normal build. Without a `tsconfig.json`, it targets ES2022 and keeps `import`/`export`, except in `.cts`
files, which get `require()`.

- Each file is transpiled on its own, with no type checking: type errors don't stop it, syntax errors do.
- Output-related options such as `outDir`, `declaration` and `noEmit` are ignored. Only the JavaScript is written.
- Declaration files (`.d.ts`) are skipped, since they contain no code. `.tsx` is not supported.
- Imports of other `.ts` files are left as they are, so obfuscate the whole folder to get every file.

### HTML pages

For an HTML file, the code inside each inline `<script>` element is obfuscated. The rest of the page is copied
unchanged, byte for byte.

- Scripts with `src`, and scripts whose `type` isn't JavaScript (such as `application/json`, `importmap` or templates),
  are left alone. `type="module"` scripts are obfuscated.
- Event handler attributes (`onclick="…"`) and `javascript:` links are not obfuscated.
- Each script is obfuscated separately. The obfuscator's helper functions get a per-script prefix (`s1…`, `s2…`),
  so scripts on the same page can't overwrite each other's helpers. Names shared between scripts keep working,
  unless you turn on `renameGlobals`.
- If a script fails to parse, the error names the script and its line, and nothing is written.

### Preview before saving

**JS Obfuscator Pro: Preview Obfuscation** opens a diff with the original on the left and the obfuscated code on the right.
Nothing is written. Click the save icon in the preview's title bar (**Save Obfuscated Output**) to write exactly what
you see to the usual `<name>.obfuscated.js`. You are asked before an existing file is overwritten. Obfuscation is random
unless `seed` is set, so previewing again gives different output.

### Status bar

The status bar shows the preset that applies to the active JavaScript, TypeScript or HTML file, as a lock icon and the preset name.
Click it to pick another preset. If the preset comes from a `.obfuscatorrc.json`, the tooltip names that file and
clicking opens it, because the setting wouldn't take effect for that file. An invalid config file shows a warning
instead. Hide the item with `jsObfuscator.statusBar.enabled`.

### Source maps

Turn on `jsObfuscator.options.sourceMap` (or `"sourceMap": true` in `.obfuscatorrc.json`) to write a source map with each
obfuscated JavaScript or TypeScript file:

- `sourceMapMode: "separate"` (default) writes `app.obfuscated.js.map` next to the output and adds a `sourceMappingURL`
  comment. `sourceMapBaseUrl` is put in front of the map's name in that comment, for maps hosted elsewhere.
- `sourceMapMode: "inline"` embeds the map in the output file instead.
- For TypeScript, the map points at the `.ts` file, not at the intermediate JavaScript.
- Folder runs write the maps into the mirror folder too, pointing back at the original files.
- HTML pages and selections never get source maps.

**Keep source maps private.** A map, especially with the default `sourceMapSourcesMode: "sources-content"`, contains
your original code and undoes the obfuscation. Use maps to decode your own error reports, and don't deploy them.
`sourceMapSourcesMode: "sources"` leaves the code out of the map and keeps only the file name.

### Obfuscate a selection

Select code in a JavaScript editor and run **JS Obfuscator Pro: Obfuscate Selection** from the editor context menu or the
Command Palette. The selection is replaced with its obfuscated form in a single edit, so one **Undo** restores it.
Multiple selections (multi-cursor) are supported.

- Each selection is obfuscated as a standalone program, so it must be complete statements, such as whole functions.
  Part of an expression fails with an error, and the document is left unchanged.
- Top-level names in the selection are kept, so the rest of the file can still call functions defined in it.
  This stops being true if you turn on `renameGlobals`.

### Obfuscate a whole folder or workspace

Run **JS Obfuscator Pro: Obfuscate All JavaScript in Folder** from:

- the Command Palette: processes every folder in the workspace
- the Explorer context menu on a folder: processes only that folder (multi-select works too)

Every JavaScript, TypeScript and HTML file is obfuscated into an `obfuscated/` folder (see `jsObfuscator.output.folder`)
at the root of its workspace folder, mirroring the original structure: `src/lib/math.js` becomes
`obfuscated/src/lib/math.js`, and `src/main.ts` becomes `obfuscated/src/main.js`.

- Original files are never modified. You confirm the file count before anything is written.
- Skipped: the `jsObfuscator.exclude` globs (`node_modules/` and `.git/` by default), the output folder itself,
  `*.obfuscated.*` files from the single-file command, and `.d.ts` files. To leave HTML or TypeScript out, add
  `**/*.html` or `**/*.ts` to `jsObfuscator.exclude`.
- When `app.ts` and `app.js` sit side by side, both would become `obfuscated/app.js`. The JavaScript file wins, since it
  is usually the build of the other. The skipped TypeScript files are listed in the output panel.
- Files that fail to parse are skipped and listed in the **JS Obfuscator Pro** output panel; the rest still run.
- **Cancel** in the progress notification stops the run at once, even part-way through a large file. Files already
  written are kept; the file in progress is not written.
- The output panel lists each file with its size before and after, growth ratio and time, followed by the totals.
  Files whose output fails the syntax check are marked `BAD`.
- Existing files in `obfuscated/` are overwritten, but stale files there are not deleted. Delete the folder for a clean build.
- Every HTML page is written, with or without inline scripts. Other assets (CSS, images, JSON) are not copied.
- Each file is obfuscated independently. Global names are not renamed by default, so code shared between files through
  globals keeps working. Turning on `renameGlobals` breaks that.
- Each file gets its own `identifiersPrefix` part, based on its path, so separately obfuscated scripts loaded on one
  page can't collide on the obfuscator's global helper functions. It's added after any `identifiersPrefix` you set.
  Turn it off with `jsObfuscator.output.uniquePrefixes`.

## Configuration

### Presets

Pick a preset with **JS Obfuscator Pro: Select Obfuscation Preset**, or set `jsObfuscator.preset`:

| Preset | What it adds | Watch out for |
| --- | --- | --- |
| `default` | Renamed identifiers, every string moved into a base64-encoded string array | |
| `low` | Self-defending code, console output disabled | Output breaks if reformatted; `console.log` and friends do nothing |
| `medium` | Control-flow flattening, dead code, split strings, numbers as expressions, obfuscated object keys | Slower and several times larger |
| `high` | rc4 string encoding, debug protection | Much slower and larger. For Node.js code, set `target` to `node`: the debug-protection timer would otherwise keep the process from exiting |

Each preset includes everything in the presets above it, so `medium` and `high` also disable console output and
break if reformatted. Every preset hides all string literals. They are based on javascript-obfuscator's own presets of the same names;
`default`, `low` and `medium` go further on strings than the library does.

When `target` is `node`, the extension sets `debugProtectionInterval` to `0`, so debug protection runs once at start-up
instead of on a timer that would keep Node.js processes alive. Set `debugProtectionInterval` yourself in
`.obfuscatorrc.json` to override this.

### Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `jsObfuscator.preset` | `default` | Base preset |
| `jsObfuscator.options.*` | | 22 common javascript-obfuscator options such as `target`, `renameGlobals`, `reservedNames`, `controlFlowFlattening`, `stringArrayEncoding` and `sourceMap` |
| `jsObfuscator.output.suffix` | `.obfuscated` | Single-file output name: `app.js` becomes `app<suffix>.js` |
| `jsObfuscator.output.folder` | `obfuscated` | Folder, relative to the workspace folder, for folder/workspace runs |
| `jsObfuscator.output.uniquePrefixes` | `true` | Give each file in a folder/workspace run its own `identifiersPrefix` part so helper names can't collide |
| `jsObfuscator.output.checkSyntax` | `true` | Check that the output of file and folder runs parses, and warn about syntax errors |
| `jsObfuscator.exclude` | `**/node_modules/**`, `**/.git/**` | Globs skipped by folder/workspace runs |
| `jsObfuscator.statusBar.enabled` | `true` | Show the active file's preset in the status bar |

A `jsObfuscator.options.*` setting only overrides the preset once you set it, in user or workspace settings.
Settings left alone use the preset's value.

### `.obfuscatorrc.json`

For per-project or per-folder options, run **JS Obfuscator Pro: Create .obfuscatorrc.json**, or create the file yourself:

```json
{
  "preset": "medium",
  "target": "node",
  "reservedNames": ["^keepThisName$"],
  "stringArrayEncoding": ["rc4"]
}
```

- It accepts every javascript-obfuscator option, not just the 22 in settings. The editor completes and validates them.
- Unknown option names are rejected, so a typo is caught instead of being silently ignored.
- `"preset"` takes our preset names. The library's `"optionsPreset"` (`"high-obfuscation"` etc.) also works.
- The nearest file wins: the extension looks in the file's folder, then each parent folder up to the workspace
  folder root. Files in different folders can use different configs. Files outside a workspace only use a config in their own folder.
- `exclude` is not supported in this file; use the `jsObfuscator.exclude` setting.

### Priority

From lowest to highest:

1. The preset, taken from `.obfuscatorrc.json` if it sets one, otherwise from `jsObfuscator.preset`
2. `jsObfuscator.options.*` settings you have set
3. Options in `.obfuscatorrc.json`

## Roadmap

- [x] **Phases 1–4:** file, folder and selection obfuscation; presets, settings and `.obfuscatorrc.json`; TypeScript,
  HTML, preview, status bar and source maps; tests, ESLint, CI and the release workflow
- [x] **1.1.0 (released 2026-10-22):** javascript-obfuscator 5.9.0, per-file prefixes in folder runs
- [x] **1.1.5 (released 2026-11-29):** run report (sizes, growth ratio, time) and output syntax check, with the
  **Check Obfuscated Output** command
- [x] **1.2.0 (released 2026-12-09):** javascript-obfuscator 5.12.0 (strict-mode and control-flow-flattening fixes);
  Node.js scripts obfuscated with the `high` preset exit normally; obfuscation on a background thread, with Cancel
  that stops a file part-way
- [ ] **Next:** Open VSX publishing, then more settings and
  obfuscate-on-save

[ROADMAP.md](ROADMAP.md) has the full plan: what has been done, the next steps in order, deferred dependency upgrades,
and known issues. [CHANGELOG.md](CHANGELOG.md) lists the changes in each release.

## Development

```bash
npm install
npm run compile
```

Press **F5** in VS Code to launch an Extension Development Host with the extension loaded
(or **Ctrl+F5**, see [Troubleshooting](#troubleshooting)).

The extension is bundled with esbuild into two files, so runtime dependencies are included in the package even though
`node_modules` is excluded. `npm run package` minifies both.

- `out/extension.js` is the extension itself. It stays small and starts fast: it never loads `javascript-obfuscator` or
  `typescript`.
- `out/worker.js` (from `src/worker.ts`) is the worker thread that obfuscates, with `javascript-obfuscator`,
  `typescript`, `parse5` and `@jridgewell/remapping`. It starts on the first obfuscation and stops after a minute idle.
  Cancel terminates it; the next job starts a new one.

`npm run generate-config` also writes `src/knownOptions.ts`, the option names used to check `.obfuscatorrc.json`
files without loading the library.

| Script | Purpose |
| --- | --- |
| `npm run compile` | Type-check and bundle once |
| `npm run watch` | Rebundle on change (used by F5) |
| `npm run typecheck` | Run `tsc` without emitting, on the sources and the tests |
| `npm run lint` | Run ESLint |
| `npm test` | Unit tests, then integration tests |
| `npm run test:unit` | Unit tests (Mocha, plain Node) |
| `npm run test:integration` | Integration tests in a downloaded copy of VS Code |
| `npm run package` | Build a `.vsix` |
| `npm run publish:ovsx` | Package and publish to Open VSX (needs `OVSX_PAT`) |
| `npm run generate-config` | Regenerate the settings in `package.json` and `schemas/obfuscatorrc.schema.json` from javascript-obfuscator's options. Run it after upgrading the library |

### Tests

- **Unit tests** (`test/unit/`) cover the modules that don't import `vscode`: options and presets, output paths, the
  per-file prefix, TypeScript transpiling, HTML script replacement, source maps, and that obfuscated code still behaves
  the same under every preset.
- **Integration tests** (`test/integration/`) run inside VS Code against a copy of `test/fixtures/workspace`: every
  command, overwrite prompts, the preview, folder runs, `.obfuscatorrc.json`, and the settings. The first run downloads
  VS Code into `.vscode-test/` and opens a test window. Set `VSCODE_TEST_VERSION=1.95.0` to test the oldest supported
  version. Dialogs are stubbed, since tests can't click them.
- Tests are bundled by `scripts/build-tests.mjs` into `out/test/`, which is left out of the package.

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint and both test suites on Linux, macOS and Windows, plus
VS Code 1.95 on Linux, and uploads the `.vsix` as a build artifact.

### Trying it in another project

- **While developing:** press **Ctrl+F5** (Run Without Debugging). In the **[Extension Development Host]** window that
  opens, use **File → Open Folder…** to open the other project. That window remembers the folder for next time. After
  code changes, press **Cmd/Ctrl+R** in it to reload.
- **As an installed extension:** run `npm run package`, then **Extensions → … → Install from VSIX**, or
  `code --install-extension js-obfuscator-pro-1.2.0.vsix`. Reinstall after every change.

### Troubleshooting

**"Extension host did not start in 10 seconds" when pressing F5.** On some machines the debugger connects to
`localhost` over IPv6 (`::1`) while the waiting extension host only listens on IPv4, so it never attaches. Use **Ctrl+F5**
(Run Without Debugging) instead, or update VS Code or install the **JavaScript Debugger (Nightly)** extension to keep
breakpoints.

## Packaging

```bash
npm run package
```

This produces a `.vsix` you can install via **Extensions → … → Install from VSIX**.

## Publishing

Pushing a tag that matches `package.json`'s version (`v1.0.1` for version `1.0.1`) runs `.github/workflows/release.yml`.
It tests and packages the extension, attaches the `.vsix` to a GitHub release, and publishes it to each registry whose
token is set as a repository secret. Without the secrets the publish steps are skipped, so you can still upload the
`.vsix` by hand.

**Open VSX** (used by VSCodium, Cursor, Gitpod and other VS Code forks), one-time setup:

1. Sign in at [open-vsx.org](https://open-vsx.org) with GitHub, link an Eclipse account and sign the publisher agreement.
2. Create an access token in your Open VSX settings.
3. Create the namespace matching the `publisher` field: `npx ovsx create-namespace rsandoval1206 -p <token>`.
4. Add the token as the `OVSX_PAT` repository secret, or publish from your machine with `OVSX_PAT=<token> npm run publish:ovsx`.

**VS Code Marketplace:** upload the `.vsix` at
[marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage), or add a Marketplace personal access
token as the `VSCE_PAT` secret to let the release workflow publish.

## Credits

Obfuscation is performed by [javascript-obfuscator](https://github.com/javascript-obfuscator/javascript-obfuscator)
(BSD-2-Clause). The output syntax check uses [Acorn](https://github.com/acornjs/acorn) (MIT).
