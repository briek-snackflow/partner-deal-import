import { companyKey, textKey } from "./normalize.ts";
import type { Registration } from "./registration.ts";

/** A registration that passed the import, so partner and customer are known. */
export type ImportedRegistration = Registration & {
  status: "imported";
  partnerKey: string;
  partnerName: string;
  customerKey: string;
};

export type Deal = {
  /** The name to show for the customer, chosen from all partners' spellings. */
  customerName: string;
  /** The submission that counts: the latest one. */
  current: ImportedRegistration;
  /** All submissions of this deal, newest first. */
  submissions: ImportedRegistration[];
  /** Whether this partner keeps the deal, when other partners submitted it too. */
  claim: Claim;
};

/** Another partner that submitted the same deal, with the day of its first submission. */
export type Rival = { partnerName: string; firstSubmittedAt: Date | null };

/**
 * The first partner to submit a deal keeps it. The same deal is the same customer
 * and the same deal name after cleaning. Dates have no time, so on the same day
 * nobody wins: that needs a decision, and so does a deal where a date is missing.
 */
export type Claim =
  | { outcome: "only" }
  | { outcome: "kept"; others: Rival[] }
  | { outcome: "lost"; to: Rival[] }
  | { outcome: "same day"; with: Rival[] }
  | { outcome: "no date"; others: Rival[] };

export type PartnerDeals = { partnerKey: string; partnerName: string; deals: Deal[] };

function isImported(r: Registration): r is ImportedRegistration {
  return r.status === "imported" && !!r.partnerKey && !!r.partnerName && !!r.customerKey;
}

/**
 * Oldest first. Compares submission date, then import order (a later import wins
 * a tie), then file and line. That's a total order, so the winner never depends
 * on the order the rows happen to arrive in. A row without a date is oldest.
 */
export function bySubmission(a: Registration, b: Registration): number {
  return (
    (a.submittedAt?.getTime() ?? -Infinity) - (b.submittedAt?.getTime() ?? -Infinity) ||
    a.importOrder - b.importOrder ||
    a.sourceFile.localeCompare(b.sourceFile) ||
    a.rowNumber - b.rowNumber
  );
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return groups;
}

const hasNormalCapitals = (s: string) => s !== s.toLowerCase() && s !== s.toUpperCase();

/**
 * Which spelling to show for a name that was written in several ways:
 * 1. the name used most often, ignoring case and spaces;
 * 2. of its spellings, one with normal capitals over all-lowercase or ALL CAPS;
 * 3. then the spelling used most often.
 * Remaining ties go to the shortest, then alphabetical, so the order of the rows
 * never changes the result. "Halvern Logistics" beats "halvern logistics" and
 * "Halvern Logistics BV"; "Pinecrest Analytics" beats "Pinecrest Analytics Inc.".
 */
export function displayName(spellings: string[]): string {
  const tieBreak = (a: string, b: string) => a.length - b.length || a.localeCompare(b);
  const best = <T>(items: T[], compare: (a: T, b: T) => number) => [...items].sort(compare)[0];

  const names = [...groupBy(spellings, (s) => textKey(s) ?? s).values()];
  const name = best(names, (a, b) => b.length - a.length || tieBreak(a[0], b[0]));
  const variants = [...groupBy(name, (s) => s).values()];
  return best(
    variants,
    (a, b) =>
      Number(hasNormalCapitals(b[0])) - Number(hasNormalCapitals(a[0])) || b.length - a.length || tieBreak(a[0], b[0]),
  )[0];
}

/**
 * A row without a usable domain has a name key ("name:halvern logistics").
 * If the rows that do have a domain agree on exactly one domain for that company
 * name, the row is linked to it. With several candidate domains it stays apart:
 * better a missed duplicate than two companies merged by mistake.
 */
