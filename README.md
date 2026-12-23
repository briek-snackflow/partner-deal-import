# Partner deal import

Imports `data/deals.csv` and shows a deduplicated list of deals per partner.
The original brief is in [TASK.md](TASK.md).

## Run it

You need Node.js 20 or newer and Docker.

```sh
npm install
docker compose up -d     # Postgres on localhost:5433
npm run import           # creates or updates the tables, reads data/deals.csv
npm run dev              # http://localhost:3000 (also updates the tables first)
npm test                 # rules, the full expected result, and the database
npm run typecheck        # TypeScript, after Next generates its type files
```

The database tests use their own file names and clean up after themselves. Without
Postgres they fail with a message saying so, so a broken database layer can't
pass as green. `SKIP_DB_TESTS=1 npm test` skips them on purpose.

The tables come from the files in `db/migrations`. `npm run migrate` runs the
ones that haven't run yet (`import`, `dev` and `start` do that first), so a
schema change is a new file and the imported data stays. A database from round 1
keeps its rows: the first migration is the round-1 table, created only if it
isn't there yet.

Importing works in two ways, with the same code behind both: the upload form on
the page, or `npm run import -- path/to/file.csv`. Importing a file with the same
name again replaces its rows instead of adding them twice. A file without the
expected columns, without any rows, not saved as UTF-8 text, or that isn't valid
CSV, is refused as a whole before anything is stored, with a message that says what
to fix. Uploads are limited to 20 MB. When Postgres isn't running, `npm run dev`,
`npm run import` and `npm test` say so in one line.

**Vendor login.** Everything except a partner's own page (`/p/<token>`) is for the
vendor and asks for a password, `ADMIN_PASSWORD` (any user name). `npm run dev`
works without one. A production build (`npm run build && ADMIN_PASSWORD=… npm start`)
stays closed until it is set.

The database password is in `docker-compose.yml` on purpose. It's a local demo
database that only listens on localhost, and you can run it without any setup.

## How I worked

I built this with Claude Code, an AI coding assistant. The brief allows it, and
it's how I work day to day. It did most of the typing. My part was the thinking
around it:

- **Understanding the problem first.** The spec is one sentence, so the real work
  is in the data. Before any code was written we went through the CSV row by row
  and wrote down what was wrong with it (below).
- **Deciding the rules.** What counts as the same deal, what to do when two
  partners register the same customer, which rows to reject. Those were my calls.
  My first idea was to "fix" the data: capitalise names, add `www.` to every
  domain, store dates in every format. Thinking it through, that changes what the
  partner actually sent, so I went with keeping the raw value and comparing on
  a separate key instead.
- **Deciding the flow.** Store every row, group when reading, import by script or
  upload, no editing of deals.
- **Testing and trying to break it.** Wrong files, the same file twice, checking
  every deal on the page against the CSV.
- **Getting it reviewed.** I had a separate review run over the finished code. It
  found real bugs (`10.005` read as 10005 without a warning, two companies using
  Gmail merged into one customer, `N/A` as a domain, a header-only upload wiping a
  file, a shown name that depended on row order). Each fix has its own commit and
  a test that would have caught it.

Because the assistant writes fast, the git history is compressed: the commits
show the order of the work, not the time between steps.

### What I saw in the data

- The same partner is written two ways: `Fjord Digital` and `Fjord digital`.
- Rows 1 and 2 are the same deal with small differences: `halvern logistics `
  with a trailing space, `www.halvern.example`.
- The same customer shows up with different names and domains:
  `Halvern Logistics`, `Halvern Logistics BV`, `https://halvern.example/`.
- Fjord sent Brightmoor twice, a week apart, with a different amount (8500.50, then 9500).
- Redwood has two real deals at Tessaly: "Supplier onboarding" and "Supplier onboarding phase 2".
- Some customers were registered by two partners: Halvern (Lumen and Fjord),
  Kestrel (Fjord and Lumen), Pinecrest (Lumen and Redwood).
