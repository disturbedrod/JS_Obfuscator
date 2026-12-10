import * as assert from 'assert';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { filePrefix } from '../../src/obfuscator';
import { declaredFunctions, inlineScripts, runScripts } from '../helpers';

// Runs inside VS Code against a copy of test/fixtures/workspace (see .vscode-test.mjs).

const EXTENSION_ID = 'rsandoval1206.js-obfuscator-pro';
const root = (): vscode.Uri => vscode.workspace.workspaceFolders![0].uri;
const file = (relative: string): vscode.Uri => vscode.Uri.joinPath(root(), ...relative.split('/'));
const read = (relative: string): string => fs.readFileSync(file(relative).fsPath, 'utf8');
const exists = (relative: string): boolean => fs.existsSync(file(relative).fsPath);
const remove = (relative: string): void => fs.rmSync(file(relative).fsPath, { recursive: true, force: true });

type Window = typeof vscode.window;
const restores: (() => void)[] = [];

/**
 * Replaces a `vscode.window` function until the end of the test. Test files inside the extension folder get the same
 * `vscode` API object as the extension, so this is what the extension calls; dialogs can't be clicked in tests.
 */
function stubWindow<K extends keyof Window>(name: K, implementation: (...args: unknown[]) => unknown): unknown[][] {
	const calls: unknown[][] = [];
	const target = vscode.window as unknown as Record<string, unknown>;
	const original = target[name];
	target[name] = (...args: unknown[]) => {
		calls.push(args);
		return Promise.resolve(implementation(...args));
	};
	restores.push(() => (target[name] = original));
	return calls;
}

/**
 * Makes progress notifications report Cancel as soon as the command waits on its token, which it does once a file is
 * on the worker thread: the cancel lands mid-file.
 */
function cancelProgress(): void {
	stubWindow('withProgress', (_options, task) => {
		let cancelled = false;
		const token = {
			get isCancellationRequested() {
				return cancelled;
			},
			onCancellationRequested(listener: () => void) {
				const timer = setImmediate(() => ((cancelled = true), listener()));
				return { dispose: () => clearImmediate(timer) };
			},
		};
		return (task as (progress: vscode.Progress<unknown>, token: unknown) => unknown)({ report: () => undefined }, token);
	});
}

async function closeEditors(): Promise<void> {
	await vscode.commands.executeCommand('workbench.action.closeAllEditors');
}

