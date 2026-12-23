import { displayName, type Deal } from "./deals.ts";

export type PartnerStatus = "kept" | "lost" | "needs a decision";

export type PartnerDealView = {
  customer: string;
  domain: string | null;
  dealName: string | null;
  amount: string | null;
  currency: string | null;
  submittedAt: Date | null;
  status: PartnerStatus;
};

const STATUS: Record<Deal["claim"]["outcome"], PartnerStatus> = {
  only: "kept",
  kept: "kept",
  lost: "lost",
  "same day": "needs a decision",
  "no date": "needs a decision",
};

/**
 * What a partner may see of one of its deals. Only from its own submissions:
 * the customer name and domain are the ones the partner sent, not the ones
 * chosen from all partners' rows, and other partners are never named. "kept"
 * doesn't say whether anyone else submitted the deal.
 */
export function partnerView(deal: Deal): PartnerDealView {
  const { current, submissions } = deal;
  const names = submissions.flatMap((s) => (s.company ? [s.company] : []));
  return {
    customer: names.length ? displayName(names) : (current.domain ?? "no company name"),
    domain: current.domain,
    dealName: current.dealName,
    amount: current.amount,
    currency: current.currency,
    submittedAt: current.submittedAt,
    status: STATUS[deal.claim.outcome],
  };
}
