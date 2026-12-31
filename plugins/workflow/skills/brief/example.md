# A brief, filled in

A made-up unit from a made-up expense app. What to copy is how settled each line is: after reading it,
there is nothing left to choose.

```
Unit: U5 — the Categories screen
Kind: screen
Goal: The owner sees what each category has left this month, and can add or rename one, on a phone.
Serves: AC4, AC5. The ask's words: "I want to see at a glance which one I'm about to blow".
Decided:
  Primary: the category closest to its limit, in the header card. Main action: "Add category".
  Elements: header card (fact: name, amount left, progress bar); a group card of nav rows, one per
    category (destination: icon tile, name, "RM 40 left" on the right), least left first; "Add
    category" button under the group.
  States: empty: icon, "No categories yet", "Add one to start tracking what's left.", the button.
    Loading: the skeleton in the example, three rows. Failed: the shared ErrorCard with Retry. Offline:
    the last loaded list, button disabled, "You're offline" under it. Not allowed: n/a — one owner, and
    the route already sends signed-out people to sign-in.
  Actions: tap a row: opens /categories/[id]. "Add category": the name sheet, empty; Save closes it, the
    row appears in its place, toast "Category added" with Undo for 5 seconds. Long-press a row: the same
    sheet, filled, titled "Rename category". Back closes the sheet before it leaves the screen.
  Exact: route /categories; test ids category-row, category-add, category-sheet; name 1 to 24 characters
    after trimming; money through formatMoney(), no cents. Sheet errors: "Give it a name", "You already
    have one called that" (upper and lower case count as the same).
  Edges: over its limit: "RM 12 over" in the destructive colour, bar full. No limit set: "No limit",
    sorted last, never in the header card. None has a limit: no header card. One category: header card and
    its row both show. 60 categories: the page scrolls, the button stays after the last row. A
    24-character name: truncated in the row, whole in the header card.
  Differs: from the example (Accounts): rows sort by amount left, not by name; no balance total; no
    swipe to archive. The example's "Show archived" switch does not carry over.
  Leave out: deleting a category (U9 has it), colours, reordering, charts. formatMoney() rounds oddly
    below zero: known, U7 is fixing it.
Copy: src/screens/accounts/AccountsScreen.tsx and its sheet, src/screens/accounts/AccountSheet.tsx.
  Data comes from useCategories() in src/data/categories.ts; its types don't change.
Owns: src/screens/categories/, e2e/categories.spec.ts. Don't touch: src/data/, src/components/. Also
  editing now: U6, in src/screens/reports/.
Done when: `npm run typecheck` and `npm run lint` are clean; `npx playwright test e2e/categories.spec.ts`
  passes at 390 px, covering add, rename, both sheet errors, empty and offline; you have looked at a
  screenshot of the full, empty and over-limit screens beside the example's. Wait for long runs to end.
Environment: working directory /home/user/purse; start with `pwd` and use only paths under it; port 3105,
  its own; format only your own files; don't commit.
Trailers: end your report with this block, filled in:
  Unit: U5
  Done: U5
  Built-by: haiku
Report: each file changed, each check's result, the Trailers block, any ask it could not meet as worded.
```

# Weak and strong lines

| Line | Weak: it passes the thinking on | Strong: it's decided |
|---|---|---|
| Goal | Build the categories page | The owner sees what each category has left this month, and can add or rename one, on a phone |
| Elements | Show name, limit, spent and left | Header card for the one closest to its limit; a nav row each, amount left on the right, least left first |
| States | Handle loading and errors | Failed: the shared ErrorCard with Retry. Offline: the last loaded list, button disabled, "You're offline" |
| Behaviour | Calculate the amount left | Limit minus this month's spending, refunds added back, month in the owner's time zone. Limit 200, spent 150, refund 20: 70 |
| Access | Only for logged-in users | The row's owner, by RLS and again in the query. Signed out: 401. Someone else's: 404, as if it weren't there |
| Bad input | Validate the input | Name empty or over 24 after trimming: 422 `name_length`. Unknown key: 422 `unknown_field`. Body over 10 KB: 413 |
| Exact | Status can be draft, sent etc. | Status is one of draft, sent, paid, void; stored lower case; shown as "Draft", "Sent", "Paid", "Cancelled" |
| Edges | Avoid duplicates | The same request id twice: the first answer again, one row. Two different ones at once: both saved |
| Differs | Like Accounts, but for categories | Sorts by amount left, not by name; no total; the example's "Show archived" does not carry over |
| Change | Fix the date bug | `monthOf()` in src/lib/dates.ts reads UTC: pass the owner's zone. The same fault is in `weekOf()` below it |
| Leave out | Keep it simple | Deleting (U9 has it), colours, reordering |
