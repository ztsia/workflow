# The whole-app walk

This file belongs to the `qa` skill. One fresh agent uses the whole product as its owner would. It answers
one question: *would the owner, opening this now, be happy with it?* It never replaces `qa verify`, and it
gates nothing by itself.

## When

- **The app is first usable end to end:** a person can do the main thing it's for.
- **A stage's last slice is finished** (`docs/modules.md`), after its `qa verify` and before its PR.
- **The owner asks.**

It comes before the owner is asked to try the app, not after.

## Before it starts

1. **The app running** at the head commit: `qa sandbox up --at HEAD`, or the project's dev command.
   Start no `qa verify` and no other `qa sandbox up` until the walk ends: each takes this sandbox down. When
   the walk ends, even on a failure, `qa sandbox down <name>`.
2. **Real content:** what the owner would really put in, at its real size, from the project's gitignored
   private folder or its fixtures. Made-up filler hides the problems. With none available, use the
   largest realistic fixture and say so in the report. Never put real personal data in the repo, the
   report or a published page.
3. **The escapes:** `qa escapes list` (exit 3: none yet).

## The brief

Agent `general-purpose`, `model: opus`, `effort: high`, in the background. It gets nothing about how the
app was built and no list of known problems beyond the escapes.

```
You are <the owner in one line: who they are, their device, what they want from this app>.
Use the whole app as they would, in a real browser (Playwright), at <url>, at <their real screen
sizes, main one first>. Log in as <role>. Content to use: <path>.

Do these journeys from start to finish, by tapping and typing only: <each main journey, as a goal in the
owner's words, never as steps>. Then open every screen you haven't seen and use its main control.

Look at a screenshot of every screen, full size, before you judge it. Ask of each: is it obvious what
this is and what to do next? Does it look finished, and like the other screens? Does each control do
what it says, and say so? Is anything cut off, overlapping, slow, empty or in the wrong words? What
happens on back, refresh, a wrong input?

Also answer each of these on every screen it could apply to: <each escape's question>.

Don't read the source, the docs or any QA report. Don't fix anything. Keep screenshots in
qa-artifacts/walk/<date>/. Write qa/walks/<date>.md in the form below, with no personal data in it.
```

## The report

`qa/walks/<YYYY-MM-DD>.md`, committed:

```
# Walk — <date> — <commit>
<one line: would the owner be happy with it, and the worst thing in the way>
Content: <what was used> · Sizes: <list> · Journeys: <n done> of <n>

| # | Screen | What a person sees | Severity | Outcome |
|---|---|---|---|---|
| 1 | <screen> | <what happened, and what they expected> | broken · wrong · rough | |
```

`broken`: a journey can't be finished. `wrong`: it works but misleads, loses something or looks like a
bug. `rough`: finished, but the owner would ask for it to be better. A journey or screen it could not reach
is a row too, never left out.

## What happens to the findings

The main session looks at each finding's screenshot, then fills in its *Outcome*:

- **broken, wrong:** fixed before the PR (the qa skill's *Fixing*), or its own slice when it's too big,
  named in the handoff.
- **rough:** fixed when small; otherwise one list for the owner with a recommendation on each.
- **not a problem:** why, in a few words.

A kind of problem that appears on three screens is a fault in the shared pattern: fix the pattern, not
the screens. The fixes re-run only the journeys they touch, never the whole walk.

What the owner still finds after a walk goes into `qa/escapes.md` like any other escape, and the next walk
asks its question.
