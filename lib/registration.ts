import {
  cleanText, companyKey, emailDomain, isPersonalMailDomain, isValidEmail,
  parseAmount, parseCurrency, parseDate, parseDomain, textKey, type DateOrder, type Separator,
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
  /** Empty when the deal has no name: unnamed deals at one customer count as one. */
  dealKey: string;
  dealName: string | null;
  amount: string | null;
  currency: string | null;
  submittedAt: Date | null;
};

/** What is known about how the partner writes values, read from the whole file. */
export type Formats = { decimalSeparator?: Separator | null; dateOrder?: DateOrder | null };

export function toRegistration(raw: RawRow, sourceFile: string, rowNumber: number, formats: Formats = {}): Registration {
  const problems: string[] = [];

  const partnerName = cleanText(raw.partner);
  const company = cleanText(raw.company);

  // Lowercased: in practice nobody treats the part before @ as case sensitive.
  const email = cleanText(raw.contact_email)?.toLowerCase() ?? null;
  if (!email) problems.push("contact email is missing");
  else if (!isValidEmail(email)) problems.push(`contact email "${email}" is not valid`);

  // Who is the customer: domain first, then the email's domain, then the name.
  const domainInput = parseDomain(raw.domain);
  problems.push(...domainInput.problems);
  let domain = domainInput.value;
  const fromEmail = emailDomain(email);
  if (!domain && fromEmail) {
    if (isPersonalMailDomain(fromEmail)) {
      problems.push(`no usable domain, and ${fromEmail} is a personal mail provider, so the company name is used`);
    } else {
      domain = fromEmail;
      problems.push("no usable domain, used the email domain");
    }
  }
  // Without a domain the name is the key, marked so it can't clash with a domain.
  const nameKey = companyKey(raw.company);
  const customerKey = domain ?? (nameKey ? `name:${nameKey}` : null);

  const dealName = cleanText(raw.deal_name);
  if (!dealName) problems.push("deal name is missing");

  const amount = parseAmount(raw.amount, formats.decimalSeparator);
  const currency = parseCurrency(raw.currency);
  const date = parseDate(raw.submitted_at, formats.dateOrder);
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
