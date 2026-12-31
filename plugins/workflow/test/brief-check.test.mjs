// hooks/brief-check.mjs: what makes an implementer's brief complete, for each kind of unit, and what must not be
// mistaken for a gap. The hook that uses it is tested in implementer-model.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DECISIONS, FRAME, KINDS, check, readLines } from '../hooks/brief-check.mjs';

const SKILL = join(import.meta.dirname, '..', 'skills', 'brief');

function checkout(t, files = ['src/orders/List.tsx']) {
  const dir = mkdtempSync(join(tmpdir(), 'brief check-')); // a space, as real paths have
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const f of files) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), ''); }
  return dir;
}

// A complete brief of one kind, with some lines replaced, or left out when null.
function brief(dir, kind, change = {}) {
  const lines = {
    Unit: 'U3 — invoices', Kind: kind, Goal: 'The owner sees what is unpaid.', Serves: 'AC3',
    ...Object.fromEntries(kind.split(' + ').flatMap((k) => KINDS[k]).map((k) => [k, `settled for ${k.toLowerCase()}`])),
    Copy: '`src/orders/List.tsx`', Owns: 'src/invoices/. Don\'t touch: src/orders/',
    'Done when': '`npx playwright test e2e/invoices.spec.ts` passes', Environment: `working directory \`${dir}\`; port 3103`,
    ...change,
  };
  return Object.entries(lines).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\n');
}
const ok = (text, opts) => assert.deepEqual(check(text, opts), []);
const gap = (text, re, opts) => { const p = check(text, opts); assert.equal(p.length, 1, p.join('\n')); assert.match(p[0], re); };

test('the skill\'s two tables and the check list the same kinds and lines', () => {
  const skill = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const rows = [...skill.matchAll(/^\| `(\w+)` \| .* \| ([^|]+) \|$/gm)].map(([, k, l]) => [k, l.split(', ')]);
  assert.deepEqual(Object.fromEntries(rows), { ...KINDS });
  const table = skill.slice(skill.indexOf('| Line | What it settles |'));
  const lines = table.slice(0, table.indexOf('\n\n')).split('\n').slice(2).map((l) => l.split('|')[1].trim());
  assert.deepEqual(lines.sort(), Object.keys(DECISIONS).sort());
  assert.deepEqual([...new Set(Object.values(KINDS).flat())].sort(), Object.keys(DECISIONS).sort(), 'every line belongs to a kind');
  for (const label of Object.keys(FRAME)) assert.match(skill, new RegExp(`^${label}: <|^${label}: working`, 'm'));
});

test('the skill\'s own example passes, and its empty template does not', (t) => {
  const dir = checkout(t, ['src/screens/accounts/AccountsScreen.tsx', 'src/screens/accounts/AccountSheet.tsx', 'src/data/categories.ts']);
  const example = /```\n([\s\S]*?)```/.exec(readFileSync(join(SKILL, 'example.md'), 'utf8'))[1];
  ok(example.replace('/home/user/purse', `\`${dir}\``));
  const template = /```\n(Unit: <id[\s\S]*?)```/.exec(readFileSync(join(SKILL, 'SKILL.md'), 'utf8'))[1];
  assert.ok(check(template, { cwd: dir }).length > 3);
});

test('every kind: complete passes, and each of its lines is needed', (t) => {
  const dir = checkout(t);
  for (const [kind, lines] of Object.entries(KINDS)) {
    ok(brief(dir, kind));
    for (const label of [...Object.keys(FRAME), ...lines]) gap(brief(dir, kind, { [label]: null }), new RegExp(`^${label}: missing; it needs`), { cwd: dir });
  }
  ok(brief(dir, 'screen + server'));
  gap(brief(dir, 'screen + server', { Access: null }), /^Access/);
  gap(brief(dir, 'logic', { Kind: 'component' }).replace(/^(Behaviour|Exact|Edges|Differs|Leave out):.*\n/gm, ''), /^Kind: "component" is not one; one or more of screen \| server/);
});

