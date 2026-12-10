import * as assert from 'assert';
import { spawnSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
	KNOWN_OPTIONS,
	PRESET_NAMES,
	buildOptions,
	filePrefix,
	getMirroredOutputPath,
	getOutputExtension,
	getOutputPath,
	hasOutputSuffix,
	isInOutputFolder,
	isPresetName,
	toPresetName,
} from '../../src/obfuscator';
import * as JavaScriptObfuscator from 'javascript-obfuscator';
import { obfuscateCode } from '../../src/pipeline';
import { runScripts } from '../helpers';

describe('obfuscator', () => {
	describe('buildOptions', () => {
		it('starts from the preset with the advertisement turned off', () => {
			const options = buildOptions('default');
			assert.strictEqual(options.optionsPreset, 'default');
			assert.strictEqual(options.advertisement, false);
			assert.deepStrictEqual(options.stringArrayEncoding, ['base64']);
			assert.strictEqual(options.stringArrayThreshold, 1);
		});

		it('applies override layers in order, later ones winning', () => {
			const options = buildOptions('low', { compact: false, seed: 1 }, { compact: true });
			assert.strictEqual(options.optionsPreset, 'low-obfuscation');
			assert.strictEqual(options.compact, true);
			assert.strictEqual(options.seed, 1);
		});

		it('ignores optionsPreset in overrides; the preset picks it', () => {
			assert.strictEqual(buildOptions('high', { optionsPreset: 'low-obfuscation' }).optionsPreset, 'high-obfuscation');
		});

		it('turns the debug protection interval off for Node targets', () => {
			const options = buildOptions('high', { target: 'node' });
			assert.strictEqual(options.debugProtectionInterval, 0);
			assert.strictEqual(options.debugProtection, undefined, 'debugProtection itself is left to the preset');
		});

		it('leaves the debug protection interval to the preset for other targets', () => {
			for (const target of [undefined, 'browser', 'browser-no-eval', 'service-worker'] as const) {
				assert.strictEqual(buildOptions('high', target ? { target } : {}).debugProtectionInterval, undefined, String(target));
			}
		});

		it('keeps a debug protection interval set in any override layer, even for Node targets', () => {
			assert.strictEqual(buildOptions('high', { debugProtectionInterval: 2000 }, { target: 'node' }).debugProtectionInterval, 2000);
			assert.strictEqual(buildOptions('high', { target: 'node', debugProtectionInterval: 4000 }).debugProtectionInterval, 4000);
		});

		it('lets Node.js scripts obfuscated with the high preset exit', function () {
			this.timeout(20000);
			const code = obfuscateCode("process.exitCode = 7;", buildOptions('high', { target: 'node', seed: 1 }));
			const dir = mkdtempSync(join(tmpdir(), 'js-obfuscator-'));
			try {
				const file = join(dir, 'app.js');
				writeFileSync(file, code);
				const run = spawnSync(process.execPath, [file], { timeout: 10000 });
				assert.ifError(run.error);
				assert.strictEqual(run.status, 7);
			} finally {
				rmSync(dir, { recursive: true, force: true });
			}
		});
	});

	describe('preset names', () => {
		it('accepts our names and the library names', () => {
			assert.ok(PRESET_NAMES.every(isPresetName));
			assert.strictEqual(isPresetName('medium-obfuscation'), false);
			assert.strictEqual(toPresetName('medium-obfuscation'), 'medium');
			assert.strictEqual(toPresetName('high'), 'high');
			assert.strictEqual(toPresetName('extreme'), undefined);
			assert.strictEqual(toPresetName(3), undefined);
		});
	});

	it('KNOWN_OPTIONS lists API options but not CLI-only ones', () => {
		assert.ok(KNOWN_OPTIONS.has('stringArray'));
		assert.ok(KNOWN_OPTIONS.has('identifiersPrefix'));
		assert.ok(!KNOWN_OPTIONS.has('config'));
		assert.ok(!KNOWN_OPTIONS.has('exclude'));
	});

	it('KNOWN_OPTIONS matches the installed javascript-obfuscator (run npm run generate-config if not)', () => {
		const library = Object.keys(JavaScriptObfuscator.getOptionsByPreset('default')).filter((name) => name !== 'config' && name !== 'exclude');
		assert.deepStrictEqual([...KNOWN_OPTIONS].sort(), library.sort());
	});

	describe('output paths', () => {
		it('turns TypeScript extensions into JavaScript ones and keeps the rest', () => {
			assert.strictEqual(getOutputExtension('.ts'), '.js');
			assert.strictEqual(getOutputExtension('.MTS'), '.mjs');
			assert.strictEqual(getOutputExtension('.cts'), '.cjs');
			assert.strictEqual(getOutputExtension('.html'), '.html');
			assert.strictEqual(getOutputExtension(''), '.js');
		});

		it('adds the suffix before the extension', () => {
			assert.strictEqual(getOutputPath('/ws/src/app.js'), '/ws/src/app.obfuscated.js');
			assert.strictEqual(getOutputPath('/ws/app.mts', '.min'), '/ws/app.min.mjs');
			assert.strictEqual(getOutputPath('/ws/index.html'), '/ws/index.obfuscated.html');
		});

		it('mirrors files under the output folder, and refuses files outside the root', () => {
			assert.strictEqual(getMirroredOutputPath('/ws', '/ws/src/app.ts'), '/ws/obfuscated/src/app.js');
			assert.strictEqual(getMirroredOutputPath('/ws', '/ws/a.js', 'dist/obf'), '/ws/dist/obf/a.js');
			assert.strictEqual(getMirroredOutputPath('/ws', '/other/a.js'), undefined);
			assert.strictEqual(getMirroredOutputPath('/ws', '/ws'), undefined);
		});

		it('recognises its own output', () => {
			assert.ok(isInOutputFolder('/ws', '/ws/obfuscated/a.js'));
			assert.ok(!isInOutputFolder('/ws', '/ws/obfuscated-not/a.js'));
			assert.ok(hasOutputSuffix('/ws/app.obfuscated.js'));
			assert.ok(hasOutputSuffix('/ws/index.obfuscated.HTML'));
			assert.ok(!hasOutputSuffix('/ws/app.obfuscated.ts'));
			assert.ok(!hasOutputSuffix('/ws/app.js'));
		});
	});

	describe('filePrefix', () => {
		it('is stable, a valid identifier start, and differs between paths', () => {
			assert.strictEqual(filePrefix('src/app.js'), filePrefix('src/app.js'));
			assert.notStrictEqual(filePrefix('src/app.js'), filePrefix('src/app2.js'));
			for (const name of ['a.js', 'src/b.js', 'deep/nested/path/c.ts', '']) {
				assert.match(filePrefix(name), /^f[0-9a-z]+$/);
			}
		});

		it('has no collisions across a few thousand paths', () => {
			const prefixes = new Set(Array.from({ length: 5000 }, (_, i) => filePrefix(`src/module${i}/index.js`)));
			assert.strictEqual(prefixes.size, 5000);
		});
	});

	describe('obfuscateCode', () => {
		const source = `
			var hits = 0;
			function touch() { hits++; return true; }
			var a = false && touch();
			var b = true || touch();
			var c = null ?? 'fallback';
			var words = ['alpha', 'beta'].map(function (w) { return w.toUpperCase(); }).join('-');
			var result = [a, b, c, words, hits].join('|');
		`;

		for (const preset of PRESET_NAMES) {
			it(`keeps behaviour with the ${preset} preset`, () => {
				// Debug protection's timer would keep the test process alive, and `debugger` would pause under a debugger.
				const code = obfuscateCode(source, buildOptions(preset, { debugProtection: false, debugProtectionInterval: 0, seed: 1 }));
				assert.ok(!code.includes("'alpha'"), 'strings should be encoded');
				assert.strictEqual(runScripts([code], 'result'), 'false|true|fallback|ALPHA-BETA|0');
			});
		}

		it('throws on syntax errors', () => {
			assert.throws(() => obfuscateCode('function (', buildOptions('default')));
		});
	});
});
