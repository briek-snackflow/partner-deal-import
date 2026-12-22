# Partner deal import: feedback on round 1

This is the first part of the feedback. The rest follows in the call after round 2, so that it does not steer how you approach that round.

## What stood out

- **You read the data before you wrote code.** Your first commit is the README with what you saw in the file and the rules you chose. Every odd row in the sample is handled on purpose.
- **You kept what the partner sent.** Raw values are never changed, and comparison runs on a separate key. That makes every decision reversible.
- **You showed doubt where the data gives no answer.** Ambiguous dates carry a warning, the same-day case says "same day", and bad rows are reported, not dropped.
- **You did not decide what you could not know.** Conflicts between partners are shown, not resolved.
- **The history is easy to follow.** Small commits with clear names, and the review fixes each come with a test.
- **The import is safe to repeat.** One transaction, a rollback on failure, and the same file twice does not double the rows.
- **The basics are right.** Parameterised SQL, a real CSV parser, no secrets in the repository, and Postgres only reachable from your own machine.
- **You were open about how you worked.** The README says what the assistant did, what you did, and how long it took. That is what we want to read.

## What to look at

1. **Subdomains split a customer.** `shop.acme.example` and `acme.example` become two customers.
2. **Some common formats end up empty.** Dates like `3 Nov 2026`, `2026/11/03` and `2026-11-03 10:00`, and amounts like `€8.500` and `15k`, are dropped with a warning. The warning is good. A partner export will contain these.
3. **The database tests skip when Postgres is down.** A run without a database still reads as green, so a broken database layer can go unnoticed.
4. **There is no linter, formatter or CI.** The typecheck script is a good start.
5. **A schema change wipes the data.** The table is only created on the first start of the container, so there is no way to change it and keep what was imported.
6. **Your student email is in the public commit history.** If you would prefer to keep it private, GitHub can give you a no-reply address for commits.

None of these needs fixing for round 2, unless you run into one of them there.

## How to show your work

These are habits, not bugs. Round 2 is a good place to try them.

1. **One pull request per feature.** Round 1 went to `main` in a single push. A pull request per feature gives us a place to review it and you a place to explain it.
2. **Show the result.** There is no screenshot of the page anywhere. We had an install problem on our side, not your doing, so nobody here has seen your page yet. One image in the README would have solved that. For a change to something visible, show it before and after.
3. **Measure before you claim.** The README says the one-statement insert is faster and that grouping in memory holds up to "many thousands of rows". Both may be true, but there are no numbers. Generate a bigger file, time it, and put the numbers next to the claim.
4. **Show the test failing first.** Your fixes come with tests, which is good. When the failing test is its own commit before the fix, we can see that it catches the bug.
5. **Ask when the rule is not yours to decide.** You wrote "ask the vendor how they decide conflicts" under "With more time". You could have asked me. A question costs one message; a wrong assumption costs a rebuild.
6. **Stay inside the task.** The last commits add rules for Gmail addresses, `N/A` domains and US dates. None of those are in the file. Handling what is in front of you, and noting the rest, keeps the change small and easy to review.
7. **Share the rules you give your assistant.** Your `AGENTS.md` is kept out of the repository. We would like to read it: how you steer the assistant is part of the work.
