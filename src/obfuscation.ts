import * as nodePath from 'path';
import * as vscode from 'vscode';
import { OptionsResolver } from './config';
import type { ObfuscatorOptions } from './obfuscator';
import { ObfuscatorWorker } from './obfuscatorWorker';
import { RunStats, measure } from './report';
import { ObfuscationResult, SourceKind, outputFiles, sourceKindFromLanguage } from './sources';
import { SyntaxIssue, checkSyntax } from './syntaxCheck';

export { ObfuscationCancelled } from './obfuscatorWorker';

export interface Obfuscated {
	source: vscode.Uri;
	kind: SourceKind;
	result: ObfuscationResult;
	options: ObfuscatorOptions;
	stats: RunStats;
}

export interface OutputFileUri {
	uri: vscode.Uri;
	text: string;
}

let worker: ObfuscatorWorker | undefined;

/** The shared obfuscation worker thread, bundled next to the extension as out/worker.js. */
function getWorker(): ObfuscatorWorker {
	worker ??= new ObfuscatorWorker(nodePath.join(__dirname, 'worker.js'));
	return worker;
}

/** Stops the worker thread; call on deactivation. */
export function disposeWorker(): void {
	worker?.dispose();
	worker = undefined;
}

/** JavaScript, TypeScript (not declaration files) or HTML; undefined for anything we can't obfuscate. */
export function documentKind(document: vscode.TextDocument): SourceKind | undefined {
	return sourceKindFromLanguage(document.languageId, document.uri.path);
}

let nextRunId = 1;

/** One command run. Create one per run so `.obfuscatorrc.json` and `tsconfig.json` files are read once each. */
export class ObfuscationRun {
	private readonly resolver = new OptionsResolver();
	private readonly id = nextRunId++;

	/**
	 * Obfuscates on the worker thread. `filePrefix` is appended to the resolved `identifiersPrefix`; folder runs pass
	 * one per file. Rejects with `ObfuscationCancelled` if `token` is cancelled, stopping the work mid-file.
	 */
	async obfuscate(source: vscode.Uri, text: string, kind: SourceKind, filePrefix?: string, token?: vscode.CancellationToken): Promise<Obfuscated> {
		const resolved = await this.resolveOptions(source);
		const options = filePrefix ? { ...resolved, identifiersPrefix: `${resolved.identifiersPrefix ?? ''}${filePrefix}` } : resolved;
		const { result, ms } = await getWorker().obfuscate(
			this.id,
			{ text, kind, fileName: source.path, configSearchDir: source.scheme === 'file' ? nodePath.dirname(source.fsPath) : undefined },
			options,
			token,
		);
		return { source, kind, result, options, stats: measure(text, result.code, ms) };
	}

	/** The obfuscator options for a file: preset, settings and the nearest `.obfuscatorrc.json`. */
	resolveOptions(source: vscode.Uri): Promise<ObfuscatorOptions> {
		return this.resolver.resolve(source);
	}

	/**
	 * Obfuscates a fragment of JavaScript (a selection) on the worker thread. Never with a source map: one for a
	 * fragment spliced into a file would point at the wrong place.
	 */
	async obfuscateFragment(text: string, options: ObfuscatorOptions, token?: vscode.CancellationToken): Promise<string> {
		const { result } = await getWorker().obfuscate(this.id, { text, kind: 'javascript', fileName: 'selection.js' }, { ...options, sourceMap: false }, token);
		return result.code;
	}
}

/** Syntax-checks the obfuscated code (each inline script, for HTML); undefined when it parses. */
export function checkObfuscated({ kind, result }: Obfuscated): SyntaxIssue | undefined {
	return checkSyntax(result.code, kind === 'html' ? 'html' : 'javascript');
}

/** The obfuscated file at `output`, plus its `.map` file when separate source maps are on. */
export function outputFilesFor({ source, result, options }: Obfuscated, output: vscode.Uri): OutputFileUri[] {
	const sourcePath = source.scheme === 'untitled' ? undefined : source.path;
	return outputFiles(result, output.path, sourcePath, options).map((file) => ({ uri: output.with({ path: file.path }), text: file.text }));
}

export async function writeOutputFiles(files: OutputFileUri[]): Promise<void> {
	for (const { uri, text } of files) {
		await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(uri, '..'));
		await vscode.workspace.fs.writeFile(uri, Buffer.from(text, 'utf8'));
	}
}
