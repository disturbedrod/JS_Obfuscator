import { posix as path } from 'path';
import * as JavaScriptObfuscator from 'javascript-obfuscator';
import type { CompilerOptions } from 'typescript';
import { replaceInlineScripts } from './html';
import { buildOptions, type ObfuscatorOptions } from './obfuscator';
import { SourceMap, chainSourceMaps, stripSourceMapComment } from './sourceMap';
import type { ObfuscationResult, SourceKind } from './sources';
import { transpileTypeScript } from './typescript';

// Kept free of `vscode` imports so it can be unit tested outside the extension host. Loads TypeScript and
// javascript-obfuscator, so in the extension only the worker (src/worker.ts) imports it.

export * from './sources';

export interface SourceInput {
	text: string;
	kind: SourceKind;
	/** File name or path; its extension picks the TypeScript module format. */
	fileName: string;
	/** File system folder to search for `tsconfig.json` from; undefined for unsaved documents. */
	configSearchDir?: string;
	/** Shared across a command run so each `tsconfig.json` is read once. */
	tsConfigCache?: Map<string, CompilerOptions>;
}

/**
 * Obfuscates JavaScript, TypeScript (transpiled first) or the inline scripts of an HTML page.
 * The source map, if any, is returned unattached; {@link outputFiles} adds it once the output path is known.
 */
export function obfuscateSource(input: SourceInput, options: ObfuscatorOptions): ObfuscationResult {
	// HTML scripts would each need their own map, so HTML gets none.
	const sourceMap = options.sourceMap === true && input.kind !== 'html';
	// The map comment and `sources` are written by outputFiles, so the library's own settings for them are overridden.
	// inputFileName must still be non-empty: the library rejects an empty one when maps don't embed the sources.
	const libraryOptions: ObfuscatorOptions = {
		...options,
		sourceMap,
		sourceMapMode: 'separate',
		sourceMapFileName: '',
		inputFileName: path.basename(input.fileName) || 'input.js',
	};

	switch (input.kind) {
		case 'javascript':
			return runObfuscator(input.text, libraryOptions);

		case 'typescript': {
			const transpiled = transpileTypeScript({
				source: input.text,
				fileName: input.fileName,
				configSearchDir: input.configSearchDir,
				sourceMap,
				cache: input.tsConfigCache,
			});
			const result = runObfuscator(transpiled.code, libraryOptions);
			return { code: result.code, map: result.map && transpiled.map ? chainSourceMaps(result.map, transpiled.map) : undefined };
		}

		case 'html':
			return {
				code: replaceInlineScripts(input.text, (code, index, count) => {
					// Classic scripts on a page share one global scope, and the obfuscator's helper functions are
					// globals with random short names. A per-script prefix keeps two scripts' helpers from colliding.
					const prefix = count > 1 ? { identifiersPrefix: `${options.identifiersPrefix ?? ''}s${index + 1}` } : {};
					return runObfuscator(code, { ...libraryOptions, ...prefix }).code;
				}),
			};
	}
}

/** Obfuscates plain JavaScript, returning just the code. */
export function obfuscateCode(source: string, options: ObfuscatorOptions = buildOptions('default')): string {
	return JavaScriptObfuscator.obfuscate(source, options).getObfuscatedCode();
}

function runObfuscator(code: string, options: ObfuscatorOptions): ObfuscationResult {
	const result = JavaScriptObfuscator.obfuscate(code, options);
	if (!options.sourceMap) {
		return { code: result.getObfuscatedCode() };
	}
	return { code: stripSourceMapComment(result.getObfuscatedCode()), map: JSON.parse(result.getSourceMap()) as SourceMap };
}
