import * as assert from 'assert';
import { join } from 'path';
import { buildOptions } from '../../src/obfuscator';
import { CancellationSignal, ObfuscationCancelled, ObfuscatorWorker } from '../../src/obfuscatorWorker';
import { runScripts } from '../helpers';

/** Built by scripts/build-tests.mjs, as the extension's bundle builds out/worker.js. */
const WORKER_SCRIPT = join(__dirname, '..', 'worker.js');

class TestToken implements CancellationSignal {
	isCancellationRequested = false;
	private readonly listeners = new Set<() => unknown>();

	onCancellationRequested(listener: () => unknown) {
		this.listeners.add(listener);
		return { dispose: () => this.listeners.delete(listener) };
	}

	cancel(): void {
		this.isCancellationRequested = true;
		this.listeners.forEach((listener) => listener());
	}
}

/** Several seconds of work with the high preset, so it can be cancelled part-way. */
const SLOW_SOURCE = Array.from(
	{ length: 1500 },
	(_, i) => `function f${i}(a) { var s = 's${i}'; for (var k = 0; k < a; k++) { if (k % 2) { s += k; } else { s += 'x'; } } return s; }`,
).join('\n');
const SLOW_OPTIONS = buildOptions('high', { debugProtection: false, seed: 1 });

describe('obfuscation worker', function () {
	this.timeout(30000);
	let worker: ObfuscatorWorker;

	beforeEach(() => {
		worker = new ObfuscatorWorker(WORKER_SCRIPT);
	});

	afterEach(() => {
		worker.dispose();
	});

	it('obfuscates JavaScript on the worker thread and reports the time taken', async () => {
		const { result, ms } = await worker.obfuscate(1, { text: "var greeting = 'hello';", kind: 'javascript', fileName: 'a.js' }, buildOptions('default', { seed: 1 }));
		assert.ok(!result.code.includes("'hello'"));
		assert.strictEqual(runScripts([result.code], 'greeting'), 'hello');
		assert.ok(ms >= 0);
	});

	it('transpiles TypeScript and keeps source maps', async () => {
		const { result } = await worker.obfuscate(
			1,
			{ text: 'const n: number = 2;\nexport {};', kind: 'typescript', fileName: 'a.ts' },
			buildOptions('default', { seed: 1, sourceMap: true }),
		);
		assert.ok(!result.code.includes(': number'));
		assert.ok(result.map?.mappings);
	});

	it('passes errors back with their message', async () => {
		await assert.rejects(
			worker.obfuscate(1, { text: 'function (', kind: 'javascript', fileName: 'a.js' }, buildOptions('default')),
			(err: Error) => !(err instanceof ObfuscationCancelled) && /line 1: Unexpected token/.test(err.message),
		);
	});

	it('rejects at once when already cancelled', async () => {
		const token = new TestToken();
		token.cancel();
		await assert.rejects(worker.obfuscate(1, { text: 'var a;', kind: 'javascript', fileName: 'a.js' }, buildOptions('default'), token), ObfuscationCancelled);
	});

	it('stops a file part-way when cancelled, and keeps working afterwards', async () => {
		const token = new TestToken();
		const job = worker.obfuscate(1, { text: SLOW_SOURCE, kind: 'javascript', fileName: 'slow.js' }, SLOW_OPTIONS, token);
		await new Promise((resolve) => setTimeout(resolve, 300));
		const cancelledAt = Date.now();
		token.cancel();
		await assert.rejects(job, ObfuscationCancelled);
		assert.ok(Date.now() - cancelledAt < 1000, 'cancelling should not wait for the file to finish');

		const { result } = await worker.obfuscate(1, { text: 'var a = 1;', kind: 'javascript', fileName: 'a.js' }, buildOptions('default', { seed: 1 }));
		assert.strictEqual(runScripts([result.code], 'a'), 1);
	});

	it('runs the other queued jobs when one is cancelled', async () => {
		const token = new TestToken();
		const slow = worker.obfuscate(1, { text: SLOW_SOURCE, kind: 'javascript', fileName: 'slow.js' }, SLOW_OPTIONS, token);
		const queued = worker.obfuscate(2, { text: 'var b = 2;', kind: 'javascript', fileName: 'b.js' }, buildOptions('default', { seed: 1 }));
		await new Promise((resolve) => setTimeout(resolve, 300));
		token.cancel();
		await assert.rejects(slow, ObfuscationCancelled);
		assert.strictEqual(runScripts([(await queued).result.code], 'b'), 2);
	});

	it('fails queued jobs when disposed', async () => {
		const job = worker.obfuscate(1, { text: SLOW_SOURCE, kind: 'javascript', fileName: 'slow.js' }, SLOW_OPTIONS);
		worker.dispose();
		await assert.rejects(job, ObfuscationCancelled);
	});

	it('starts a new thread after the idle one was stopped', async () => {
		const idle = new ObfuscatorWorker(WORKER_SCRIPT, 10);
		try {
			await idle.obfuscate(1, { text: 'var a = 1;', kind: 'javascript', fileName: 'a.js' }, buildOptions('default'));
			await new Promise((resolve) => setTimeout(resolve, 100));
			const { result } = await idle.obfuscate(1, { text: 'var c = 3;', kind: 'javascript', fileName: 'c.js' }, buildOptions('default', { seed: 1 }));
			assert.strictEqual(runScripts([result.code], 'c'), 3);
		} finally {
			idle.dispose();
		}
	});
});
