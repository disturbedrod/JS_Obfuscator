import { Worker } from 'worker_threads';
import type { ObfuscatorOptions } from './obfuscator';
import type { ObfuscationResult, SourceKind } from './sources';

// Kept free of `vscode` imports so it can be unit tested outside the extension host.

/** What the worker needs to obfuscate one file: a `SourceInput` without the tsconfig cache, which the worker keeps. */
export interface WorkerInput {
	text: string;
	kind: SourceKind;
	fileName: string;
	configSearchDir?: string;
}

export interface WorkerRequest {
	id: number;
	/** Identifies the command run, so the worker reads each tsconfig.json once per run. */
	runId: number;
	input: WorkerInput;
	options: ObfuscatorOptions;
}

export type WorkerResponse = { id: number; result: ObfuscationResult; ms: number } | { id: number; error: string };

/** Matches `vscode.CancellationToken`, without depending on `vscode`. */
export interface CancellationSignal {
	readonly isCancellationRequested: boolean;
	onCancellationRequested(listener: () => unknown): { dispose(): unknown };
}

/** Thrown by {@link ObfuscatorWorker.obfuscate} when the job was cancelled. */
export class ObfuscationCancelled extends Error {
	constructor() {
		super('Obfuscation was cancelled.');
		this.name = 'ObfuscationCancelled';
	}
}

interface Pending {
	request: WorkerRequest;
	resolve: (value: { result: ObfuscationResult; ms: number }) => void;
	reject: (reason: Error) => void;
}

/**
 * Runs obfuscation on a worker thread. Jobs are queued on one thread, started on first use. Cancelling a job
 * terminates the thread, which is the only way to stop the synchronous obfuscator mid-file; other queued jobs are sent
 * again to a fresh thread. The thread is stopped after `idleMs` without work, freeing the memory the libraries use.
 */
export class ObfuscatorWorker {
	private worker: Worker | undefined;
	private readonly pending = new Map<number, Pending>();
	private nextId = 1;
	private idleTimer: NodeJS.Timeout | undefined;

	constructor(
		private readonly script: string,
		private readonly idleMs = 60_000,
	) {}

	obfuscate(runId: number, input: WorkerInput, options: ObfuscatorOptions, token?: CancellationSignal): Promise<{ result: ObfuscationResult; ms: number }> {
		if (token?.isCancellationRequested) {
			return Promise.reject(new ObfuscationCancelled());
		}
		const request: WorkerRequest = { id: this.nextId++, runId, input, options };
		return new Promise((resolve, reject) => {
			const subscription = token?.onCancellationRequested(() => this.cancel(request.id));
			const done = () => subscription?.dispose();
			this.pending.set(request.id, {
				request,
				resolve: (value) => (done(), resolve(value)),
				reject: (reason) => (done(), reject(reason)),
			});
			this.send(request);
		});
	}

	/** Stops the thread; queued jobs fail. */
	dispose(): void {
		this.failAll(new ObfuscationCancelled());
		this.stop();
	}

	private send(request: WorkerRequest): void {
		clearTimeout(this.idleTimer);
		this.idleTimer = undefined;
		this.ensureWorker().postMessage(request);
	}

	private ensureWorker(): Worker {
		if (this.worker) {
			return this.worker;
		}
		const worker = new Worker(this.script);
		// Never keep the extension host (or a test process) alive just for this thread.
		worker.unref();
		worker.on('message', (response: WorkerResponse) => this.settle(response));
		worker.on('error', (err) => {
			if (this.worker === worker) {
				this.worker = undefined;
				this.failAll(new Error(`the obfuscation worker failed: ${err.message}`, { cause: err }));
			}
		});
		worker.on('exit', (code) => {
			// Terminations we started have already cleared `this.worker`.
			if (this.worker === worker) {
				this.worker = undefined;
				this.failAll(new Error(`the obfuscation worker stopped unexpectedly (exit code ${code}).`));
			}
		});
		this.worker = worker;
		return worker;
	}

	private settle(response: WorkerResponse): void {
		const pending = this.pending.get(response.id);
		if (!pending) {
			return;
		}
		this.pending.delete(response.id);
		if ('error' in response) {
			pending.reject(new Error(response.error));
		} else {
			pending.resolve({ result: response.result, ms: response.ms });
		}
		if (this.pending.size === 0) {
			this.idleTimer = setTimeout(() => this.stop(), this.idleMs);
			this.idleTimer.unref();
		}
	}

	private cancel(id: number): void {
		const pending = this.pending.get(id);
		if (!pending) {
			return;
		}
		this.pending.delete(id);
		this.stop();
		pending.reject(new ObfuscationCancelled());
		// Jobs of other commands were queued on the terminated thread; run them on a new one.
		for (const other of this.pending.values()) {
			this.send(other.request);
		}
	}

	private failAll(error: Error): void {
		const all = [...this.pending.values()];
		this.pending.clear();
		for (const pending of all) {
			pending.reject(error);
		}
	}

	private stop(): void {
		clearTimeout(this.idleTimer);
		this.idleTimer = undefined;
		const worker = this.worker;
		this.worker = undefined;
		void worker?.terminate();
	}
}
