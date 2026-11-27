import { describe, expect, it } from "vitest";

import {
  checklistMentionToken,
  checklistTextToHtml,
  formatChecklistMentions,
  parseChecklistMentions,
} from "./checklistMentions";
import { parseMentionsFromHTML } from "./mentions";

const ayse = "ayse00000001";
const mehmet = "mehmet000002";

describe("checklistMentionToken", () => {
  it("builds a token and strips characters that would break it", () => {
    expect(checklistMentionToken(ayse, "Ayşe Yılmaz")).toBe(
      `@[Ayşe Yılmaz](${ayse})`,
    );
    expect(checklistMentionToken(ayse, "a]b[c")).toBe(`@[abc](${ayse})`);
    expect(checklistMentionToken(ayse, "  ")).toBe(`@[${ayse}](${ayse})`);
  });
});

describe("parseChecklistMentions", () => {
  it("returns unique mentioned ids", () => {
    const text = `Logo @[Ayşe](${ayse}) ve @[Mehmet](${mehmet}), tekrar @[Ayşe](${ayse})`;
    expect(parseChecklistMentions(text)).toEqual([ayse, mehmet]);
  });

  it("ignores malformed tokens", () => {
    expect(parseChecklistMentions("@[Ayşe](short) @Ayşe")).toEqual([]);
  });
});

describe("formatChecklistMentions", () => {
  it("shows tokens as @Name", () => {
    expect(formatChecklistMentions(`Ara @[Ayşe](${ayse}) yarın`)).toBe(
      "Ara @Ayşe yarın",
    );
  });
});

describe("checklistTextToHtml", () => {
  it("escapes text and turns tokens into mention spans", () => {
    const html = checklistTextToHtml(`<b>x</b> & @[Ayşe](${ayse})!`);
    expect(html).toBe(
      `&lt;b&gt;x&lt;/b&gt; &amp; <span data-type="mention" data-id="${ayse}" data-label="Ayşe">@Ayşe</span>!`,
    );
    expect(parseMentionsFromHTML(html)).toEqual([ayse]);
  });

  it("handles text without mentions", () => {
    expect(checklistTextToHtml("Plain")).toBe("Plain");
    expect(checklistTextToHtml("")).toBe("");
  });
});
