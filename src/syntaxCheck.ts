import { parse } from 'acorn';
import { findInlineScripts } from './html';

// Kept free of `vscode` imports so it can be unit tested outside the extension host.

export interface SyntaxIssue {
	/** 1-based line and column in the checked file (in the HTML page, for inline scripts). */
	line: number;
	column: number;
	message: string;
	/** 1-based index of the inline `<script>` the error is in, for HTML pages. */
	script?: number;
}

interface AcornError extends SyntaxError {
	pos?: number;
	loc?: { line: number; column: number };
}

/**
 * Parses JavaScript without running it. Code that is valid as a classic script (CommonJS included, so a top-level
 * `return` is allowed) or as an ES module passes. When both fail, the error that got further into the code is reported.
 */
export function checkJavaScript(code: string): SyntaxIssue | undefined {
	const errors: AcornError[] = [];
	for (const sourceType of ['script', 'module'] as const) {
		try {
			parse(code, { ecmaVersion: 'latest', sourceType, allowReturnOutsideFunction: sourceType === 'script' });
			return undefined;
		} catch (err) {
			if (!(err instanceof SyntaxError)) {
				throw err;
			}
			errors.push(err);
		}
	}
	const furthest = errors.reduce((a, b) => ((b.pos ?? 0) > (a.pos ?? 0) ? b : a));
	return {
		line: furthest.loc?.line ?? 1,
		column: (furthest.loc?.column ?? 0) + 1,
		// Acorn ends its messages with " (line:column)", which is reported separately.
		message: furthest.message.replace(/\s*\(\d+:\d+\)$/, ''),
	};
}

/** Checks a JavaScript file, or every inline JavaScript `<script>` of an HTML page; undefined when the syntax is valid. */
export function checkSyntax(code: string, kind: 'javascript' | 'html'): SyntaxIssue | undefined {
	if (kind === 'javascript') {
		return checkJavaScript(code);
	}
	const scripts = findInlineScripts(code);
	for (const [index, script] of scripts.entries()) {
		const issue = checkJavaScript(script.code);
		if (issue) {
			// The script's code starts partway through its first line, so only later lines map one-to-one.
			const startColumn = script.start - code.lastIndexOf('\n', script.start - 1);
			return {
				...issue,
				line: script.line + issue.line - 1,
				column: issue.line === 1 ? startColumn + issue.column - 1 : issue.column,
				script: index + 1,
			};
		}
	}
	return undefined;
}

/** `line 3, column 14: Unexpected token`, with the script number for HTML pages. */
export function formatIssue(issue: SyntaxIssue): string {
	const where = `line ${issue.line}, column ${issue.column}`;
	return `${issue.script ? `inline <script> ${issue.script}, ` : ''}${where}: ${issue.message}`;
}
