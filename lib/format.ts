// "5 Nov 2026": can't be misread as day/month or month/day.
export function formatDate(date: Date | null): string {
  if (!date) return "no date";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

export function formatAmount(amount: string | null, currency: string | null): string {
  if (amount === null) return "no amount";
  if (!currency) return `${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2 })} (no currency)`;
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(amount));
}
