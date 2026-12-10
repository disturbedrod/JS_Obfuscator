import { parentPort } from 'worker_threads';
import type { CompilerOptions } from 'typescript';
import { obfuscateSource } from './pipeline';
import type { WorkerRequest, WorkerResponse } from './obfuscatorWorker';

// Worker thread entry point, bundled to out/worker.js. Obfuscation is CPU-bound and synchronous, so it runs here rather
// than on the extension host, which stays responsive; cancelling terminates this thread (see src/obfuscatorWorker.ts).

// Compiler options per tsconfig.json, kept for one command run (`runId`) so each config is read once per run, but
// edits to a tsconfig.json are picked up by the next run.
let cache = { runId: -1, tsConfigs: new Map<string, CompilerOptions>() };

parentPort!.on('message', ({ id, runId, input, options }: WorkerRequest) => {
	let response: WorkerResponse;
	try {
		if (runId !== cache.runId) {
			cache = { runId, tsConfigs: new Map() };
		}
		const started = performance.now();
		const result = obfuscateSource({ ...input, tsConfigCache: cache.tsConfigs }, options);
		response = { id, result, ms: performance.now() - started };
	} catch (err) {
		response = { id, error: err instanceof Error ? err.message : String(err) };
	}
	parentPort!.postMessage(response);
});
