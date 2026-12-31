// The brief skill's completeness rule, as code: does an implementer's brief settle every decision its kind of unit
// needs? It reads labelled lines ("Primary: …"), so it can tell that a decision is written, never that it is a good
// one; the skill's cold read and the implementer's own questions cover that. Used by hooks/implementer-model.mjs.
// The skill's table (skills/brief/SKILL.md, step 3) lists the same kinds and lines; a test holds the two together.
import { existsSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

// Every decision line, with what it must settle. The text is what a refusal prints.
export const DECISIONS = Object.freeze({
  Primary: 'the one thing looked at first, and the one main action',
  Elements: 'each element in order, its kind (fact, destination, action, choice, how-to) and its block',
  States: 'what shows when empty, loading, failed, offline and not allowed',
  Actions: 'each thing a person can do: what changes, what they see, how they undo it or go back',
  Behaviour: 'what goes in, what happens in order, what comes out, with one worked example in real values',
  Access: 'who may do it, how that is checked, what anyone else gets',
  'Bad input': 'each input refused, and the exact answer it gets',
  Exact: 'the full closed set of names, keys, values, limits, formats and wording',
  Edges: 'each unusual case and what happens: none, one, very many, too long, missing, twice, half done',
  Differs: 'every way it differs from the example, and what in the example must not carry over',
  Cases: 'each case, its expected result and the criterion it proves',
  Mocks: 'what is mocked (only things outside the unit), or none and why',
  Red: 'how each test is shown failing first',
  Cause: 'the cause found, and what proves it',
  Change: 'the exact change, where, and every other place with the same fault',
  Symptom: 'what happens, what should, and how to make it happen',
  Known: 'what is ruled out, and where to look first',
  Then: 'once the cause is found: how far to fix it, or report only',
  'Leave out': 'what a keen builder would add, change or tidy here, and must not',
});

// The kinds of unit, and the decisions each one needs.
export const KINDS = Object.freeze({
  screen: ['Primary', 'Elements', 'States', 'Actions', 'Exact', 'Edges', 'Differs', 'Leave out'],
  server: ['Behaviour', 'Access', 'Bad input', 'Exact', 'Edges', 'Differs', 'Leave out'],
  logic: ['Behaviour', 'Exact', 'Edges', 'Differs', 'Leave out'],
  tests: ['Cases', 'Mocks', 'Red', 'Leave out'],
  fix: ['Cause', 'Change', 'Red', 'Leave out'],
  find: ['Symptom', 'Known', 'Then', 'Leave out'],
  mechanical: ['Exact', 'Differs', 'Leave out'],
});
// The kinds that always have something to copy; the others may say `n/a — <why>`.
const COPIES = ['screen', 'server', 'logic', 'tests'];

// The lines every brief has, whatever its kind.
export const FRAME = Object.freeze({
  Unit: 'its id from the unit table, and what it is',
  Goal: 'the outcome in one sentence, as the person using it will see it',
  Serves: "the slice brief's criteria it serves",
  Copy: 'the finished example or exact contract to follow, by path',
  Owns: 'the files it may edit, the ones it must not, and who else is editing now',
  'Done when': 'the commands to run and what passing looks like',
  Environment: 'the absolute working directory, and its own port and build folder where it needs them',
});

// Words that pass a decision on instead of making it. Quoted text and code are never searched.
const LOOSE = [
  /\betc\b\.?/i, /\band so on\b/i, /\bor similar\b/i, /\bsomething (?:like|similar)\b/i,
  /\bas (?:appropriate|needed|required|you see fit)\b/i, /\b(?:if|where|when) (?:appropriate|sensible)\b/i,
  /\b(?:you|the agent|the implementer) (?:can |may )?(?:decide|choose)\b/i, /\bup to you\b/i, /\byour (?:own |best )?judge?ment\b/i,
  /\bhandle (?:the |all |any )?(?:edge cases|errors)(?: (?:properly|gracefully|well|correctly))?(?=\s*(?:[.;,]|$))/im,
  /\bbest practices?\b/i, /\bTB[DC]\b/,
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const unquoted = (s) => s.replace(/```[\s\S]*?(?:```|$)/g, ' ').replace(/`[^`\n]*`|"[^"\n]*"|“[^”\n]*”|(?<![\w])'[^'\n]+'(?!\w)/g, ' ');

// Every value given for each label: `Label: value` (bold, bulleted, a heading or a table's first cell all count, and a
// value runs until the next label), or a table column headed by the label, one value per row.
export function readLines(text, labels) {
  const found = new Map(labels.map((l) => [l, []]));
  const name = (s) => labels.find((l) => l.toLowerCase() === s.replace(/[*_`]/g, '').trim().toLowerCase());
  const alt = labels.map(escape).join('|');
  const start = new RegExp(`^[\\s>*+\\-]*(#+\\s*)?(\\|\\s*)?[*_\`]*(${alt})[*_\`]*\\s*(?:\\([^)]*\\)\\s*)?(:|\\||$)[*_]*(.*)$`, 'i');
  const lines = String(text ?? '').split(/\r?\n/);
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+$/.test(lines[i + 1] ?? '')) {
      const heads = cells(line).map(name);
      if (heads.some(Boolean)) {
        open = null;
        for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
          const row = cells(lines[i]);
          heads.forEach((h, n) => { if (h) found.get(h).push(row[n] ?? ''); });
        }
        i--;
        continue;
      }
    }
    const m = start.exec(line);
    // A bare word is a label only as a heading; `|` ends one only in a table row.
    if (m && (m[4] === ':' || (m[4] === '|' && m[2]) || (m[4] === '' && m[1]))) {
      open = found.get(name(m[3]));
      open.push(m[2] ? m[5].replace(/\|\s*$/, '') : m[5]);
    } else if (open) open[open.length - 1] += `\n${line}`;
  }
  for (const values of found.values()) values.forEach((v, n) => { values[n] = v.trim(); });
  return found;
}

