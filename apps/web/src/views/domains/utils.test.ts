import { describe, expect, it } from "vitest";

import {
  daysUntil,
  parseClickUpDomainList,
  parseDayMonthYear,
  parseLira,
  parsePaymentStatus,
  parseTsv,
} from "./utils";

describe("parseTsv", () => {
  it("handles quoted cells with newlines and escaped quotes", () => {
    expect(parseTsv('a\t"line 1\n\nline ""2""\n"\nb\tc')).toEqual([
      ["a", 'line 1\n\nline "2"\n'],
      ["b", "c"],
    ]);
  });

  it("drops blank lines", () => {
    expect(parseTsv("a\tb\n\n\t\nc")).toEqual([["a", "b"], ["c"]]);
  });
});

describe("parseDayMonthYear", () => {
  it("parses short and long years", () => {
    expect(parseDayMonthYear("24/9/26")).toBe("2026-09-24");
    expect(parseDayMonthYear("1/3/2026")).toBe("2026-03-01");
    expect(parseDayMonthYear("15.12.25")).toBe("2025-12-15");
  });

  it("rejects invalid dates", () => {
    expect(parseDayMonthYear("")).toBeNull();
    expect(parseDayMonthYear("31/2/26")).toBeNull();
    expect(parseDayMonthYear("abc")).toBeNull();
  });
});

describe("parseLira", () => {
  it("parses Turkish thousands separators", () => {
    expect(parseLira("₺6.000")).toBe(6000);
    expect(parseLira("₺1.100")).toBe(1100);
    expect(parseLira("2.500,50 TL")).toBe(2500);
    expect(parseLira("₺0")).toBe(0);
    expect(parseLira("0")).toBe(0);
    expect(parseLira("")).toBeNull();
  });
});

describe("parsePaymentStatus", () => {
  it("maps ClickUp statuses", () => {
    expect(parsePaymentStatus("Ödendi")).toBe("paid");
    expect(parsePaymentStatus("Talep Edildi")).toBe("requested");
    expect(parsePaymentStatus("Onaylanmadı - İptal Edilecek")).toBe(
      "cancelling",
    );
    expect(parsePaymentStatus("")).toBeNull();
  });
});

describe("parseClickUpDomainList", () => {
  it("converts pasted ClickUp rows", () => {
    const text = [
      'example.com\thttps://www.example.com/\t24/9/26\tHostinger\tHostinger\tHostinger\t24/9/25\t₺0\t\tÖdendi\t"No charge.\n\n"',
      "Acme\thttps://acme.com.tr/\t\tBizde Değil\tVercel\t\t13/1/26\t₺6.000\t0\tTalep Edildi\t",
      "Only Name",
    ].join("\n");

    expect(parseClickUpDomainList(text)).toEqual([
      {
        name: "example.com",
        url: "https://www.example.com/",
        domainExpiresAt: "2026-09-24",
        domainProvider: "Hostinger",
        hostingProvider: "Hostinger",
        mailProvider: "Hostinger",
        renewalDate: "2025-09-24",
        price: 0,
        cost: null,
        paymentStatus: "paid",
        notes: "No charge.",
      },
      {
        name: "Acme",
        url: "https://acme.com.tr/",
        domainExpiresAt: null,
        domainProvider: "Bizde Değil",
        hostingProvider: "Vercel",
        mailProvider: null,
        renewalDate: "2026-01-13",
        price: 6000,
        cost: 0,
        paymentStatus: "requested",
        notes: null,
      },
      {
        name: "Only Name",
        url: null,
        domainExpiresAt: null,
        domainProvider: null,
        hostingProvider: null,
        mailProvider: null,
        renewalDate: null,
        price: null,
        cost: null,
        paymentStatus: null,
        notes: null,
      },
    ]);
  });

  it("skips a header row", () => {
    expect(
      parseClickUpDomainList("Name\tURL\nAcme\thttps://acme.com"),
    ).toHaveLength(1);
  });
});

describe("daysUntil", () => {
  it("counts whole days", () => {
    const today = new Date(2026, 10, 27);
    expect(daysUntil("2026-11-27", today)).toBe(0);
    expect(daysUntil("2026-12-07", today)).toBe(10);
    expect(daysUntil("2026-11-20", today)).toBe(-7);
  });
});