- Amounts use different formats: `12,000.00`, `8.500,00`, `8500.50`, empty, `0`.
- Dates use four formats: `2026-11-03`, `2026-11-04T09:15:00Z`, `05/11/2026`,
  `Nov 6, 2026`, plus one impossible date: `2026-13-01`.
- Missing values: partner, domain, email, amount, currency. One email is `not-an-email`.
- Text that can break a careless app: `"Orrin, Vale & Co"` (comma inside quotes),
  `O'Dwyer & Sons` (quote), `Upgrade <Q1 2027>` (looks like HTML).

### Rules

Every field exists in three forms:

- **raw**: exactly what the CSV says. Never changed, always kept.
- **clean**: what you see on screen (trimmed, a real date, a real number).
- **key**: only used to compare. Lowercase, noise removed. Never shown.

So I never "fix" names by changing capitals. That would break `O'Dwyer`,
`Société` or `BV`. Comparing happens on the key, the screen always shows a
spelling that a partner really used.

**Partner.** Key: trimmed, single spaces, lowercase. Shown with the name used
most often; of its spellings, normal capitals win over all-lowercase or ALL CAPS.
Remaining ties go to the shortest, then alphabetical, so the order of the rows in
a file never changes what you see. A row without a partner is rejected, because there is no one
to give the deal to.

**Customer.** A company name is unreliable, a domain is better. Domain key:
lowercase, without `https://`, `www.`, port, path or query. What is left must
look like a real hostname: `N/A`, `-` or `tbd` is ignored with a warning, because
otherwise every row with `N/A` would become the same customer.
`www` is removed rather than added: it is the name of a web server, not of the
company, and email addresses never have it. If the domain is empty I take the
domain from the contact email, unless it is a personal mail provider like
`gmail.com`: two companies using Gmail are not the same customer. If that is empty too I fall back to the company
name, compared without capitals, accents, punctuation or legal form
(`Pinecrest Analytics Inc.` = `pinecrest analytics`). When other rows with that
company name all point to one domain, the row is linked to that domain. When they
point to several, it stays apart: better a missed duplicate than two companies
merged by mistake. If there is nothing at all, the row is rejected. On screen the customer
gets a name chosen across all partners with the same rule as for partners. Otherwise the latest row would show `halvern logistics ` in lowercase.
The raw spelling stays visible in the submission history.

**Same deal (duplicate within one partner).** Same partner key, same customer key
and same deal name (lowercase, spaces cleaned up). The deal name is needed because
of Tessaly. I don't do fuzzy matching on deal names (`licence` vs `license`):
those differences only happen between different partners in this file.
The latest submission wins: by date, and on the same date the file imported
last, then the line in the file. Older submissions are kept as history.
A test checks that shuffling the rows doesn't change the result.

**The same deal at two partners (conflict).** Since round 2: same customer and
same deal name after cleaning, and the first partner to submit keeps it. Same day
or a missing date: a person decides. See "Step 4" below. (In round 1 this was per
customer, with only a note, because the rule wasn't known yet.)

**Dates.** Stored once as a real timestamp. Formatting is a display concern.
Slash dates follow the order the partner uses in the same file: a date like
`20/09/2026` proves day/month, `09/20/2026` proves month/day. Without such a date,
`05/11/2026` is read as day/month (then every date in the sample falls in
November) with a warning "read as day/month", so a person can check it. A date
like `11/25/2026` without that proof is flagged as month/day but not converted. A time without a time zone is refused for the same reason.
An impossible date becomes empty with a warning. A row without a date never wins
from a row with a date.

**Amount.** If both `.` and `,` appear, the last one is the decimal separator.
If one of them appears several times (`1,234,567`) it separates thousands, and the
groups must really be three digits (`1,2,3` is refused). A single separator
followed by exactly three digits (`8.500`, `1,234`) could be either. That is not
guessed: the partner's other amounts in the same file decide (`8.500,00` means the
comma is for decimals, so `8.500` is 8500). Partners differ, also within one file,
so this is per partner. Without such evidence, or when it disagrees, the amount
stays empty with a warning. More than two
decimals is refused unless the extra ones are zeros (`0.500`). Parsing works on
the text, never through a float, so nothing is rounded on the way to `numeric`.
Different currencies are never added together. An empty, zero or negative amount
or an empty currency gives a warning. I don't guess a currency.

