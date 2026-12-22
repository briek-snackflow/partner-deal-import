// Small, pure functions that turn one raw CSV value into a clean value or a
// comparison key. Each one follows a rule from the README.

/** Trim and collapse whitespace. Empty becomes null. */
export function cleanText(value: string | undefined): string | null {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text === "" ? null : text;
}

/** Key for comparing names: clean text in lowercase. Never shown on screen. */
export function textKey(value: string | undefined): string | null {
  return cleanText(value)?.toLowerCase() ?? null;
}

/** Legal forms at the end of a company name, ignored when comparing names. */
const LEGAL_FORMS = new Set([
  "bv", "nv", "bvba", "vzw", "srl", "sa", "sas", "inc", "ltd", "llc", "gmbh", "ag", "plc", "co", "corp", "limited",
]);

/**
 * Key for comparing company names: no accents, no punctuation, no legal form.
 * "Pinecrest Analytics Inc." and "pinecrest analytics" -> "pinecrest analytics".
 */
export function companyKey(value: string | undefined | null): string | null {
  const text = textKey(value ?? undefined);
  if (!text) return null;
  const words = text
    .normalize("NFD").replace(/\p{M}/gu, "")   // é -> e
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ");
  while (words.length > 1 && LEGAL_FORMS.has(words[words.length - 1])) words.pop();
  return words.join(" ") || null;
}

/** A parsed value plus what was wrong or doubtful about it. */
export type Parsed<T> = { value: T | null; problems: string[] };

const ok = <T>(value: T, ...problems: string[]): Parsed<T> => ({ value, problems });
const fail = (problem: string): Parsed<never> => ({ value: null, problems: [problem] });

/** Labels of letters, digits and hyphens, separated by dots, ending in a letter TLD. */
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/;

/**
 * "https://www.Halvern.example:443/about?x=1" -> "halvern.example".
 * Anything that isn't a hostname after cleaning ("N/A", "-", "tbd") is ignored
 * with a warning, so it can't become a customer key that unrelated rows share.
 */
export function parseDomain(raw: string | undefined): Parsed<string> {
  const text = textKey(raw);
  if (!text) return { value: null, problems: [] };
  let host = text.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // scheme
  host = host.split(/[/?#]/)[0];                             // path, query, fragment
  host = host.slice(host.lastIndexOf("@") + 1);              // user@
  host = host.replace(/:\d+$/, "").replace(/\.$/, "").replace(/^www\./, "");
  return HOSTNAME.test(host) ? ok(host) : fail(`domain "${cleanText(raw)}" is not a domain, ignored`);
}

export function domainKey(raw: string | undefined): string | null {
  return parseDomain(raw).value;
}

/** Longest address email allows (RFC 5321). Also keeps the pattern below cheap. */
const MAX_EMAIL_LENGTH = 254;

export function isValidEmail(value: string): boolean {
  // Domain parts can't contain a dot themselves, so there is only one way to
  // match and no backtracking over every "." of a long value.
  return value.length <= MAX_EMAIL_LENGTH && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value);
}

/** Domain part of a valid email address, as a domain key. */
export function emailDomain(email: string | null): string | null {
  if (!email || !isValidEmail(email)) return null;
  return domainKey(email.split("@")[1]);
}

/**
 * Mail providers anyone can sign up with: their domain says nothing about the
 * company. Not complete, but it covers the big ones and the Belgian ISPs.
 */
const PERSONAL_MAIL = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "yahoo.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com",
  "gmx.com", "gmx.net", "mail.com", "zoho.com", "yandex.com",
  "hotmail.be", "outlook.be", "live.be", "telenet.be", "skynet.be", "proximus.be", "scarlet.be",
]);

export function isPersonalMailDomain(domain: string): boolean {
  return PERSONAL_MAIL.has(domain);
}

/** numeric(14, 2) holds 12 digits before the decimal point. */
const MAX_INTEGER_DIGITS = 12;

