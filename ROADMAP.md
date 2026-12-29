# Roadmap

What has been built, what is waiting to be released, and what comes next. [CHANGELOG.md](CHANGELOG.md) records the
user-facing changes of each release; this file tracks the plan. When an item is done, tick it here, move it to
**Done**, and add it to an "Unreleased" section at the top of the CHANGELOG (create it if needed). Rename that
section to the version number when you release.

_Last updated: 2026-12-28._

## Status

- **Latest release:** 1.2.0 (2026-12-09): A3 (javascript-obfuscator 5.12.0), B2 (Node.js debug protection) and B3
  (obfuscation on a worker thread, with Cancel that stops a file part-way).
- **Earlier releases:** 1.1.5 (2026-11-29): C2 (run report) and C3 (syntax check of the output, **Check Obfuscated
  Output** command). 1.1.0 (2026-10-22): the javascript-obfuscator 5.9.0 upgrade, per-file prefixes in folder runs,
  tests, ESLint, CI and the release workflow. 1.0.0 (2026-10-02), uploaded to the VS Code Marketplace by hand.
- **Not yet published:** 1.2.7: A4 (javascript-obfuscator 5.12.3).
- **Verified locally:** typecheck, lint, 69 unit tests, and 22 integration tests on VS Code 1.150 and 1.95.

## Done

### Phases 1–4 (up to 1.0.0)

- [x] **Phase 1:** obfuscate the current file into a new file, every file in a folder or workspace, or a selection;
  Explorer context menu; **Obfuscate File As…**
- [x] **Phase 2:** presets, `jsObfuscator.options.*` settings, output suffix and folder, exclude globs, per-folder
  `.obfuscatorrc.json` with a schema, preset quick pick
- [x] **Phase 3:** TypeScript and inline HTML `<script>` support, diff preview, preset in the status bar, source maps
- [x] **Phase 4:** Marketplace metadata (publisher, license, icon, repository links), unit and integration tests,
  ESLint, GitHub Actions CI, release workflow

### 1.1.0 (released 2026-10-22)

- [x] **A1:** javascript-obfuscator 5.8.0 → 5.9.0, which includes the 5.8.1 fixes for `controlFlowFlattening` and
  `transformObjectKeys`. The regenerated settings and schema did not change.
- [x] **A2:** `@types/vscode` 1.140
- [x] **B1:** folder runs give each file its own `identifiersPrefix` part (`filePrefix()` in `src/obfuscator.ts`), so
  separately obfuscated scripts on one page can't collide on helper names. Setting `jsObfuscator.output.uniquePrefixes`.
- [x] **D1:** unit tests (`test/unit/`, Mocha)
- [x] **D2:** integration tests in VS Code (`test/integration/`, `@vscode/test-cli`), on the latest VS Code and 1.95
- [x] **D3:** ESLint flat config, CI on Linux, macOS and Windows (`.github/workflows/ci.yml`)
- [x] **D4:** release workflow for GitHub releases, Open VSX and the Marketplace (`.github/workflows/release.yml`),
  `npm run publish:ovsx`

### 1.1.5 (released 2026-11-29)

- [x] **C2: run report.** Size before and after, growth ratio and time: per file and in total in the log for folder
  runs, and in the notification for single files (`src/report.ts`).
- [x] **C3: check the output.** The output of file and folder runs is parsed with Acorn (each inline script for HTML)
  and syntax errors are reported with their position (`src/syntaxCheck.ts`, setting `jsObfuscator.output.checkSyntax`).
  Command **Check Obfuscated Output** for files and folders (`src/checkOutput.ts`). Adds Acorn as a dependency.

### 1.2.0 (released 2026-12-09)

- [x] **A3:** javascript-obfuscator 5.9.0 → 5.12.0: fixes helper code turning strict mode off, several
  `controlFlowFlattening` bugs and template-literal conversion. Needs Node.js 20, which VS Code 1.95 already has. The
  regenerated settings and schema did not change.
- [x] **B2: debug protection under Node.js.** With `target` set to `node`, `buildOptions` sets
  `debugProtectionInterval` to 0 unless an override layer (settings or `.obfuscatorrc.json`) sets it, so scripts
  obfuscated with the `high` preset exit. Unit tests include running the output in a Node.js child process.
