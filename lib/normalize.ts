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

/** "https://www.Halvern.example/" -> "halvern.example" */
export function domainKey(value: string | undefined): string | null {
  let domain = textKey(value);
  if (!domain) return null;
  domain = domain.replace(/^[a-z]+:\/\//, ""); // scheme
  domain = domain.split("/")[0];                // path
  domain = domain.replace(/^www\./, "").replace(/\.$/, "");
  return domain === "" ? null : domain;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Domain part of a valid email address, as a domain key. */
export function emailDomain(email: string | null): string | null {
  if (!email || !isValidEmail(email)) return null;
  return domainKey(email.split("@")[1]);
}

type Parsed<T> = { value: T | null; problem?: string };

/**
 * "12,000.00" -> "12000.00", "8.500,00" -> "8500.00", "8500.50" -> "8500.50".
 * Returned as a string so no precision is lost on the way to Postgres numeric.
 */
export function parseAmount(raw: string | undefined): Parsed<string> {
  const text = (raw ?? "").replace(/\s/g, "");
  if (text === "") return { value: null, problem: "amount is missing" };
  if (!/^-?[\d.,]+$/.test(text)) return { value: null, problem: `amount "${raw}" is not a number` };

  let normalized: string;
  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");

  if (lastDot !== -1 && lastComma !== -1) {
    // Both appear: the last one is the decimal separator.
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = text.split(thousands).join("").replace(decimal, ".");
  } else if (lastDot !== -1 || lastComma !== -1) {
    // Only one kind: three digits after it means thousands ("12,000", "8.500").
    const sep = lastDot !== -1 ? "." : ",";
    const parts = text.split(sep);
    const isThousands = parts.length > 2 || parts[parts.length - 1].length === 3;
    normalized = isThousands ? parts.join("") : parts.join(".");
  } else {
    normalized = text;
  }

  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return { value: null, problem: `amount "${raw}" is not a number` };
  if (amount === 0) return { value: "0.00", problem: "amount is 0" };
  return { value: amount.toFixed(2) };
}

export function parseCurrency(raw: string | undefined): Parsed<string> {
  const code = (raw ?? "").trim().toUpperCase();
  if (code === "") return { value: null, problem: "currency is missing" };
  if (!/^[A-Z]{3}$/.test(code)) return { value: null, problem: `currency "${raw}" is not a 3-letter code` };
  return { value: code };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Returns a Date only if the day really exists (no 2026-13-01 or 31/02). */
function utcDate(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return exists ? date : null;
}

/**
 * Accepts 2026-11-03, 2026-11-04T09:15:00Z, 05/11/2026 (day/month) and "Nov 6, 2026".
 * A date without a time is stored as midnight UTC.
 */
export function parseDate(raw: string | undefined): Parsed<Date> {
  const text = (raw ?? "").trim();
  if (text === "") return { value: null, problem: "date is missing" };
  const invalid = { value: null, problem: `date "${text}" does not exist` };

  let m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const date = utcDate(+m[1], +m[2], +m[3]);
    return date ? { value: date } : invalid;
  }

  m = text.match(/^(\d{4})-(\d{2})-(\d{2})T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/);
  if (m) {
    const date = new Date(text);
    return utcDate(+m[1], +m[2], +m[3]) && !isNaN(date.getTime()) ? { value: date } : invalid;
  }

  m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const [day, month, year] = [+m[1], +m[2], +m[3]];
    const date = utcDate(year, month, day);
    if (!date) return invalid;
    const ambiguous = day <= 12 && month <= 12 && day !== month;
    return ambiguous ? { value: date, problem: `date "${text}" read as day/month` } : { value: date };
  }

  m = text.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/);
  if (m) {
    const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    const date = month > 0 ? utcDate(+m[3], month, +m[2]) : null;
    return date ? { value: date } : invalid;
  }

  return { value: null, problem: `date "${text}" has an unknown format` };
}