export type Separator = "." | ",";
const otherSeparator = (s: Separator): Separator => (s === "." ? "," : ".");

/**
 * What the separators in one amount tell us. Either which one is the decimal
 * separator in this value and which convention that implies, or "either" when
 * one separator before exactly three digits could mean both ("8.500").
 */
type SeparatorReading =
  | { kind: "known"; decimal: Separator | null; convention: Separator | null }
  | { kind: "either"; separator: Separator };

function readSeparators(body: string): SeparatorReading {
  const dots = body.split(".").length - 1;
  const commas = body.split(",").length - 1;
  if (dots > 0 && commas > 0) {
    const decimal = body.lastIndexOf(".") > body.lastIndexOf(",") ? "." : ",";
    return { kind: "known", decimal, convention: decimal };
  }
  if (dots + commas === 0) return { kind: "known", decimal: null, convention: null };
  const separator: Separator = dots ? "." : ",";
  // Repeated ("1,234,567"): only thousands. So the other one is for decimals.
  if (dots + commas > 1) return { kind: "known", decimal: null, convention: otherSeparator(separator) };
  const [before, after] = body.split(separator);
  if (after.length === 3 && /^[1-9]\d{0,2}$/.test(before)) return { kind: "either", separator };
  return { kind: "known", decimal: separator, convention: separator };
}

/**
 * Which separator a partner uses for decimals, read from the amounts that can
 * only mean one thing. Null when there is no such amount, or when they disagree.
 */
export function detectDecimalSeparator(values: string[]): Separator | null {
  const seen = new Set<Separator>();
  for (const value of values) {
    const body = value.replace(/\s/g, "").replace(/^-/, "");
    if (!/^\d[\d.,]*$/.test(body)) continue;
    const reading = readSeparators(body);
    if (reading.kind === "known" && reading.convention) seen.add(reading.convention);
  }
  return seen.size === 1 ? [...seen][0] : null;
}

/**
 * "12,000.00" -> "12000.00", "8.500,00" -> "8500.00", "8500.50" -> "8500.50".
 *
 * Built on strings, never through Number(), so no precision is lost on the way
 * to Postgres numeric. Rules:
 * - Both "." and "," present: the last one is the decimal separator.
 * - One kind, several times ("1,234,567"): thousands separators.
 * - One kind, once, before exactly 3 digits after 1-3 non-zero digits ("8.500"):
 *   could be either. Decided by `decimalSeparator`, the convention the partner
 *   uses elsewhere in the file. Without it the value is left empty, not guessed.
 * - Thousands groups must really be groups of three ("1,2,3" is refused).
 * - More than 2 decimals is refused, unless the extra ones are zeros ("0.500").
 */
export function parseAmount(raw: string | undefined, decimalSeparator: Separator | null = null): Parsed<string> {
  const text = (raw ?? "").replace(/\s/g, "");
  if (text === "") return fail("amount is missing");
  const notANumber = fail(`amount "${raw}" is not a number`);

  const match = text.match(/^(-?)(\d[\d.,]*)$/);
  if (!match) return notANumber;
  const [, sign, body] = match;

  const reading = readSeparators(body);
  let decimal: Separator | null;
  if (reading.kind === "known") decimal = reading.decimal;
  else if (decimalSeparator) decimal = decimalSeparator === reading.separator ? reading.separator : null;
  else return fail(`amount "${raw}": can't tell if "${reading.separator}" separates thousands or decimals`);

  const parts = decimal ? body.split(decimal) : [body];
  if (parts.length > 2) return notANumber;
  const [integerPart, decimalPart = ""] = parts;

  const groups = integerPart.split(/[.,]/);
  const validGroups =
    groups.length === 1
      ? /^\d+$/.test(groups[0])
      : /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g));
  if (!validGroups || !/^\d*$/.test(decimalPart)) return notANumber;
  if (/[1-9]/.test(decimalPart.slice(2))) return fail(`amount "${raw}" has more than 2 decimals`);

  const integer = groups.join("").replace(/^0+(?=\d)/, "");
  if (integer.length > MAX_INTEGER_DIGITS) return fail(`amount "${raw}" is too large`);
  const decimals = decimalPart.slice(0, 2).padEnd(2, "0");

  if (/^0+$/.test(integer) && decimals === "00") return ok("0.00", "amount is 0");
  return sign ? ok(`-${integer}.${decimals}`, "amount is negative") : ok(`${integer}.${decimals}`);
}

