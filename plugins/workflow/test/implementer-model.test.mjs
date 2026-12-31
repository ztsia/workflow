// hooks/implementer-model.mjs: the PreToolUse hook that holds an implementer to Haiku unless its brief carries a
// `Sonnet because: <clause> — <why>` line, and refuses a brief with a decision missing, sent by an Agent call or
// named by a workflow's script. (What counts as complete: brief-check.test.mjs.) Run as a process with real hook JSON on stdin, as Claude Code runs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOOK = join(import.meta.dirname, '..', 'hooks', 'implementer-model.mjs');

// A plain project folder with a sub-folder to stand in.
function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), 'implementer-model-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'src', 'app'), { recursive: true });
  return dir;
}

// A complete brief for a mechanical unit, with one more line or without one.
const brief = (dir, extra = '') => `Unit: U4 — rename the session key
${extra}
Kind: mechanical
Goal: Signed-in people stay signed in across the rename.
Serves: AC2
Decided:
  Exact: "sid" becomes "session_id" everywhere
  Differs: n/a — it copies nothing
  Leave out: the cookie's lifetime
Copy: n/a — a rename
Owns: src/app
Done when: \`npm test\` passes
Environment: working directory ${dir}`;

// The PreToolUse input Claude Code sends for an Agent call.
const input = (cwd, toolInput, extra = {}) => ({
  session_id: 'b9a1c2d3', transcript_path: join(cwd, 'x.jsonl'), cwd, permission_mode: 'acceptEdits',
  hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_use_id: 'toolu_01abc',
  tool_input: { description: 'U4 session refresh', prompt: brief(cwd), ...toolInput },
  ...extra,
});
const run = (payload) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(payload), encoding: 'utf8' });

const denied = (r) => {
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  return out.hookSpecificOutput.permissionDecisionReason;
};
const allowed = (r) => { assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout, '', 'no decision: the call runs'); };

test('implementer on sonnet with a Sonnet because line naming a clause and why → allowed', (t) => {
  const dir = checkout(t);
  for (const line of [
    'Sonnet because: unknown cause to find — refresh fails only after an idle hour',
    'Sonnet because: large body of unfamiliar code to reason across – the auth middleware chain',
    '- Sonnet because: second miss on the same point - the implementer twice dropped the retry header',
  ]) {
    allowed(run(input(join(dir, 'src', 'app'), { subagent_type: 'workflow:implementer', model: 'sonnet', prompt: brief(dir, line) })));
  }
});

