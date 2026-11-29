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
    // The suggestion's own paragraph holds text only: every "<" from the body arrives escaped. (React may add its
    // own form-replay script for a form action elsewhere in the markup; Next gives React's scripts the CSP nonce.)
    const body = out.match(/<p class="whitespace-pre-wrap break-words">([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(body).toBe("&lt;script&gt;alert(&#x27;x&#x27;)&lt;/script&gt; **bold** https://example.invalid &lt;img src=x onerror=alert(1)&gt;");
    expect(body).not.toContain("<");
    expect(out).not.toMatch(/<img|<a\s|<strong|<b>/i);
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
