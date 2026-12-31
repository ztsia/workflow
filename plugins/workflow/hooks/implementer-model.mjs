#!/usr/bin/env node
// PreToolUse command hook on the Agent and Workflow tools: the brief skill's rules for sending an implementer
// (workflow:implementer), enforced. Refused, with everything to add listed at once:
//   - a model other than Haiku without a line `Sonnet because: <clause> — <why>` naming one of the three clauses
//   - a brief that leaves out, or passes on, a decision its kind of unit needs (brief-check.mjs)
// An Agent call carries its brief in the prompt, or names its file. A workflow's agents never reach a hook, only its
// script does, so a script that runs implementers names each brief's file in full, and each is read here.
// Nothing for any other subagent type. Never blocks on its own error: every failure is exit 0 with nothing printed.
import { readFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, isBrief } from './brief-check.mjs';

export const IMPLEMENTER = 'workflow:implementer';
// The three clauses, as the brief skill words them; a line names one by its key words.
export const CLAUSES = Object.freeze([
  ['unknown cause', 'unknown cause to find'],
  ['unfamiliar code', 'large body of unfamiliar code to reason across'],
  ['second miss', 'second miss on the same point'],
]);

const LINE = /^[\s>*-]*Sonnet because:(.*)$/gim;

// True when one `Sonnet because:` line names a clause and, after a dash, why.
export function hasReason(prompt) {
  for (const [, rest] of String(prompt ?? '').matchAll(LINE)) {
    const low = rest.toLowerCase();
    const at = CLAUSES.map(([key]) => low.indexOf(key)).find((i) => i >= 0);
    if (at !== undefined && /[—–-]\s*\S/.test(rest.slice(at))) return true;
  }
  return false;
}

export const denyReason = (model) => `workflow: an implementer runs on Haiku at high (leave model out). To dispatch it on ${model}, the brief needs one line, also on its row of the slice's unit table:
Sonnet because: <clause> — <why, in this unit>
where <clause> is one of: ${CLAUSES.map(([, words]) => words).join(' | ')}. "Long", "repetitive", "tests" and "the example" never qualify: send it on Haiku instead.`;

export const gapsReason = (list) => `workflow: not ready for an implementer.
${list.map(({ file, problems }) => `${file ? `${file}\n` : ''}${problems.map((p) => `- ${p}`).join('\n')}`).join('\n')}
Each one is a decision for you to make now, from the slice's brief and the code; if it is the owner's, take the best answer and record it in the handoff. Don't fill a line just to pass: the implementer builds exactly what it says. Where one doesn't apply, write \`n/a — <why>\`. One already written down can be pointed at (\`Elements: docs/patterns.md, "Rows"\`). Words a person will see go in quotes. The \`brief\` skill, steps 1 to 4, says how.`;

const read = (path, cwd) => { try { return readFileSync(isAbsolute(path) ? path : join(cwd || '.', path), 'utf8'); } catch { return null; } };

// The .md files a text names: whole quoted strings (their paths may hold spaces) and single words.
function mdFiles(text) {
  const out = new Set();
  for (const [, , s] of text.matchAll(/(['"`])((?:(?!\1)[^\n])*?\.md)\1/g)) if (!/\s/.test(s) || (/^(?:[/\\.~$]|[A-Za-z]:[\\/])/.test(s) && !/\.md\s/.test(s))) out.add(s);
  const rest = [...out].reduce((t, s) => t.replaceAll(s, ' '), text);
  for (const [s] of rest.matchAll(/[^\s'"`,;()[\]]+\.md\b/g)) out.add(s);
  return [...out];
}

// The briefs a text names: the files that are one ({ file, text }), and the names that should be but can't be read.
function named(text, cwd) {
  const briefs = [], lost = [];
  for (const file of mdFiles(text)) {
    const body = read(file, cwd);
    if (body !== null) { if (isBrief(body)) briefs.push({ file, text: body }); }
    else if (/\$\{/.test(file) || /^U\d/i.test(basename(file)) || /docs[\\/]plans[\\/]/.test(file)) lost.push(file);
  }
  return { briefs, lost };
}

const gaps = (briefs, lost, opts) => [
  ...lost.map((file) => ({ file, problems: [/\$\{/.test(file) ? "its name is built by the script; write the path in full, so it can be checked" : 'this brief does not exist'] })),
  ...briefs.map(({ file, text }) => ({ file, problems: check(text, opts) })).filter((g) => g.problems.length),
];

function forAgent(tool, cwd) {
  if (tool.subagent_type !== IMPLEMENTER) return [];
  const prompt = String(tool.prompt ?? '');
  const files = isBrief(prompt) ? { briefs: [], lost: [] } : named(prompt, cwd);
  const briefs = files.briefs.length || files.lost.length ? files.briefs : [{ text: prompt }];
  const model = String(tool.model ?? '').trim();
  const reasons = [];
  if (model && !/haiku/i.test(model) && ![prompt, ...briefs.map((b) => b.text)].some(hasReason)) reasons.push(denyReason(model));
  const list = gaps(briefs, files.lost, { cwd, worktree: tool.isolation === 'worktree' });
  if (list.length) reasons.push(gapsReason(list));
  return reasons;
}

function forWorkflow(tool, cwd) {
  const script = tool.script ?? (tool.scriptPath ? read(tool.scriptPath, cwd) : null);
  if (!script || !String(script).includes(IMPLEMENTER)) return [];
  const all = `${script}\n${typeof tool.args === 'string' ? tool.args : JSON.stringify(tool.args ?? '', null, 1)}`;
  const { briefs, lost } = named(all, cwd);
  if (!briefs.length && !lost.length) {
    return [`workflow: this script runs ${IMPLEMENTER} but names no brief. Write each unit's brief to its own file (docs/plans/<slice>/<unit>.md), name every file's full path in the script or its args, and give each agent only "Your brief is <path>. Read all of it first." The \`brief\` skill, step 6, says how.`];
  }
  const reasons = [];
  for (const [opts] of String(script).matchAll(/\{[^{}]*workflow:implementer[^{}]*\}/g)) {
    const model = /\bmodel\s*:\s*['"`]([^'"`]+)['"`]/.exec(opts)?.[1];
    if (model && !/haiku/i.test(model) && !briefs.some((b) => hasReason(b.text))) { reasons.push(denyReason(model)); break; }
  }
  const list = gaps(briefs, lost, { cwd, worktree: /\bisolation\s*:\s*['"`]worktree/.test(script) });
  if (list.length) reasons.push(gapsReason(list));
  return reasons;
}

// The hook's decision for one PreToolUse input: null (let it run) or the deny output.
export function decide(input) {
  const tool = input?.tool_input ?? {};
  const cwd = input?.cwd;
  const reasons = input?.tool_name === 'Workflow' ? forWorkflow(tool, cwd)
    : input?.tool_name === 'Agent' || input?.tool_name === 'Task' ? forAgent(tool, cwd) : [];
  if (!reasons.length) return null;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reasons.join('\n\n') } };
}

function main() {
  try {
    const out = decide(JSON.parse(readFileSync(0, 'utf8') || '{}'));
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  } catch { /* never block on our own error */ }
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
