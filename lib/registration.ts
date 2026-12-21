import {
  cleanText, companyKey, emailDomain, isPersonalMailDomain, parseDomain, isValidEmail, parseAmount, parseCurrency, parseDate, textKey,
} from "./normalize.ts";

export type RawRow = Record<string, string>;

/** One CSV row after reading. Rejected rows are kept too, for the import report. */
export type Registration = {
  sourceFile: string;
  /** Line in the file, header = line 1. */
  rowNumber: number;
  /** Higher = imported later. The database id once stored, the line number before. */
  importOrder: number;
  raw: RawRow;
  status: "imported" | "rejected";
  problems: string[];
  partnerKey: string | null;
  partnerName: string | null;
  customerKey: string | null;
  company: string | null;
  domain: string | null;
  contactEmail: string | null;
  dealKey: string | null;
  dealName: string | null;
  amount: string | null;
  currency: string | null;
  submittedAt: Date | null;
};

export function toRegistration(raw: RawRow, sourceFile: string, rowNumber: number): Registration {
  const problems: string[] = [];
  const note = (problem?: string) => { if (problem) problems.push(problem); };

  const partnerName = cleanText(raw.partner);
  const company = cleanText(raw.company);

  const email = textKey(raw.contact_email);
  if (!email) note("contact email is missing");
  else if (!isValidEmail(email)) note(`contact email "${email}" is not valid`);

  // Who is the customer: domain first, then the email's domain, then the name.
  const domainInput = parseDomain(raw.domain);
  problems.push(...domainInput.problems);
  let domain = domainInput.value;
  const fromEmail = emailDomain(email);
  if (!domain && fromEmail) {
    if (isPersonalMailDomain(fromEmail)) {
      note(`no usable domain, and ${fromEmail} is a personal mail provider, so the company name is used`);
    } else {
      domain = fromEmail;
      note("no usable domain, used the email domain");
    }
  }
  // Without a domain the name is the key, marked so it can't clash with a domain.
  const nameKey = companyKey(raw.company);
  const customerKey = domain ?? (nameKey ? `name:${nameKey}` : null);

  const dealName = cleanText(raw.deal_name);
  if (!dealName) note("deal name is missing");

  const amount = parseAmount(raw.amount);
  const currency = parseCurrency(raw.currency);
  const date = parseDate(raw.submitted_at);
  problems.push(...amount.problems, ...currency.problems, ...date.problems);

  // Only these two make a row unusable. Everything else is a warning.
  const rejections: string[] = [];
  if (!partnerName) rejections.push("partner is missing");
  if (!customerKey) rejections.push("customer is missing (no domain, email or company)");

  return {
    sourceFile,
    rowNumber,
    importOrder: rowNumber,
    raw,
    status: rejections.length ? "rejected" : "imported",
    problems: [...rejections, ...problems],
    partnerKey: textKey(raw.partner),
    partnerName,
    customerKey,
    company,
    domain,
    contactEmail: email,
    dealKey: textKey(raw.deal_name) ?? "",
    dealName,
    amount: amount.value,
    currency: currency.value,
    submittedAt: date.value,
  };
}