**Email.** Lowercased. Invalid or empty: keep the raw value and add a warning.

**Bad rows.** Rejected only when the partner or the customer is missing.
Everything else is imported with warnings. An import report lists both.

**Text.** Stored as it comes in. SQL uses parameters and React escapes output,
so `<Q1 2027>` and `O'Dwyer` just show up as text.

### Expected result

Worked out before building. `lib/deals.test.ts` now checks all 15 deals line by
line, and that shuffling the rows doesn't change anything.

- Lumen Consulting: 4 rows, 3 deals
- Fjord Digital: 5 rows, 4 deals
- Castellan Group: 4 rows, 4 deals
- Redwood Advisory: 4 rows, 4 deals
- 1 row rejected (no partner)

### Plan

This is the plan, agreed before building. Each step is one or more commits.

1. This README: what I saw and the rules
2. Next.js, Postgres (docker compose) and the schema
3. Normalising as small functions, with tests for each rule
4. Import script that stores every row with its status and warnings
5. Page with deals per partner, and an import report
6. Finish the README
7. Added later: upload a CSV from the page
8. Review round: fix what an independent review found, each with a test

## Round 2

The brief is in [docs/round-2-brief.md](docs/round-2-brief.md), the feedback on round 1
in [docs/round-1-feedback.md](docs/round-1-feedback.md). The rules I give the
assistant are in [CLAUDE.md](CLAUDE.md).

### What I saw in the full export

Measured with a small script before writing code:

- 50,000 rows, 6.6 MB, 40 partners. The brief says it's one partner's export,
  but it holds 40 different partners. I treat it as a normal multi-partner import.
- The upload fails because a Next.js server action accepts 1 MB by default.
- All 3,005 customers were registered by more than one partner. Flagging conflicts
  per customer, as in round 1, would flag every single customer.
- Same customer and same deal name at more than one partner: 8,953 times.
  In 2,484 of those, the first submission of two partners is on the same day,
  and dates have no time. "First submitter keeps the deal" can't decide those.
- Slash dates are clearly day/month (2,959 have a day above 12, none a month above
  12), yet 2,106 of them would get the "read as day/month" warning.
- Amounts are only `12000` or `12,000.00`, so the fragile thousands guess from the
  review comment doesn't occur in this file. It still needs fixing.
- No subdomains, `€` amounts or `15k`: those points from the feedback don't come
  up, so I leave them alone.

### Questions I asked, and the answers

1. **What is "the same deal" between partners?** Assumption: same customer (domain)
   and same deal name. "phase 2" is a different deal.
2. **Same-day submissions?** Assumption: nobody wins automatically; the deal is
   marked "same day, needs a decision".
3. **How private is the partner link?** Assumption: an unguessable secret link per
   partner, no login. The partner sees only their own deals, with "kept" or "lost
   to another partner", without the other partner's name.

Janis answered on 22 December and confirmed all three. On 1 he added that deal
names that only look alike ("licence" and "license") are not merged.

### Plan

One pull request per step, each built on the previous one.

1. This plan and the assistant rules
2. The two review comments: a fixed upload error message, and no more guessing
   on amounts. Failing tests first.
3. The full export: measure first, then fix what breaks (upload limit, one page
   with all deals), and read the date format per file. Numbers and screenshots.
4. First submitter keeps the deal. Failing tests first, screenshots before and after.
5. A link per partner, with small migrations so a schema change keeps the data.

### Step 3: the full export

Measured with `npm run measure` (times each step) and `curl` on a production
build (`next build && next start`), on my laptop, with the full export in the
database (50,018 rows, 43,090 deals).

| | Before | After |
|---|---|---|
| Upload of the 6.6 MB file | refused (1 MB limit) | accepted; reading and saving take 2.1 s |
| Start page | 177 MB of HTML, 29 s | 34 kB, 0.6–0.9 s |
| Largest partner page (1,186 deals) | – | 4.8 MB, 1.2–1.9 s |
| Import report | 3.1 MB | 162 kB, 0.25 s |
| Rows with a warning | 3,412 | 1,561 |
| Reading 50,000 rows of one partner | 3.5 s | 0.35 s |