export function parseCurrency(raw: string | undefined): Parsed<string> {
  const code = (raw ?? "").trim().toUpperCase();
  if (code === "") return fail("currency is missing");
  if (!/^[A-Z]{3}$/.test(code)) return fail(`currency "${raw}" is not a 3-letter code`);
  return ok(code);
}

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/** "Nov", "Nov." and "November" -> 11. Anything else -> 0. */
function monthNumber(name: string): number {
  const lower = name.toLowerCase().replace(/\.$/, "");
  return MONTHS.findIndex((m) => m === lower || m.slice(0, 3) === lower || (m === "september" && lower === "sept")) + 1;
}

/** Returns a Date only if the day really exists (no 2026-13-01 or 31/02). */
function utcDate(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date : null;
}

/**
 * Accepts 2026-11-03, 2026-11-04T09:15:00Z, 05/11/2026 and "Nov 6, 2026".
 * Slash dates follow `order` when the partner's other dates show it. Without it
 * they are read as day/month, with a warning when they could be either.
 * A date without a time is stored as midnight UTC. A time without a time zone is
 * refused: it would be a guess which moment it means.
 */
/** How a partner writes slash dates: 05/11/2026 is day/month or month/day. */
export type DateOrder = "day/month" | "month/day";

/**
 * Read from the slash dates that can only mean one thing: a first number above 12
 * is a day, a second number above 12 is a day too. Null without such a date, or
 * when the evidence disagrees.
 */
export function detectDateOrder(values: string[]): DateOrder | null {
  const seen = new Set<DateOrder>();
  for (const value of values) {
    const m = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/\d{4}$/);
    if (!m) continue;
    if (+m[1] > 12 && +m[2] <= 12) seen.add("day/month");
    if (+m[2] > 12 && +m[1] <= 12) seen.add("month/day");
  }
  return seen.size === 1 ? [...seen][0] : null;
}

export function parseDate(raw: string | undefined, order: DateOrder | null = null): Parsed<Date> {
  const text = (raw ?? "").trim();
  if (text === "") return fail("date is missing");
  const invalid = fail(`date "${text}" does not exist`);

  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const date = utcDate(+m[1], +m[2], +m[3]);
    return date ? ok(date) : invalid;
  }

  m = text.match(/^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/);
  if (m) {
    const date = new Date(text);
    return utcDate(+m[1], +m[2], +m[3]) && !isNaN(date.getTime()) ? ok(date) : invalid;
  }

  m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    // When the partner's other dates show the order, follow it without a warning.
    if (order) {
      const [day, month] = order === "day/month" ? [+m[1], +m[2]] : [+m[2], +m[1]];
      const date = utcDate(+m[3], month, day);
      return date ? ok(date) : invalid;
    }
    const [day, month, year] = [+m[1], +m[2], +m[3]];
    if (month > 12 && day <= 12) return fail(`date "${text}" looks like month/day, not guessed`);
    const date = utcDate(year, month, day);
    if (!date) return invalid;
    const ambiguous = day <= 12 && month <= 12 && day !== month;
    return ambiguous ? ok(date, `date "${text}" read as day/month`) : ok(date);
  }

  m = text.match(/^([A-Za-z]+\.?) (\d{1,2}),? (\d{4})$/);
  if (m && monthNumber(m[1])) {
    const date = utcDate(+m[3], monthNumber(m[1]), +m[2]);
    return date ? ok(date) : invalid;
  }

  return fail(`date "${text}" has an unknown format`);
}
