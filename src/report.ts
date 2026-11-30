// Kept free of `vscode` imports so it can be unit tested outside the extension host.

/** Size and time of one obfuscation, or the totals of a run. */
export interface RunStats {
	/** UTF-8 bytes of the source text. */
	inputBytes: number;
	/** UTF-8 bytes of the obfuscated code, without any source map. */
	outputBytes: number;
	/** Milliseconds spent obfuscating (transpiling TypeScript included). */
	ms: number;
}

export function measure(input: string, output: string, ms: number): RunStats {
	return { inputBytes: Buffer.byteLength(input, 'utf8'), outputBytes: Buffer.byteLength(output, 'utf8'), ms };
}

export function totalStats(stats: RunStats[]): RunStats {
	return stats.reduce(
		(total, s) => ({ inputBytes: total.inputBytes + s.inputBytes, outputBytes: total.outputBytes + s.outputBytes, ms: total.ms + s.ms }),
		{ inputBytes: 0, outputBytes: 0, ms: 0 },
	);
}

/** `812 B`, `1.2 KB`, `3.4 MB` (powers of 1024). */
export function formatBytes(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	const units = ['KB', 'MB', 'GB'];
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** `250 ms`, `1.4 s`. */
export function formatDuration(ms: number): string {
	return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Output size as a multiple of the input size, such as `7.0×`; `n/a` for an empty input. */
export function formatRatio({ inputBytes, outputBytes }: RunStats): string {
	return inputBytes === 0 ? 'n/a' : `${(outputBytes / inputBytes).toFixed(1)}×`;
}

/** `1.2 KB → 8.4 KB (7.0×) in 120 ms` */
export function formatStats(stats: RunStats): string {
	return `${formatBytes(stats.inputBytes)} → ${formatBytes(stats.outputBytes)} (${formatRatio(stats)}) in ${formatDuration(stats.ms)}`;
}