Import steps for the full file: reading and cleaning 0.5 s, saving in one
transaction 1.6 s, loading all rows 0.4 s, grouping 0.3 s, about 180 MB memory.

What changed:

- Uploads up to 20 MB. The form checks the size first, so a file that's too large
  gets a clear message instead of a generic error.
- The start page lists the partners with their counts. Each name links to a page
  with only that partner's deals.
- The import report counts problems by kind, lists every rejected row and the first
  200 rows with a warning.
- Slash dates follow the order the partner uses, like amounts. The 2,106 needless
  "read as day/month" warnings are gone; only dates of partners whose other dates
  don't prove the order still get one.
- Reading the file was quadratic in the rows of one partner (a list copied on
  every row). Found by testing a file where every row is the same partner.

Every page still loads all rows and groups them on each request. At 50,000 rows
that is under a second. At a few hundred thousand rows I'd store the grouped
result after each import instead of computing it per request.

Before, the upload of the full export:

![Upload before](docs/screenshots/round2-upload-before.png)

After: the overview, a partner page and the import report.

![Partner overview](docs/screenshots/round2-overview.png)
![Partner page](docs/screenshots/round2-partner-page.png)
![Import report](docs/screenshots/round2-import-report.png)

The full export is in `data/deals-full-export.csv`:
`npm run import -- data/deals-full-export.csv` or upload it on the page.

### Step 4: the first submitter keeps the deal

Rules, as Janis confirmed them:

- The same deal is the same customer (domain) and the same deal name after
  cleaning. "phase 2" is another deal. "licence" and "license" are two deals.
- Each partner's first submission of the deal counts, not its latest. Resubmitting
  doesn't make you lose your place.
- Only the day counts. Most dates have no time, so 08:00 doesn't beat 17:30.
- Earliest day: kept. A later day: lost. Same earliest day: nobody wins, "needs a
  decision". A partner without a date for the deal can't be compared, so that's
  "needs a decision" too.

In the sample file this changes the result: round 1 flagged Halvern and Pinecrest
as conflicts per customer. With the confirmed rule they are different deals. Only
Kestrel Bio is still a conflict, on the same day.

On the full export: 8,953 contested deals, 2,484 of them tied on the first day.
Per partner deal that's 6,469 kept, 9,568 lost and 5,180 that need a decision;
21,858 deals have no competitor. Grouping time didn't change measurably
(515–763 ms with the rule, 614–667 ms without it, two runs each).

Before: per customer, "also registered by" and "first".

![Before: partner page](docs/screenshots/round2-partner-page.png)

After: per deal, kept, lost or needs a decision.

![After: sample partner](docs/screenshots/round2-claims-fjord.png)
![After: a partner from the full export](docs/screenshots/round2-claims-partner.png)
![After: overview](docs/screenshots/round2-claims-overview.png)

### Step 5: a link per partner

Each partner has a secret link, `/p/<token>`, to a page with only its own deals
and a status per deal: kept, lost to another partner, or needs a decision.

- **The token** is 24 random bytes from `crypto.randomBytes`, 32 characters in the
  URL. It isn't based on the name, so it can't be guessed. A partner gets one the
  first time the overview shows it, and keeps it after new imports. The overview
  has a link to each partner's page, to copy and send.
- **What the partner sees** comes only from its own rows. The customer name is its
  own spelling, and the domain is its own, even when the overview links a row to a
  domain from someone else's row. Other partners are never named. "Kept" also
  covers deals nobody else submitted, so the page doesn't reveal whether there was
  competition. A test checks that no other partner's name or spelling ends up on
  the page. With curl I checked the HTML and the data Next sends along.
- **An unknown token** and a malformed one both give a 404. A malformed one never
  reaches the database.
- **The page isn't indexed** (`noindex`) and sends no referrer, so the link
  doesn't end up in a search engine or in another site's logs.