describe('JS Obfuscator Pro extension', () => {
	afterEach(async () => {
		restores.splice(0).reverse().forEach((restore) => restore());
		await closeEditors();
	});

	it('activates and registers every contributed command', async () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension, `${EXTENSION_ID} should be installed`);
		await extension.activate();

		const contributed = (extension.packageJSON as { contributes: { commands: { command: string }[] } }).contributes.commands.map((c) => c.command);
		const registered = new Set(await vscode.commands.getCommands(true));
		for (const command of contributed) {
			assert.ok(registered.has(command), `${command} should be registered`);
		}
	});

	describe('Obfuscate File to New File', () => {
		after(() => ['app.obfuscated.js', 'src/greet.obfuscated.js', 'page.obfuscated.html'].forEach(remove));

		it('writes <name>.obfuscated.js next to a JavaScript file and reports sizes and time', async () => {
			const messages = stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('app.js'));
			assert.match(String(messages[0][0]), /^JS Obfuscator Pro: wrote app\.obfuscated\.js: \d+ B → [\d.]+ (B|KB) \([\d.]+×\) in \d+ ms\.$/);

			const output = read('app.obfuscated.js');
			assert.ok(!output.includes("'Hello'"));
			assert.strictEqual(runScripts([output], 'greeting'), 'Hello from app');
			assert.strictEqual(read('app.js'), "var greeting = ['Hello', 'from', 'app'].join(' ');\n", 'the original is untouched');
		});

		it('asks before overwriting, and keeps the file when declined', async () => {
			const before = read('app.obfuscated.js');
			const prompts = stubWindow('showWarningMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('app.js'));
			assert.strictEqual(prompts.length, 1);
			assert.match(String(prompts[0][0]), /already exists/);
			assert.strictEqual(read('app.obfuscated.js'), before);
		});

		it('overwrites when confirmed', async () => {
			const before = read('app.obfuscated.js');
			stubWindow('showWarningMessage', () => 'Overwrite');
			stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('app.js'));
			assert.notStrictEqual(read('app.obfuscated.js'), before, 'obfuscation is random without a seed');
		});

		it('writes nothing and reports no error when cancelled', async () => {
			cancelProgress();
			const errors = stubWindow('showErrorMessage', () => undefined);
			const messages = stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('custom/pretty.js'));
			assert.deepStrictEqual([errors.length, messages.length], [0, 0]);
			assert.ok(!exists('custom/pretty.obfuscated.js'));
		});

		it('transpiles TypeScript into a .js file', async () => {
			stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('src/greet.ts'));
			assert.strictEqual(runScripts([read('src/greet.obfuscated.js')], 'tsGreeting'), 'Hi TypeScript');
		});

		it('obfuscates the inline scripts of an HTML page and keeps the markup', async () => {
			stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFileToNewFile', file('page.html'));
			const output = read('page.obfuscated.html');
			assert.ok(output.includes('<h1>Fixture page</h1>'));
			assert.ok(!output.includes("'one'"));
			assert.strictEqual(runScripts(inlineScripts(output), 'first + second'), 'onetwo');
		});
	});

	describe('Obfuscate Selection', () => {
		it('replaces the selection in place', async () => {
			const document = await vscode.workspace.openTextDocument({ language: 'javascript', content: "var picked = 'selected text';" });
			const editor = await vscode.window.showTextDocument(document);
			editor.selection = new vscode.Selection(document.positionAt(0), document.positionAt(document.getText().length));

			await vscode.commands.executeCommand('jsObfuscator.obfuscateSelection');
			const text = document.getText();
			assert.ok(!text.includes('selected text'));
			assert.strictEqual(runScripts([text], 'picked'), 'selected text');
		});
	});

	describe('Preview Obfuscation', () => {
		after(() => remove('app.obfuscated.js'));

		it('shows a diff and saves exactly what was previewed', async () => {
			await vscode.commands.executeCommand('jsObfuscator.previewObfuscation', file('app.js'));
			const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
			assert.ok(tab?.input instanceof vscode.TabInputTextDiff, 'a diff editor should be open');
			const previewUri = tab.input.modified;
			assert.strictEqual(previewUri.scheme, 'js-obfuscator-preview');
			const previewed = (await vscode.workspace.openTextDocument(previewUri)).getText();

			remove('app.obfuscated.js');
			stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.savePreview', previewUri);
			assert.strictEqual(read('app.obfuscated.js'), previewed);
		});
	});

	describe('Obfuscate All JavaScript in Folder', () => {
		const settings = () => vscode.workspace.getConfiguration('jsObfuscator');

		afterEach(async () => {
			remove('obfuscated');
			await settings().update('output.uniquePrefixes', undefined, vscode.ConfigurationTarget.Workspace);
		});

		/** Runs the command, confirming the modal; returns the warning (confirmation first) and information messages. */
		async function runFolder(): Promise<{ confirms: unknown[][]; messages: unknown[][] }> {
			const confirms = stubWindow('showWarningMessage', (_message, options) =>
				(options as vscode.MessageOptions | undefined)?.modal ? 'Obfuscate' : undefined,
			);
			const messages = stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFolder');
			return { confirms, messages };
		}

		it('mirrors every source file into obfuscated/ and skips excluded and declaration files', async () => {
			const { confirms, messages } = await runFolder();
			assert.match(String(confirms[0][0]), /^Obfuscate 4 files into obfuscated\/\?$/);
			assert.match(String(messages[0][0]), /^JS Obfuscator Pro: Obfuscated 4 of 4 file\(s\): .+ → .+ \([\d.]+×\) in .+\.$/);

			assert.strictEqual(runScripts([read('obfuscated/app.js')], 'greeting'), 'Hello from app');
			assert.strictEqual(runScripts([read('obfuscated/src/greet.js')], 'tsGreeting'), 'Hi TypeScript');
			assert.strictEqual(runScripts(inlineScripts(read('obfuscated/page.html')), 'first + second'), 'onetwo');
			assert.ok(!exists('obfuscated/node_modules'));
			assert.ok(!exists('obfuscated/src/types.d.js'));
			assert.ok(!exists('obfuscated/src/types.d.ts'));
		});

		it('applies the nearest .obfuscatorrc.json', async () => {
			await runFolder();
			assert.ok(read('obfuscated/custom/pretty.js').split('\n').length > 5, 'compact: false from the config file');
			assert.strictEqual(read('obfuscated/app.js').trim().split('\n').length, 1, 'other files stay compact');
		});

		it('gives each file its own identifiers prefix, so files can share a page', async () => {
			await runFolder();
			const app = read('obfuscated/app.js');
			const greet = read('obfuscated/src/greet.js');
			assert.ok(declaredFunctions(app).every((name) => name.startsWith(`${filePrefix('app.js')}_`)));
			assert.ok(declaredFunctions(greet).every((name) => name.startsWith(`${filePrefix('src/greet.ts')}_`)));
			assert.strictEqual(runScripts([app, greet], 'greeting + " / " + tsGreeting'), 'Hello from app / Hi TypeScript');
		});

		it('leaves the prefix out when jsObfuscator.output.uniquePrefixes is off', async () => {
			await settings().update('output.uniquePrefixes', false, vscode.ConfigurationTarget.Workspace);
			await runFolder();
			assert.ok(declaredFunctions(read('obfuscated/app.js')).every((name) => name.startsWith('_0x')));
		});

		it('stops when cancelled, without writing the file in progress', async () => {
			cancelProgress();
			const { confirms, messages } = await runFolder();
			assert.match(String(confirms.at(-1)?.[0]), /^JS Obfuscator Pro: Obfuscated 0 of 4 file\(s\) \(cancelled\)\.$/);
			assert.strictEqual(messages.length, 0);
			assert.ok(!exists('obfuscated'));

			// The worker thread was stopped by the cancel; the next run starts a new one.
			restores.splice(0).reverse().forEach((restore) => restore());
			await runFolder();
			assert.strictEqual(runScripts([read('obfuscated/app.js')], 'greeting'), 'Hello from app');
		});

		it('does nothing when the confirmation is cancelled', async () => {
			stubWindow('showWarningMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFolder');
			assert.ok(!exists('obfuscated'));
		});
	});

	describe('Check Obfuscated Output', () => {
		before(() => {
			fs.mkdirSync(file('checks').fsPath, { recursive: true });
			fs.writeFileSync(file('checks/good.js').fsPath, 'var ok = 1;\n');
			fs.writeFileSync(file('checks/broken.js').fsPath, 'var a = 1;\nvar b = ;\n');
			fs.writeFileSync(file('checks/page.html').fsPath, '<p>x</p>\n<script>var ok = 1;</script>\n<script>\nvar = 2;\n</script>\n');
		});
		after(() => remove('checks'));

		it('reports a file without errors', async () => {
			const messages = stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.checkOutput', file('checks/good.js'));
			assert.deepStrictEqual(messages.map((m) => m[0]), ['JS Obfuscator Pro: checks/good.js has no syntax errors.']);
		});

		it('reports the position of a syntax error and can go to it', async () => {
			const warnings = stubWindow('showWarningMessage', () => 'Go to Error');
			await vscode.commands.executeCommand('jsObfuscator.checkOutput', file('checks/broken.js'));
			assert.strictEqual(warnings[0][0], 'JS Obfuscator Pro: checks/broken.js has a syntax error at line 2, column 9: Unexpected token.');
			const editor = vscode.window.activeTextEditor;
			assert.strictEqual(editor?.document.uri.toString(), file('checks/broken.js').toString());
			assert.deepStrictEqual([editor.selection.active.line, editor.selection.active.character], [1, 8]);
		});

		it('checks the inline scripts of an HTML page', async () => {
			const warnings = stubWindow('showWarningMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.checkOutput', file('checks/page.html'));
			assert.match(String(warnings[0][0]), /page\.html has a syntax error at inline <script> 2, line 4, column 5: Unexpected token\.$/);
		});

		it('checks every JavaScript and HTML file in a folder', async () => {
			const warnings = stubWindow('showWarningMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.checkOutput', file('checks'));
			assert.strictEqual(warnings[0][0], 'JS Obfuscator Pro: 2 of 3 files have syntax errors or could not be checked.');
		});

		it('passes the output of a folder run', async () => {
			stubWindow('showWarningMessage', (_message, options) => ((options as vscode.MessageOptions | undefined)?.modal ? 'Obfuscate' : undefined));
			const messages = stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.obfuscateFolder', file('src'));
			await vscode.commands.executeCommand('jsObfuscator.checkOutput', file('obfuscated'));
			remove('obfuscated');
			assert.strictEqual(messages.at(-1)?.[0], 'JS Obfuscator Pro: obfuscated/src/greet.js has no syntax errors.');
		});
	});

	describe('configuration commands', () => {
		afterEach(async () => {
			remove('.obfuscatorrc.json');
			await vscode.workspace.getConfiguration('jsObfuscator').update('preset', undefined, vscode.ConfigurationTarget.Workspace);
		});

		it('Select Obfuscation Preset stores the picked preset', async () => {
			stubWindow('showQuickPick', (items) => (items as { name: string }[]).find((item) => item.name === 'medium'));
			stubWindow('showInformationMessage', () => undefined);
			await vscode.commands.executeCommand('jsObfuscator.selectPreset');
			assert.strictEqual(vscode.workspace.getConfiguration('jsObfuscator').get('preset'), 'medium');
		});

		it('Create .obfuscatorrc.json writes a starter file with the current preset', async () => {
			await vscode.workspace.getConfiguration('jsObfuscator').update('preset', 'low', vscode.ConfigurationTarget.Workspace);
			await vscode.commands.executeCommand('jsObfuscator.createConfigFile');
			assert.deepStrictEqual(JSON.parse(read('.obfuscatorrc.json')), { preset: 'low', reservedNames: [], reservedStrings: [] });
		});
	});
});