export function linkNamesToDomains(rows: ImportedRegistration[]): ImportedRegistration[] {
  const domainsPerName = new Map<string, Set<string>>();
  for (const r of rows) {
    const name = companyKey(r.company);
    if (!name || !r.domain) continue;
    domainsPerName.set(name, (domainsPerName.get(name) ?? new Set()).add(r.domain));
  }
  return rows.map((r) => {
    if (!r.customerKey.startsWith("name:")) return r;
    const domains = domainsPerName.get(r.customerKey.slice("name:".length));
    if (domains?.size !== 1) return r;
    const [domain] = domains;
    return { ...r, customerKey: domain, problems: [...r.problems, `linked to ${domain} by company name`] };
  });
}

const DAY = 24 * 60 * 60 * 1000;
/** Only the day counts: most dates have no time, so 08:00 doesn't beat 17:30. */
const dayOf = (date: Date) => Math.floor(date.getTime() / DAY);

/**
 * For each deal (customer + deal name, across partners): every partner that
 * submitted it, with the day of its first dated submission, or null without one.
 */
function firstSubmissions(rows: ImportedRegistration[]): Map<string, Map<string, Date | null>> {
  const perDeal = new Map<string, Map<string, Date | null>>();
  for (const r of [...rows].sort(bySubmission)) {
    const key = `${r.customerKey}|${r.dealKey}`;
    const partners = perDeal.get(key) ?? new Map<string, Date | null>();
    // Sorted oldest first, undated rows before dated ones: keep the first date we see.
    if (!partners.get(r.partnerKey)) partners.set(r.partnerKey, r.submittedAt);
    perDeal.set(key, partners);
  }
  return perDeal;
}

function claimFor(partnerKey: string, partners: Map<string, Date | null>, nameOf: (key: string) => string): Claim {
  const own = partners.get(partnerKey) ?? null;
  const others: Rival[] = [...partners]
    .filter(([key]) => key !== partnerKey)
    .map(([key, firstSubmittedAt]) => ({ partnerName: nameOf(key), firstSubmittedAt }))
    .sort((a, b) => a.partnerName.localeCompare(b.partnerName));

  if (others.length === 0) return { outcome: "only" };
  if (!own || others.some((o) => !o.firstSubmittedAt)) return { outcome: "no date", others };

  const earliest = Math.min(dayOf(own), ...others.map((o) => dayOf(o.firstSubmittedAt!)));
  const first = others.filter((o) => dayOf(o.firstSubmittedAt!) === earliest);
  if (dayOf(own) > earliest) return { outcome: "lost", to: first };
  if (first.length > 0) return { outcome: "same day", with: first };
  return { outcome: "kept", others };
}

export function groupDeals(registrations: Registration[]): PartnerDeals[] {
  const rows = linkNamesToDomains(registrations.filter(isImported));

  const partnerNames = new Map(
    [...groupBy(rows, (r) => r.partnerKey)].map(([key, rs]) => [key, displayName(rs.map((r) => r.partnerName))]),
  );
  const customerNames = new Map(
    [...groupBy(rows, (r) => r.customerKey)].map(([key, rs]) => [
      key,
      displayName(rs.map((r) => r.company ?? key.replace(/^name:/, ""))),
    ]),
  );
  const submittedBy = firstSubmissions(rows);
  const nameOf = (partnerKey: string) => partnerNames.get(partnerKey) ?? partnerKey;

  return [...groupBy(rows, (r) => r.partnerKey)]
    .map(([partnerKey, partnerRows]) => {
      const sameDeal = groupBy(partnerRows, (r) => `${r.customerKey}|${r.dealKey}`);

      const deals = [...sameDeal.values()].map((submissions): Deal => {
        const sorted = [...submissions].sort(bySubmission).reverse();
        const current = sorted[0];
        const partners = submittedBy.get(`${current.customerKey}|${current.dealKey}`) ?? new Map();

        return {
          customerName: customerNames.get(current.customerKey) ?? current.customerKey,
          current,
          submissions: sorted,
          claim: claimFor(partnerKey, partners, nameOf),
        };
      });

      deals.sort((a, b) => a.customerName.localeCompare(b.customerName) || bySubmission(a.current, b.current));
      return { partnerKey, partnerName: nameOf(partnerKey), deals };
    })
    .sort((a, b) => a.partnerName.localeCompare(b.partnerName));
}