- **The rest needs the vendor password.** Without that, a partner could remove
  `/p/<token>` from its link and see every partner's deals and links. `proxy.ts`
  only lets through reading a `/p/` page. Everything else needs HTTP Basic auth
  with `ADMIN_PASSWORD`; without a password it is open in `next dev` and closed in
  production. The upload action checks the password itself too, as the Next.js
  docs advise, because a server action can be posted to any path. Checked with
  curl on a production build: overview, import report and partner admin pages
  401 without the password and 200 with it; a partner link 200 without it; a POST
  to a partner link 401. Uploading with the password works in the browser.
- The page of the largest partner (1,186 deals) loads in 0.74–0.87 s (778 kB).

The new table came with **migrations** (feedback point 5). The schema is now
`db/migrations/001_registrations.sql`, the links are `002_partner_links.sql`.
`npm run migrate` runs what hasn't run yet; `import`, `dev` and `start` do that
first. On my round-1 database the 50,018 rows were still there afterwards, also
after recreating the container. On an empty Postgres, migrate and import work
from scratch.

The **database tests no longer skip** when Postgres is down (feedback point 3):
they fail with a message, unless `SKIP_DB_TESTS=1` is set. I touched the
database code in this step, so this was the moment to stop a broken database
layer from passing as green.

The overview, with a link per partner:

![Overview with partner links](docs/screenshots/round2-link-overview.png)

What a partner sees:

![Partner page, sample](docs/screenshots/round2-link-sample.png)
![Partner page, full export](docs/screenshots/round2-link-partner.png)

### Before and after

**Step 2, review comments.** An unexpected error (here a database constraint)
showed the database's own message. Now it gets a fixed one and the details go to
the log.