- [x] **B3: keep VS Code responsive.** Obfuscation runs on a `worker_threads` thread (`src/worker.ts`, bundled to
  `out/worker.js`; client in `src/obfuscatorWorker.ts`). Cancel terminates the thread to stop a file mid-way; other
  queued jobs move to a new thread; the thread stops after 60 s idle. Every command (file, preview, selection, folder)
  is cancellable. The extension bundle no longer loads TypeScript or javascript-obfuscator (6.5 MB → 0.33 MB): light
  helpers moved to `src/sources.ts`, and the option names used to check `.obfuscatorrc.json` are generated into
  `src/knownOptions.ts`.

### 1.2.7 (not yet published)

- [x] **A4:** javascript-obfuscator 5.12.0 → 5.12.3: fixes for `disableConsoleOutput`, `controlFlowFlattening`,
  `transformObjectKeys` and dynamic `import()` options, and faster obfuscation. The regenerated settings and schema
  did not change.

## Next steps

### 1. Release setup (left over from 1.1.0)

1.2.0 is released. Before the next release:

- [ ] Check that the CI workflow passes on GitHub on all three operating systems
- [ ] Open VSX one-time setup: sign in at open-vsx.org, sign the publisher agreement, create a token, run
  `npx ovsx create-namespace rsandoval1206 -p <token>`, and add the token as the `OVSX_PAT` repository secret
  (see README → Publishing)
- [ ] Optional: add a Marketplace token as the `VSCE_PAT` secret. Without it, keep uploading the `.vsix` by hand.
- [ ] For each release: date the CHANGELOG heading, merge to `main`, then push the tag `vX.Y.Z`. The release workflow
  does the rest. Or upload the `.vsix` from `npm run package` to the Marketplace by hand.

### 2. Fixes

None open.

### 3. Small, high-value features

- [ ] **C3b: run the output once (Node targets).** Optional follow-up to C3: run the obfuscated file once in a child
  process to catch runtime breakage. Runs the user's code, so it must be opt-in.
- [ ] **C5: more settings.** Add settings for useful options that are only in `.obfuscatorrc.json` today: `domainLock`,
  `domainLockRedirectUrl`, `seed`, `identifiersPrefix`, `stringArrayWrappersCount`, `stringArrayWrappersType`,
  `renameProperties`, `forceTransformStrings`, `ignoreImports`, `simplify`. Edit `SETTINGS` in
  `scripts/generate-config.mjs`, then run `npm run generate-config`.

### 4. Larger features

- [ ] **C1: obfuscate on save.** Opt-in `jsObfuscator.onSave` with globs. On save, rewrite the output file; never
  touch the original.
- [ ] **C4: clean the output folder.** A command that deletes files in `obfuscated/` whose source no longer exists,
  after a confirmation listing them. Today stale files stay until you delete the folder.
- [ ] **C6: named custom presets.** Defined in settings or `.obfuscatorrc.json`, shown in the preset quick pick and the
  status bar.
- [ ] **C8: wider selection support.** Obfuscate selections in TypeScript (transpile the fragment first) and inside an
  HTML `<script>`.

### 5. Optional

- [ ] **C9: more file types.** JSX and TSX (`javascriptreact` and `typescriptreact`), and inline scripts in `.vue` and
  `.svelte` files.
- [ ] **C7: compare presets.** A view that obfuscates the current file with each preset side by side, showing size,
  time and a sample of the output.
- [ ] **C10: Pro API (opt-in).** javascript-obfuscator's `obfuscatePro` (VM obfuscation), custom presets and
  `getProQuota()`. The token goes in VS Code SecretStorage. It sends code to a server, so it stays off by default and is
  clearly labelled.

## Deferred dependency upgrades

Each one is a major version. Upgrade them one at a time, with the full test suite.

| Package | Current | Latest | Risk |
| --- | --- | --- | --- |
| `typescript` | 5.9 | 7.x | TypeScript 7 is the native port; `transpileModule` (used in `src/typescript.ts`) may not be available in the same form |
| `parse5` | 7.3 | 8.x | API changes may affect `src/html.ts` |
| `@vscode/vsce` | 3.9 | 4.x | Check the changelog before packaging with it |
| `@types/node` | 20 | 26 | Keep on 20 to match esbuild's `--target=node20` |

## Known issues

- Folder runs never delete stale files from the output folder (see C4).
- `npm audit` reports dev-only warnings in `@vscode/test-cli`'s own dependencies. They don't ship in the extension,
  and the fix needs `npm audit fix --force`.
- On some Macs, F5 can't attach the debugger (IPv6 `localhost`); use Ctrl+F5. See README → Troubleshooting.
