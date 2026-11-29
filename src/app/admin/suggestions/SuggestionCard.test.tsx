import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import contract from "../../../../contracts/admin-suggestions.json";
import type { Item } from "@/lib/admin/contract";
import { SuggestionCard } from "./SuggestionCard";

const items = contract.fixtures.items as Item[];
const noop = async () => {};
const html = (item: Item) => renderToStaticMarkup(<SuggestionCard item={item} status={null} markRead={noop} sendReply={noop} />);

describe("a suggestion's text is plain text", () => {
  it("the hostile-markup fixture renders escaped: no script, no image, no link, no bold", () => {
    const hostile = items.find((i) => i.body.includes("<script>"))!;
    const out = html(hostile);
    expect(out).toContain("&lt;script&gt;alert(&#x27;x&#x27;)&lt;/script&gt;");
    expect(out).not.toMatch(/<script|<img|<strong|<b>/i);
    expect(out).not.toMatch(/<a\s/i);
    expect(out).toContain("**bold**");
  });

  it("a reply renders as plain text too", () => {
    const replied = items.find((i) => i.status === "replied")!;
    const out = html({ ...replied, reply_body: "<em>thanks</em> https://example.invalid" });
    expect(out).toContain("&lt;em&gt;thanks&lt;/em&gt;");
    expect(out).not.toMatch(/<em>|<a\s/i);
  });
});

describe("the reply-with-care badge", () => {
  it("shows only when crisis_flag is true, and nothing ever says screened or not flagged", () => {
    for (const item of items) {
      const out = html(item);
      expect(out.includes("Reply with care"), item.id).toBe(item.crisis_flag);
      expect(out).not.toMatch(/screened|not flagged/i);
    }
  });
});