![Before: the database's message](docs/screenshots/round2-error-before.png)
![After: a fixed message](docs/screenshots/round2-error-after.png)

An amount like `8.500` was read as 8500 for every partner. Now it follows the
separator the partner uses elsewhere (Northwind writes `1.250,50`), and is left
empty with a warning when there is nothing to go on (Bluepeak).

![Before: 8.500 guessed as 8500](docs/screenshots/round2-amounts-before.png)
![After: guessed only with evidence](docs/screenshots/round2-amounts-after.png)

**Step 5, the upload limit after the vendor password.** A 12.6 MB file.

![Before: the page crashes](docs/screenshots/round2-upload-13mb-before.png)
![After: imported](docs/screenshots/round2-upload-13mb-after.png)

**Break test.** A file with `;` between the columns, and a Latin-1 file that was
imported as `Soci�t�`.

![Before: semicolons](docs/screenshots/round2-semicolon-before.png)
![After: semicolons](docs/screenshots/round2-semicolon-after.png)
![Before: Latin-1 imported with broken letters](docs/screenshots/round2-latin1-page-before.png)
![After: Latin-1 refused](docs/screenshots/round2-latin1-after.png)

### Break test

Before handing this in I had a second assistant session try to break the app,
without telling it what I expected to hold. Everything below was reproduced first,
then fixed with the failing test as its own commit.

| Found | Now |
|---|---|
| Uploads between 10 and 20 MB crashed the page. The vendor password from step 5 brought Next's 10 MB proxy limit along. | Limit raised; an 18.9 MB file (150,000 rows) imports in 5.3 s on a production build. |
| `npm run dev`, `migrate`, `import` with Postgres down printed a raw stack, and the pool had no timeout. | One line: `Postgres is not reachable at localhost:5433. Start it with: docker compose up -d`. Gives up after 5 s. |
| A Latin-1 file was imported as `Soci�t�`; UTF-16 gave "Missing columns". | Refused: "not UTF-8 text, save it as CSV UTF-8". |
| A NUL character gave "unexpected error". | Refused as not a text file. |
| A file with `;` or tabs, or capitalised column names, only got "Missing columns". | Capitals are fine; for `;` and tabs the message says so. A column that appears twice is refused. |
| The line number was off after blank lines or a field over several lines. | Taken from the parser. |
| Three uploads of the same file at once: two got "unexpected error". | They wait for each other. |
| Three migrations at once on an empty database: two failed. | Run under a lock. |

What held up: every way around the vendor password it tried (path tricks like
`/p/../import`, encoded paths, header tricks, other methods, posting the server
action to a partner page), and every partner page of the full export searched for
other partners' names.

Left as is:

- **A row with too many or too few fields refuses the whole file.** The message
  gives the line. Guessing which column was meant is worse than asking for a fixed file.
- **When the database is down, pages show Next's own error page** ("This page
  couldn't load"). It shows nothing internal, so I didn't add my own.
- **`/p/%ff` gives a 500 instead of a 404.** Next refuses the malformed address
  before our code runs. Nothing leaks.
- **No rate limit on the password.** Belongs in front of the app (the proxy or
  host), not in it.

### Round-1 feedback points I didn't change

Janis wrote that none of them needed fixing in round 2 unless I ran into them.

- **Subdomains, and formats like `3 Nov 2026`, `€8.500` and `15k`.** Not in the
  full export (only `www.`, and amounts as `12000` or `12,000.00`), so I left
  them alone.
- **Linter, formatter, CI.** Not needed for this round. `npm test` and
  `npm run typecheck` are the checks.
- **The student email in old commits.** New commits use the GitHub no-reply
  address. Rewriting the existing history would mean a force push to `main`,
  which I'd rather decide together.

## Choices

- **Store every row, merge when reading.** The table has one row per CSV line,
  with the raw values, the clean values and the problems. Deduplication happens
  in `lib/deals.ts` when the page loads. Nothing is thrown away: if the grouping
  rules change, the page just shows the new result. If the cleaning rules change,
  the raw rows are still there to import again.
- **Rules as plain functions.** `lib/normalize.ts` has no database or framework in
  it, so every rule can be tested on its own. `lib/deals.test.ts` runs on the
  real sample file and checks the full result. `lib/store.test.ts` runs against
  Postgres.
- **Plain SQL with `pg`, no ORM.** One table and two queries don't need an ORM.
  A whole file goes in with one `insert ... select from jsonb_to_recordset`,
  inside a transaction. The table itself also refuses an imported row without a
  partner or customer, so a bug in the import can't sneak one in.
- **`csv-parse` instead of splitting on commas.** `"Orrin, Vale & Co"` and
  `"12,000.00"` have commas inside quotes.
- **Upload yes, editing no.** Partners send new exports, so uploading one is part
  of "importing". Editing deals is not: the list shows what partners submitted,
  and changing that by hand would make it unclear which version is true.
  Several files can be imported; the latest submission still wins, across files.
- **The first submitter keeps the deal** (round 2, rule confirmed by Janis). A
  conflict is the same customer and the same deal name after cleaning. Each
  partner's first submission counts, by day, because most dates have no time. On
  the same day, or when a date is missing, nobody wins: a person decides.
- **Dates on screen as "5 Nov 2026".** That can't be misread, unlike 05/11.
- **Hardly any styling.** It's a list, the point is that the data is right.

## With more time

- A way to record the decision for a same-day deal, so it stops showing up.
- Let someone resolve warnings in the app (confirm a date, fill in a currency).
- A history of imports, and a way to remove a file that was imported by mistake.
- Real vendor accounts instead of one shared password, and uploads stored under
  a server-made id instead of the file name, so one person's `deals.csv` can't
  replace another's.
- Store the grouped result after each import instead of grouping per request,
  once there are a few hundred thousand rows (50,000 takes under a second now).
- A button to replace a partner's link, for when one is sent to the wrong person.

## Time spent

About an hour of my own time:

- 30 minutes working out the logic myself: the rules, the flow, how I wanted it set up
- 15 minutes on the page
- 15 minutes testing and trying to break it

Plus going through the review and the fixes afterwards.

Without an AI assistant I estimate this would have taken me 5 to 7.5 hours,
which is about the time the brief mentions.

Round 2 took about 1 to 1.5 hours of my own time:

- 15 to 30 minutes reading the brief and the feedback, asking the questions, setting up the plan
- 30 to 40 minutes building with the assistant, step by step, one pull request per follow-up
- 15 to 30 minutes testing it myself and trying to break it

The brief estimated about 3 hours.
