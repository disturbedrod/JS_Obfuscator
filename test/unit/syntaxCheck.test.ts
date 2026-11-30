import * as assert from 'assert';
import { buildOptions } from '../../src/obfuscator';
import { obfuscateSource } from '../../src/pipeline';
import { checkJavaScript, checkSyntax, formatIssue } from '../../src/syntaxCheck';

describe('syntax check', () => {
	it('accepts classic scripts, CommonJS and ES modules', () => {
		assert.strictEqual(checkJavaScript('var a = 1; with (Math) { a = PI; }'), undefined, 'sloppy-mode script');
		assert.strictEqual(checkJavaScript('if (!module.parent) return;\nmodule.exports = 1;'), undefined, 'top-level return in CommonJS');
		assert.strictEqual(checkJavaScript('import x from "x";\nexport const y = await x;'), undefined, 'module with top-level await');
		assert.strictEqual(checkJavaScript('#!/usr/bin/env node\nconsole.log(1);'), undefined, 'hashbang');
	});

	it('reports the line, column and message of an error', () => {
		const issue = checkJavaScript('var a = 1;\nvar b = ;');
		assert.deepStrictEqual(issue, { line: 2, column: 9, message: 'Unexpected token' });
		assert.strictEqual(formatIssue(issue), 'line 2, column 9: Unexpected token');
	});

	it('reports the error that got further when neither a script nor a module parses', () => {
		// Valid up to the stray `)` only as a module (import), so the module error is the one that helps.
		const issue = checkJavaScript('import a from "a";\nconst b = a);');
		assert.strictEqual(issue?.line, 2);
		assert.strictEqual(issue?.column, 12);
	});

	it('checks each inline script of an HTML page and maps errors to page positions', () => {
		const html = '<html>\n<body>\n<script>var ok = 1;</script>\n  <script>var a = 1;\n  var b = ;</script>\n<script type="text/x-tpl">not js (</script>\n</body></html>';
		const issue = checkSyntax(html, 'html');
		assert.deepStrictEqual(issue, { line: 5, column: 11, message: 'Unexpected token', script: 2 });
		assert.strictEqual(formatIssue(issue), 'inline <script> 2, line 5, column 11: Unexpected token');

		const firstLine = checkSyntax('<p>x</p>\n  <script>var = 1;</script>', 'html');
		assert.deepStrictEqual(firstLine, { line: 2, column: 15, message: 'Unexpected token', script: 1 });
	});

	it('passes valid HTML pages and pages without scripts', () => {
		assert.strictEqual(checkSyntax('<script>var a = 1;</script><script src="x.js"></script>', 'html'), undefined);
		assert.strictEqual(checkSyntax('<p>no scripts</p>', 'html'), undefined);
	});

	it('passes obfuscated output from every preset', () => {
		const text = 'function greet(name) { return `Hi ${name}`; }\nvar out = greet("there");';
		for (const preset of ['default', 'low', 'medium', 'high'] as const) {
			const { code } = obfuscateSource({ text, kind: 'javascript', fileName: 'a.js' }, buildOptions(preset, { seed: 1 }));
			assert.strictEqual(checkSyntax(code, 'javascript'), undefined, preset);
		}
	});
});
