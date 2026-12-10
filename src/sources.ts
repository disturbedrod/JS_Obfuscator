import { posix as path } from 'path';
import type { ObfuscatorOptions } from './obfuscator';
import { OutputFile, SourceMap, withSourceMap } from './sourceMap';

// Kept free of `vscode` imports so it can be unit tested outside the extension host, and free of TypeScript and
// javascript-obfuscator, so the extension bundle can use it without loading them. src/pipeline.ts does the obfuscating.

export type SourceKind = 'javascript' | 'typescript' | 'html';

/** Files a folder run picks up. Declaration files (`.d.ts`) match too and are filtered by {@link sourceKindFromPath}. */
export const SOURCE_GLOB = '**/*.{js,mjs,cjs,ts,mts,cts,html,htm}';

const KIND_BY_EXTENSION: Record<string, SourceKind> = {
	'.js': 'javascript',
	'.mjs': 'javascript',
	'.cjs': 'javascript',
	'.ts': 'typescript',
	'.mts': 'typescript',
	'.cts': 'typescript',
	'.html': 'html',
	'.htm': 'html',
};

/** `.d.ts`, `.d.mts` and `.d.cts` contain only types, so there is nothing to obfuscate. */
export function isDeclarationFile(file: string): boolean {
	return /\.d\.[cm]?ts$/i.test(file);
}

export function sourceKindFromPath(file: string): SourceKind | undefined {
	return isDeclarationFile(file) ? undefined : KIND_BY_EXTENSION[path.extname(file).toLowerCase()];
}

/** Kind for an editor's language; `file` rules out declaration files. */
export function sourceKindFromLanguage(languageId: string, file: string): SourceKind | undefined {
	if (languageId === 'javascript' || languageId === 'html') {
		return languageId;
	}
	return languageId === 'typescript' && !isDeclarationFile(file) ? 'typescript' : undefined;
}

export interface ObfuscationResult {
	code: string;
	/** Present when the `sourceMap` option is on, except for HTML. */
	map?: SourceMap;
}

/** The files to write when `result` is saved at `outputPath`: the code, plus a `.map` file for separate source maps. */
export function outputFiles(result: ObfuscationResult, outputPath: string, sourcePath: string | undefined, options: ObfuscatorOptions): OutputFile[] {
	return withSourceMap(result.code, result.map, outputPath, sourcePath, {
		mode: options.sourceMapMode === 'inline' ? 'inline' : 'separate',
		baseUrl: options.sourceMapBaseUrl ?? '',
		includeSources: options.sourceMapSourcesMode !== 'sources',
	});
}
