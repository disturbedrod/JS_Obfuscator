import * as assert from 'assert';
import { formatBytes, formatDuration, formatRatio, formatStats, measure, totalStats } from '../../src/report';

describe('run report', () => {
	it('measures UTF-8 bytes, not characters', () => {
		assert.deepStrictEqual(measure('é', 'abc', 5), { inputBytes: 2, outputBytes: 3, ms: 5 });
	});

	it('adds up the files of a run', () => {
		assert.deepStrictEqual(
			totalStats([
				{ inputBytes: 10, outputBytes: 70, ms: 3 },
				{ inputBytes: 30, outputBytes: 90, ms: 4 },
			]),
			{ inputBytes: 40, outputBytes: 160, ms: 7 },
		);
		assert.deepStrictEqual(totalStats([]), { inputBytes: 0, outputBytes: 0, ms: 0 });
	});

	it('formats sizes', () => {
		assert.strictEqual(formatBytes(0), '0 B');
		assert.strictEqual(formatBytes(1023), '1023 B');
		assert.strictEqual(formatBytes(1024), '1.0 KB');
		assert.strictEqual(formatBytes(1536), '1.5 KB');
		assert.strictEqual(formatBytes(200 * 1024), '200 KB');
		assert.strictEqual(formatBytes(3.4 * 1024 * 1024), '3.4 MB');
	});

	it('formats durations', () => {
		assert.strictEqual(formatDuration(0.4), '0 ms');
		assert.strictEqual(formatDuration(250.6), '251 ms');
		assert.strictEqual(formatDuration(1400), '1.4 s');
	});

	it('formats the growth ratio, and leaves it out for empty input', () => {
		assert.strictEqual(formatRatio({ inputBytes: 100, outputBytes: 700, ms: 0 }), '7.0×');
		assert.strictEqual(formatRatio({ inputBytes: 0, outputBytes: 50, ms: 0 }), 'n/a');
	});

	it('formats a whole report line', () => {
		assert.strictEqual(formatStats({ inputBytes: 1229, outputBytes: 8602, ms: 120 }), '1.2 KB → 8.4 KB (7.0×) in 120 ms');
	});
});