// What is wrong with one value: null, or a few words.
function fault(value, { loose = false } = {}) {
  const v = value.replace(/^[\s*_-]+|[\s*_]+$/g, '');
  if (!v || /^(?:…|\.{3}|\?+|-+)$/.test(v)) return 'empty';
  if (/^<[^<>=]*\s[^<>=]*>\.?$/.test(v)) return "still the template's placeholder";
  if (/^(?:n\/?a|none|nothing|not applicable)[\s.]*$/i.test(v)) return 'says none without why (`n/a — <why>`)';
  if (loose) {
    const plain = unquoted(v);
    for (const re of LOOSE) { const hit = re.exec(plain); if (hit) return `"${hit[0].trim()}" leaves it to the implementer`; }
  }
  return null;
}

const exists = (p) => { try { return existsSync(p); } catch { return false; } };
const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };

// Absolute paths a text names, in backticks (spaces allowed) or bare.
function absolutes(text) {
  const out = [];
  for (const m of text.matchAll(/[`"]((?:\/|[A-Za-z]:[\\/])[^`"\n]+)[`"]|(?:^|[\s(])((?:\/|[A-Za-z]:[\\/])[^\s`"',;)]+)/g)) out.push((m[1] ?? m[2]).replace(/[.:]+$/, ''));
  return out;
}

// The file paths a `Copy:` names: a token with a slash, or a file name with an extension.
function paths(text) {
  const out = new Set();
  const add = (t) => { const p = t.replace(/[.,;:]+$/, '').replace(/#.*$/, '').replace(/:\d+(?:[-–:,]\d+)*$/, ''); if (p && !/[*{}<>$]/.test(p)) out.add(p); };
  const bare = text.replace(/\w+:\/\/\S+/g, ' ').replace(/`([^`\n]+)`/g, (_, t) => { if (/[\\/]|\.\w{1,5}(?::|#|$)/.test(t)) add(t.trim()); return ' '; });
  for (const [t] of bare.matchAll(/[\w@.~()[\]\\/-]*[\\/][\w@.()[\]\\/:#-]+|[\w-]+\.[a-z]{1,5}\b(?::\d+)?/gi)) add(t.replace(/^\(+/, '').replace(/^([^(]*)\)+$/, '$1'));
  return [...out];
}

// Folders a relative path may start from: the brief's working directory, the session's, and its parents to the repo's root.
function bases(dirs, cwd) {
  const out = [...dirs];
  for (let d = cwd ? resolve(cwd) : null; d; d = dirname(d)) { out.push(d); if (exists(join(d, '.git')) || dirname(d) === d) break; }
  return out;
}
const resolves = (p, from) => (isAbsolute(p) ? exists(p) : from.some((d) => (/^[@~]\//.test(p) ? [p.slice(2), join('src', p.slice(2))] : [p]).some((q) => exists(join(d, q)))));

// The kinds a `Kind:` line names (`screen + server` is both), and any word that is not one.
export function kindsOf(value) {
  const words = String(value ?? '').replace(/\([^)]*\)|[*_`.]/g, ' ').split(/[+,/&\n]|\band\b|—/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  return { kinds: [...new Set(words.filter((w) => KINDS[w]))], unknown: words.filter((w) => !KINDS[w]) };
}

export const isBrief = (text) => readLines(text, ['Unit']).get('Unit').length > 0;

// Everything the brief leaves out, one line each; an empty list means it can go. `worktree`: the agent gets a fresh
// worktree, whose path nobody knows yet.
export function check(text, { cwd, worktree = false } = {}) {
  const problems = [];
  const { kinds, unknown } = kindsOf(readLines(text, ['Kind', ...Object.keys(FRAME), 'Decided']).get('Kind')[0]);
  if (!kinds.length || unknown.length) {
    problems.push(`Kind: ${unknown.length ? `"${unknown.join(', ')}" is not one` : 'missing'}; one or more of ${Object.keys(KINDS).join(' | ')}, joined with +`);
  }
  const wanted = [...new Set(kinds.flatMap((k) => KINDS[k]))];
  const got = readLines(text, ['Kind', ...Object.keys(FRAME), 'Decided', ...wanted, 'Sonnet because', 'Trailers', 'Report']);
  const say = (label, what) => problems.push(`${label}: ${what}; it needs ${FRAME[label] ?? DECISIONS[label]}`);
  const good = new Set();
  for (const label of [...Object.keys(FRAME), ...wanted]) {
    const values = got.get(label);
    if (!values.length) { say(label, 'missing'); continue; }
    const wrong = values.map((v) => fault(v, { loose: label === 'Goal' || label in DECISIONS })).find(Boolean);
    if (wrong) say(label, wrong); else good.add(label);
  }
  const loose = got.get('Decided').filter(Boolean).map((v) => fault(v, { loose: true })).find(Boolean);
  if (loose) problems.push(`Decided: ${loose}`);

  const env = got.get('Environment').join('\n');
  const dirs = absolutes(env).filter(isDir);
  if (good.has('Environment')) {
    const left = /<(?:absolute path|path|n)>/i.exec(env);
    if (left) problems.push(`Environment: ${left[0]} is still the template's placeholder`);
    else if (!worktree && !dirs.length) problems.push(`Environment: ${absolutes(env).length ? `${absolutes(env)[0]} is not a folder here` : 'names no absolute working directory'}`);
  }
  if (good.has('Copy')) {
    const copy = got.get('Copy').join('\n');
    const from = bases(dirs, cwd);
    const named = paths(copy);
    const gone = named.filter((p) => /[\\/]/.test(p) && /\.\w{1,5}$/.test(p) && !resolves(p, from));
    if (gone.length) problems.push(`Copy: ${gone.join(', ')} does not exist`);
    else if (!named.some((p) => resolves(p, from)) && (!/^\W*n\/?a\b/i.test(copy) || kinds.some((k) => COPIES.includes(k)))) {
      problems.push('Copy: names no file that exists; a unit with nothing to copy yet waits for the main session\'s example');
    }
  }
  if (kinds.includes('screen') && good.has('Done when') && !/screenshot|playwright|browser|e2e|end-to-end|\bqa capture\b/i.test(got.get('Done when').join('\n'))) {
    problems.push('Done when: a screen is proven in a real browser; name the end-to-end test or the screenshot to take and look at');
  }
  return problems;
}
