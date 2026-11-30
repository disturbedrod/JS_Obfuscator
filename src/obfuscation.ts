import * as nodePath from 'path';
import type { CompilerOptions } from 'typescript';
import * as vscode from 'vscode';
import { OptionsResolver } from './config';
import type { ObfuscatorOptions } from './obfuscator';
import { ObfuscationResult, SourceKind, obfuscateSource, outputFiles, sourceKindFromLanguage } from './pipeline';
import { RunStats, measure } from './report';
import { SyntaxIssue, checkSyntax } from './syntaxCheck';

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

/** JavaScript, TypeScript (not declaration files) or HTML; undefined for anything we can't obfuscate. */
export function documentKind(document: vscode.TextDocument): SourceKind | undefined {
	return sourceKindFromLanguage(document.languageId, document.uri.path);
}

/** One command run. Create one per run so `.obfuscatorrc.json` and `tsconfig.json` files are read once each. */
export class ObfuscationRun {
	private readonly resolver = new OptionsResolver();
	private readonly tsConfigCache = new Map<string, CompilerOptions>();

	/** `filePrefix` is appended to the resolved `identifiersPrefix`; folder runs pass one per file. */
	async obfuscate(source: vscode.Uri, text: string, kind: SourceKind, filePrefix?: string): Promise<Obfuscated> {
		const resolved = await this.resolver.resolve(source);
		const options = filePrefix ? { ...resolved, identifiersPrefix: `${resolved.identifiersPrefix ?? ''}${filePrefix}` } : resolved;
		const started = performance.now();
		const result = obfuscateSource(
			{
				text,
				kind,
				fileName: source.path,
				configSearchDir: source.scheme === 'file' ? nodePath.dirname(source.fsPath) : undefined,
				tsConfigCache: this.tsConfigCache,
			},
			options,
		);
		return { source, kind, result, options, stats: measure(text, result.code, performance.now() - started) };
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
