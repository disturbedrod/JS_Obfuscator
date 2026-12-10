import * as vscode from 'vscode';
import { ObfuscationCancelled, ObfuscationRun } from './obfuscation';
import type { ObfuscatorOptions } from './obfuscator';
import { errorMessage } from './util';

/**
 * Replaces each non-empty selection with its obfuscated form in a single edit, so one Undo restores it.
 * Each selection is obfuscated as a standalone program, so it must be complete statements.
 */
export async function obfuscateSelection(): Promise<void> {
	const editor = vscode.window.activeTextEditor;
	if (!editor || editor.document.languageId !== 'javascript') {
		vscode.window.showWarningMessage('JS Obfuscator Pro: select code in a JavaScript file first.');
		return;
	}

	const selections = editor.selections.filter((selection) => !selection.isEmpty);
	if (selections.length === 0) {
		vscode.window.showInformationMessage('JS Obfuscator Pro: select the code to obfuscate first.');
		return;
	}

	const run = new ObfuscationRun();
	let options: ObfuscatorOptions;
	try {
		options = await run.resolveOptions(editor.document.uri);
	} catch (err) {
		vscode.window.showErrorMessage(`JS Obfuscator Pro: ${errorMessage(err)}`);
		return;
	}

	// Obfuscation runs on a worker thread, so the document can change meanwhile; the ranges would then be stale.
	const version = editor.document.version;
	let replacements: { range: vscode.Range; text: string }[];
	try {
		// Obfuscate everything before editing, so a failure in one selection leaves the document untouched.
		replacements = await vscode.window.withProgress(
			{ location: vscode.ProgressLocation.Notification, title: 'Obfuscating the selection…', cancellable: true },
			async (_progress, token) => {
				const texts = selections.map((range) => editor.document.getText(range));
				const results: { range: vscode.Range; text: string }[] = [];
				for (const [index, range] of selections.entries()) {
					results.push({ range, text: await run.obfuscateFragment(texts[index], options, token) });
				}
				return results;
			},
		);
	} catch (err) {
		if (err instanceof ObfuscationCancelled) {
			return;
		}
		vscode.window.showErrorMessage(
			`JS Obfuscator Pro: could not obfuscate the selection: ${errorMessage(err)}. ` +
				'Select complete statements (for example whole functions), not part of an expression.',
		);
		return;
	}

	const applied = editor.document.version === version && !editor.document.isClosed && await editor.edit((builder) => {
		for (const { range, text } of replacements) {
			builder.replace(range, text);
		}
	});
	if (!applied) {
		vscode.window.showErrorMessage('JS Obfuscator Pro: the document changed while obfuscating; nothing was replaced.');
	}
}
