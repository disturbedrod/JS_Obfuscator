import * as vscode from 'vscode';
import { getOutputSettings } from './config';
import { combineGlobs } from './obfuscateFolder';
import { sourceKindFromPath } from './pipeline';
import { SyntaxIssue, checkSyntax, formatIssue } from './syntaxCheck';
import { displayName, errorMessage, readSource } from './util';

/** Files the check picks up in a folder: JavaScript and HTML, the kinds obfuscation writes. */
const OUTPUT_GLOB = '**/*.{js,mjs,cjs,html,htm}';

type CheckKind = 'javascript' | 'html';

interface Target {
	uri: vscode.Uri;
	kind: CheckKind;
}

/**
 * Syntax-checks JavaScript files and the inline scripts of HTML pages without running them: the files passed by a menu
 * (folders are searched), or the active editor from the Command Palette. Meant for obfuscated output, but works on any file.
 */
export async function checkOutput(log: vscode.OutputChannel, uri?: vscode.Uri, uris?: vscode.Uri[]): Promise<void> {
	let targets: Target[];
	try {
		targets = await resolveTargets(uri, uris);
	} catch (err) {
		vscode.window.showErrorMessage(`JS Obfuscator Pro: ${errorMessage(err)}`);
		return;
	}
	if (targets.length === 0) {
		vscode.window.showInformationMessage('JS Obfuscator Pro: no JavaScript or HTML files to check. Check the obfuscated .js file rather than the TypeScript source.');
		return;
	}

	const problems: { target: Target; issue?: SyntaxIssue; error?: string }[] = [];
	for (const target of targets) {
		try {
			const issue = checkSyntax(await readSource(target.uri), target.kind);
			if (issue) {
				problems.push({ target, issue });
			}
		} catch (err) {
			problems.push({ target, error: errorMessage(err) });
		}
	}

	if (targets.length === 1) {
		const [problem] = problems;
		if (!problem) {
			vscode.window.showInformationMessage(`JS Obfuscator Pro: ${displayName(targets[0].uri)} has no syntax errors.`);
		} else if (problem.error) {
			vscode.window.showErrorMessage(`JS Obfuscator Pro: could not check ${displayName(problem.target.uri)}: ${problem.error}`);
		} else {
			const goTo = 'Go to Error';
			const action = await vscode.window.showWarningMessage(
				`JS Obfuscator Pro: ${displayName(problem.target.uri)} has a syntax error at ${formatIssue(problem.issue!)}.`,
				goTo,
			);
			if (action === goTo) {
				await revealIssue(problem.target.uri, problem.issue!);
			}
		}
		return;
	}

	log.appendLine(`\n[${new Date().toLocaleString()}] Checking the syntax of ${targets.length} file(s)`);
	for (const { target, issue, error } of problems) {
		log.appendLine(`  ${issue ? 'BAD ' : 'FAIL'}  ${displayName(target.uri)}: ${issue ? formatIssue(issue) : error}`);
	}
	const summary = problems.length
		? `${problems.length} of ${targets.length} files have syntax errors or could not be checked.`
		: `all ${targets.length} files have valid syntax.`;
	log.appendLine(`  ${summary[0].toUpperCase()}${summary.slice(1)}`);

	if (problems.length) {
		const showLog = 'Show Log';
		if ((await vscode.window.showWarningMessage(`JS Obfuscator Pro: ${summary}`, showLog)) === showLog) {
			log.show();
		}
	} else {
		vscode.window.showInformationMessage(`JS Obfuscator Pro: ${summary}`);
	}
}

async function resolveTargets(uri: vscode.Uri | undefined, uris: vscode.Uri[] | undefined): Promise<Target[]> {
	if (!uri) {
		const document = vscode.window.activeTextEditor?.document;
		const kind = document && kindOf(document.uri, document.languageId);
		return document && kind ? [{ uri: document.uri, kind }] : [];
	}

	const targets = new Map<string, Target>();
	for (const item of uris?.length ? uris : [uri]) {
		const stat = await vscode.workspace.fs.stat(item);
		if (stat.type & vscode.FileType.Directory) {
			const root = vscode.workspace.getWorkspaceFolder(item)?.uri ?? item;
			const files = await vscode.workspace.findFiles(new vscode.RelativePattern(item, OUTPUT_GLOB), combineGlobs(getOutputSettings(root).exclude));
			for (const file of files) {
				const kind = kindOf(file);
				if (kind) {
					targets.set(file.toString(), { uri: file, kind });
				}
			}
		} else {
			const kind = kindOf(item);
			if (kind) {
				targets.set(item.toString(), { uri: item, kind });
			}
		}
	}
	return [...targets.values()].sort((a, b) => a.uri.path.localeCompare(b.uri.path));
}

/** JavaScript or HTML by extension, or by language for unsaved documents. TypeScript isn't checked: its output is. */
function kindOf(uri: vscode.Uri, languageId?: string): CheckKind | undefined {
	if (uri.scheme === 'untitled' && languageId) {
		return languageId === 'javascript' || languageId === 'html' ? languageId : undefined;
	}
	const kind = sourceKindFromPath(uri.path);
	return kind === 'javascript' || kind === 'html' ? kind : undefined;
}

async function revealIssue(uri: vscode.Uri, issue: SyntaxIssue): Promise<void> {
	const position = new vscode.Position(issue.line - 1, issue.column - 1);
	await vscode.window.showTextDocument(uri, { selection: new vscode.Range(position, position) });
}