test('empty, placeholder, unexplained none and passed-on values are gaps', (t) => {
  const dir = checkout(t);
  for (const [value, re] of [
    ['', /empty/], ['…', /empty/], ['<every way it differs>', /placeholder/], ['n/a', /none without why/], ['None.', /none without why/],
    ['draft, sent, paid, etc.', /"etc\." leaves it/], ['retry as needed', /"as needed"/], ['handle edge cases gracefully', /"handle edge cases gracefully"/],
    ['you decide the order', /"you decide"/], ['a toast or similar', /"or similar"/], ['TBD', /"TBD"/],
  ]) gap(brief(dir, 'logic', { Edges: value }), re);
  gap(`${brief(dir, 'logic')}\nDecided: the rest is up to you`, /^Decided: "up to you"/);
});

test('decisions that only look like gaps pass', (t) => {
  const dir = checkout(t);
  for (const value of [
    'n/a — one row always exists', 'none: the list is fixed', 'the button says "You decide" and the hint "Cats, dogs, etc."',
    'returns `Array<string>`, never `null`', '<Button variant="ghost">, as in the example', 'a TODO with no date sorts last',
    'handle errors with the shared ErrorCard: title, one line, Retry', "it's 'as needed' in the select's label",
  ]) ok(brief(dir, 'logic', { Edges: value }));
});

test('lines are found as people write them: bold, bulleted, headings, indented, over several lines', (t) => {
  const dir = checkout(t);
  ok(brief(dir, 'screen').replace(/^(\w[\w ]*):/gm, '**$1:**'));
  ok(brief(dir, 'screen').replace(/^(\w[\w ]*): /gm, '- **$1**: '));
  ok(brief(dir, 'screen').replace(/^(\w[\w ]*): /gm, '## $1\n\n'));
  ok(brief(dir, 'server', { Edges: '\n  - none: an empty list\n  - twice: the first answer again' }));
  assert.equal(readLines('Exact: a\n  b\nEdges: c', ['Exact', 'Edges']).get('Exact')[0], 'a\n  b');
});

test('a batch: one table, a row per item; an empty cell is a gap', (t) => {
  const dir = checkout(t);
  const table = (cell) => `Decided:\n| Screen | Primary | States |\n|---|---|---|\n| Invoices | the unpaid total | as the example |\n| Quotes | ${cell} | as the example |\n`;
  const text = (cell) => brief(dir, 'screen', { Primary: null, States: null }).replace(/^Copy:/m, `${table(cell)}Copy:`);
  ok(text('the newest quote'));
  gap(text(''), /^Primary: empty/);
});

test('Copy names something that exists, from the working directory or the session\'s', (t) => {
  const dir = checkout(t, ['src/orders/List.tsx', 'app/[id]/page.tsx', 'src/components/Row.tsx']);
  for (const value of ['src/orders/List.tsx:12-40, its layout only', 'the list in `src/orders/List.tsx`.', 'app/[id]/page.tsx', '`@/components/Row.tsx`', 'the folder src/orders/ (List.tsx is the finished one)', `${'`'}${dir}/src/orders/List.tsx${'`'}`]) {
    ok(brief(dir, 'logic', { Copy: value }));
  }
  ok(brief(dir, 'logic'), { cwd: join(dir, 'src', 'orders') });
  gap(brief(dir, 'logic', { Copy: 'src/orders/Lst.tsx' }), /^Copy: src\/orders\/Lst\.tsx does not exist/);
  gap(brief(dir, 'logic', { Copy: 'the orders list' }), /^Copy: names no file that exists/);
  gap(brief(dir, 'logic', { Copy: 'n/a — it is new' }), /waits for the main session's example/);
  ok(brief(dir, 'fix', { Copy: 'n/a — the fix is in Change' }));
});

test('Environment names a real absolute folder; a fresh worktree\'s is not known yet', (t) => {
  const dir = checkout(t);
  gap(brief(dir, 'fix', { Copy: 'n/a — a fix', Environment: 'port 3103' }), /names no absolute working directory/);
  gap(brief(dir, 'fix', { Copy: 'n/a — a fix', Environment: 'working directory /no/such/place' }), /\/no\/such\/place is not a folder here/);
  gap(brief(dir, 'fix', { Environment: `working directory \`${dir}\`; port <n>` }), /<n> is still the template's placeholder/);
  ok(brief(dir, 'fix', { Environment: 'your own worktree; check out abc123 first' }), { cwd: dir, worktree: true });
});

test('a screen is proven in a browser', (t) => {
  const dir = checkout(t);
  gap(brief(dir, 'screen', { 'Done when': '`npm test` passes' }), /^Done when: a screen is proven in a real browser/);
  ok(brief(dir, 'logic', { 'Done when': '`npm test` passes' }));
});