test('implementer on sonnet with no line, or a line naming no clause or no why → denied, saying exactly what to add', (t) => {
  const dir = checkout(t);
  for (const prompt of [
    'Unit: U2 — sign-in screen (example)\nGoal: …',
    'Unit: U2 — sign-in screen\nSonnet because: the example — it is long and repetitive',
    'Unit: U4\nSonnet because: unknown cause to find',
  ]) {
    const why = denied(run(input(dir, { subagent_type: 'workflow:implementer', model: 'sonnet', prompt })));
    assert.match(why, /To dispatch it on sonnet, the brief needs one line, also on its row of the slice's unit table:\nSonnet because: <clause> — <why, in this unit>/);
    assert.match(why, /unknown cause to find \| large body of unfamiliar code to reason across \| second miss on the same point/);
    assert.match(why, /"Long", "repetitive", "tests" and "the example" never qualify/);
  }
  assert.match(denied(run(input(dir, { subagent_type: 'workflow:implementer', model: 'opus' }))), /on opus/, 'any model above haiku');
});

test('implementer with no model, or on haiku → allowed (Haiku at high is its default)', (t) => {
  const dir = checkout(t);
  allowed(run(input(dir, { subagent_type: 'workflow:implementer' })));
  allowed(run(input(dir, { subagent_type: 'workflow:implementer', model: 'haiku' })));
});

test('any other subagent type on sonnet → nothing, anywhere', (t) => {
  const dir = checkout(t);
  for (const type of ['workflow:scout', 'workflow:qa-reviewer', 'general-purpose', 'Explore']) {
    allowed(run(input(dir, { subagent_type: type, model: 'sonnet' })));
  }
  allowed(run({ ...input(dir, { subagent_type: 'workflow:implementer', model: 'sonnet' }), tool_name: 'Bash', tool_input: { command: 'ls' } }));
});

test('no project marker needed: denied in any folder', (t) => {
  const plain = checkout(t);
  denied(run(input(plain, { subagent_type: 'workflow:implementer', model: 'sonnet' })));
});

test('bad input never blocks: not JSON, empty, no tool_input → exit 0, nothing printed', () => {
  for (const text of ['not json', '', '{}', '{"tool_name":"Agent"}']) {
    const r = spawnSync(process.execPath, [HOOK], { input: text, encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  }
});

test('a brief with a decision missing → denied on Haiku too, naming each gap and what it needs, all at once', (t) => {
  const dir = checkout(t);
  const why = denied(run(input(dir, { subagent_type: 'workflow:implementer', prompt: brief(dir).replace(/  Leave out:.*\n/, '').replace('AC2', '') })));
  assert.match(why, /- Leave out: missing; it needs what a keen builder would add/);
  assert.match(why, /- Serves: empty/);
  assert.match(why, /decision for you to make now/);
  const both = denied(run(input(dir, { subagent_type: 'workflow:implementer', model: 'sonnet', prompt: 'Build the settings screen like the others.' })));
  assert.match(both, /Sonnet because: <clause>/);
  assert.match(both, /- Kind: missing/, 'both refusals in one go');
});

test('an Agent call may name its brief\'s file: read and checked the same way', (t) => {
  const dir = checkout(t);
  const file = join(dir, 'U4.md');
  const call = () => run(input(dir, { subagent_type: 'workflow:implementer', prompt: `Your brief is ${file}. Read all of it first.` }));
  assert.match(denied(call()), /U4\.md\n- this brief does not exist/);
  writeFileSync(file, brief(dir).replace('AC2', '<the criteria it serves>'));
  assert.match(denied(call()), /U4\.md\n- Serves: still the template's placeholder/);
  writeFileSync(file, brief(dir));
  allowed(call());
});

test('a workflow that runs implementers: every brief it names is checked, and it must name them', (t) => {
  const dir = checkout(t);
  const good = join(dir, 'U4.md'), bad = join(dir, 'U5.md');
  writeFileSync(good, brief(dir));
  writeFileSync(bad, brief(dir).replace('"sid" becomes "session_id" everywhere', 'sid, token etc.'));
  const flow = (tool) => run({ ...input(dir, {}), tool_name: 'Workflow', tool_input: tool });
  const script = (files, opts = '') => `const briefs = ${JSON.stringify(files)}
return await parallel(briefs.map((b) => () => agent(\`Your brief is \${b}. Read all of it first.\`, { agentType: 'workflow:implementer'${opts} })))`;

  allowed(flow({ script: script([good]) }));
  const why = denied(flow({ script: script([good, bad]) }));
  assert.match(why, /U5\.md\n- Exact: "etc\." leaves it to the implementer/);
  assert.doesNotMatch(why, /U4\.md/, 'only the briefs with gaps');

  assert.match(denied(flow({ script: "return await agent('Build the settings screen', { agentType: 'workflow:implementer' })" })), /names no brief/);
  assert.match(denied(flow({ script: `return await agent(\`Your brief is ${dir}/\${u}.md\`, { agentType: 'workflow:implementer' })` })), /write the path in full/);
  allowed(flow({ script: "return await agent(args[0], { agentType: 'workflow:implementer' })", args: [`Your brief is ${good}.`] }));

  const saved = join(dir, 'run.js');
  writeFileSync(saved, script([bad]));
  assert.match(denied(flow({ scriptPath: saved })), /U5\.md/);

  assert.match(denied(flow({ script: script([good], ", model: 'sonnet'") })), /on sonnet, the brief needs one line/);
  allowed(flow({ script: "return await agent('Summarise the docs', { model: 'sonnet' })" }));
  allowed(flow({ name: 'saved-elsewhere' }));
});
