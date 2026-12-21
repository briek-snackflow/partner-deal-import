# Partner deal import

Imports `data/deals.csv` and shows a deduplicated list of deals per partner.
The original brief is in [TASK.md](TASK.md).

## How I approached it

Before writing code I read the CSV row by row. The spec is one sentence, so the
real work is in the data. I wrote down what I saw, decided a rule for each
problem, and only then started building.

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
`Société` or `BV`. Comparing happens on the key, the screen shows the name as
the partner wrote it.

**Partner.** Key: trimmed, single spaces, lowercase. Shown with the spelling that
appears most often. A row without a partner is rejected, because there is no one
to give the deal to.

**Customer.** A company name is unreliable, a domain is better. Domain key:
lowercase, without `https://`, without `www.`, without a path or trailing slash.
`www` is removed rather than added: it is the name of a web server, not of the
company, and email addresses never have it. If the domain is empty I take the
domain from the contact email. If that is empty too I fall back to the company
name. If there is nothing at all, the row is rejected. On screen the customer
gets the spelling that appears most often across all partners, the same rule as
for partners. Otherwise the latest row would show `halvern logistics ` in lowercase.
The raw spelling stays visible in the submission history.

**Same deal (duplicate within one partner).** Same partner key, same customer key
and same deal name (lowercase, spaces cleaned up). The deal name is needed because
of Tessaly. I don't do fuzzy matching on deal names (`licence` vs `license`):
those differences only happen between different partners in this file.
The latest submission wins (by date, then by position in the file). Older
submissions are kept as history.

**Same customer at two partners (conflict).** Matched on customer key, not deal
name, because partners name the same deal differently. The deal stays on both
partners' lists with a note "also registered by X on date". The app does not
decide who gets the deal, that is a business decision.

**Dates.** Stored once as a real timestamp. Formatting is a display concern.
`05/11/2026` is read as day/month, because then every date in the file falls in
November. When both day and month are 12 or lower the row gets a warning
"read as day/month", so a person can check it (this also catches `04/05/2026`).
An impossible date becomes empty with a warning. A row without a date never wins
from a row with a date.

**Amount.** If both `.` and `,` appear, the last one is the decimal separator.
If only one appears and exactly three digits follow, it is a thousands separator.
Stored as `numeric`. Different currencies are never added together.
An empty amount, `0` or an empty currency gives a warning. I don't guess a currency.

**Email.** Lowercased. Invalid or empty: keep the raw value and add a warning.

**Bad rows.** Rejected only when the partner or the customer is missing.
Everything else is imported with warnings. An import report lists both.

**Text.** Stored as it comes in. SQL uses parameters and React escapes output,
so `<Q1 2027>` and `O'Dwyer` just show up as text.

### Expected result

Checked by hand before building:

- Lumen Consulting: 4 rows, 3 deals
- Fjord Digital: 5 rows, 4 deals
- Castellan Group: 4 rows, 4 deals
- Redwood Advisory: 4 rows, 4 deals
- 1 row rejected (no partner)

### Plan

1. This README: what I saw and the rules
2. Next.js, Postgres (docker compose) and the schema
3. Normalising as small functions, with tests for each rule
4. Import script that stores every row with its status and warnings
5. Page with deals per partner, and an import report
6. Finish the README: how to run, choices, what's next, time spent
