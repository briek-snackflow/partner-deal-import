import { companyKey } from "./normalize.ts";
import type { Registration } from "./registration.ts";

export type Deal = {
  /** Most common spelling of the customer's name, across all partners. */
  customerName: string;
  /** The submission that counts: the latest one. */
  current: Registration;
  /** All submissions of this deal, newest first. */
  submissions: Registration[];
  /** Other partners that registered the same customer. */
  alsoRegisteredBy: { partnerName: string; firstSubmittedAt: Date | null }[];
};

export type PartnerDeals = { partnerKey: string; partnerName: string; deals: Deal[] };

/**
 * Oldest first. A row without a date counts as oldest. Ties within one file go by
 * position in the file; ties between files keep the order they were imported in.
 */
function bySubmission(a: Registration, b: Registration): number {
  const timeA = a.submittedAt?.getTime() ?? -Infinity;
  const timeB = b.submittedAt?.getTime() ?? -Infinity;
  if (timeA !== timeB) return timeA - timeB;
  return a.sourceFile === b.sourceFile ? a.rowNumber - b.rowNumber : 0;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
}

/** The spelling that appears most often; on a tie, the first one seen. */
function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/**
 * A row without a usable domain has a name key ("name:halvern logistics").
 * If the rows that do have a domain agree on exactly one domain for that company
 * name, the row is linked to it. With several candidate domains it stays apart:
 * better a missed duplicate than two companies merged by mistake.
 */
export function linkNamesToDomains(rows: Registration[]): Registration[] {
  const domainsPerName = new Map<string, Set<string>>();
  for (const r of rows) {
    const name = companyKey(r.company);
    if (!name || !r.domain) continue;
    domainsPerName.set(name, (domainsPerName.get(name) ?? new Set()).add(r.domain));
  }
  return rows.map((r) => {
    if (!r.customerKey?.startsWith("name:")) return r;
    const domains = domainsPerName.get(r.customerKey.slice("name:".length));
    if (domains?.size !== 1) return r;
    const [domain] = domains;
    return { ...r, customerKey: domain, problems: [...r.problems, `linked to ${domain} by company name`] };
  });
}

export function groupDeals(registrations: Registration[]): PartnerDeals[] {
  const imported = linkNamesToDomains(registrations.filter((r) => r.status === "imported"));
  const byPartner = groupBy(imported, (r) => r.partnerKey!);

  // For conflicts: which partners registered each customer, and when first.
  const partnersPerCustomer = new Map<string, Map<string, Date | null>>();
  for (const r of [...imported].sort(bySubmission)) {
    const partners = partnersPerCustomer.get(r.customerKey!) ?? new Map();
    if (!partners.has(r.partnerKey)) partners.set(r.partnerKey, r.submittedAt);
    partnersPerCustomer.set(r.customerKey!, partners);
  }
  const partnerNames = new Map(
    [...byPartner].map(([key, rows]) => [key, mostCommon(rows.map((r) => r.partnerName!))]),
  );
  const customerNames = new Map(
    [...groupBy(imported, (r) => r.customerKey!)].map(([key, rows]) => [
      key,
      mostCommon(rows.map((r) => r.company ?? key)),
    ]),
  );

  return [...byPartner]
    .map(([partnerKey, rows]) => {
      const sameDeal = groupBy(rows, (r) => `${r.customerKey}|${r.dealKey}`);
      const deals = [...sameDeal.values()].map((submissions): Deal => {
        const sorted = [...submissions].sort(bySubmission).reverse();
        const current = sorted[0];
        const others = partnersPerCustomer.get(current.customerKey!)!;
        return {
          customerName: customerNames.get(current.customerKey!)!,
          current,
          submissions: sorted,
          alsoRegisteredBy: [...others]
            .filter(([key]) => key !== partnerKey)
            .map(([key, firstSubmittedAt]) => ({ partnerName: partnerNames.get(key)!, firstSubmittedAt })),
        };
      });
      deals.sort((a, b) => a.customerName.localeCompare(b.customerName));
      return { partnerKey, partnerName: partnerNames.get(partnerKey)!, deals };
    })
    .sort((a, b) => a.partnerName.localeCompare(b.partnerName));
}
