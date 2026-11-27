export type DomainPaymentStatus = "paid" | "requested" | "cancelling";

export interface DomainAccountValues {
  name: string;
  url: string | null;
  domainExpiresAt: string | null;
  domainProvider: string | null;
  hostingProvider: string | null;
  mailProvider: string | null;
  renewalDate: string | null;
  price: number | null;
  cost: number | null;
  paymentStatus: DomainPaymentStatus | null;
  notes: string | null;
}

/**
 * Splits tab-separated text (as copied from ClickUp / spreadsheets) into rows.
 * Supports quoted cells that contain tabs, newlines and escaped quotes ("").
 */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;

  const input = text.replace(/\r\n?/g, "\n");

  while (i < input.length) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        cell += char;
      }
      i++;
      continue;
    }

    if (char === '"' && cell === "") {
      inQuotes = true;
    } else if (char === "\t") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
    i++;
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((value) => value.trim() !== ""));
}

/** Parses "d/m/yy", "d/m/yyyy" or "d.m.yyyy" into "YYYY-MM-DD". */
export function parseDayMonthYear(value: string): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(
    value.trim(),
  );
  if (!match) return null;

  const yearText = match[3] ?? "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year =
    yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText);

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Parses Turkish-formatted lira amounts such as "₺6.000" or "1.100,00 TL". */
export function parseLira(value: string): number | null {
  const cleaned = value.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(cleaned)) return null;

  const [integerPart = ""] = cleaned.split(",");
  const amount = Number(integerPart.replace(/\./g, ""));
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function parsePaymentStatus(value: string): DomainPaymentStatus | null {
  const normalised = value.trim().toLocaleLowerCase("tr");
  if (!normalised) return null;
  if (normalised.startsWith("ödendi") || normalised === "paid") return "paid";
  if (normalised.startsWith("talep") || normalised === "requested")
    return "requested";
  if (normalised.includes("iptal") || normalised.includes("onaylanmadı"))
    return "cancelling";
  return null;
}

const HEADER_NAMES = new Set(["name", "task name", "isim", "ad", "firma"]);

const emptyToNull = (value: string | undefined) => {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
};

/**
 * Converts rows copied from the ClickUp domain list into domain accounts.
 * Column order: name, url, domain expiry, domain provider, hosting provider,
 * mail provider, renewal date, price, cost, payment status, notes.
 */
export function parseClickUpDomainList(text: string): DomainAccountValues[] {
  return parseTsv(text)
    .filter(
      (cells) =>
        !HEADER_NAMES.has((cells[0] ?? "").trim().toLocaleLowerCase("tr")),
    )
    .map((cells) => {
      const cell = (index: number) => cells[index] ?? "";
      return {
        name: cell(0).trim(),
        url: emptyToNull(cell(1)),
        domainExpiresAt: parseDayMonthYear(cell(2)),
        domainProvider: emptyToNull(cell(3)),
        hostingProvider: emptyToNull(cell(4)),
        mailProvider: emptyToNull(cell(5)),
        renewalDate: parseDayMonthYear(cell(6)),
        price: parseLira(cell(7)),
        cost: parseLira(cell(8)),
        paymentStatus: parsePaymentStatus(cell(9)),
        notes: emptyToNull(cells.slice(10).join("\t")),
      };
    })
    .filter((item) => item.name.length > 0);
}

/** Days from today until the given "YYYY-MM-DD" date (negative if past). */
export function daysUntil(dateKey: string, today = new Date()): number {
  const target = Date.parse(`${dateKey}T00:00:00Z`);
  const start = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return Math.round((target - start) / 86_400_000);
}
