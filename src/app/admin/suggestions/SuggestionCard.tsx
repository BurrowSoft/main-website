// One suggestion. Its text, and any reply, render as plain text only: React escapes them, nothing is parsed as HTML
// or markdown, and nothing becomes a link. The "reply with care" badge shows only when crisis_flag is true; there is
// never a "screened" or "not flagged" label.
import { type Item, REPLY_MAX } from "@/lib/admin/contract";

const APP_NAMES: Record<Item["app"], string> = { moodbow: "Moodbow", piggybow: "Piggybow" };

export function when(time: string): string {
  return `${time.slice(0, 10)} ${time.slice(11, 16)} UTC`;
}

export function SuggestionCard({
  item,
  status,
  highlight,
  markRead,
  sendReply,
}: {
  item: Item;
  status: string | null;
  highlight?: boolean;
  markRead: (form: FormData) => void | Promise<void>;
  sendReply: (form: FormData) => void | Promise<void>;
}) {
  return (
    <article id={item.id} data-status={item.status} className={`space-y-3 rounded-xl bg-(--surface) p-4 ${highlight ? "border-2 border-(--accent)" : "border border-(--line)"}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-(--ink-2)">
        <span className="font-medium text-(--ink)">{APP_NAMES[item.app]}</span>
        <span>{when(item.created_at)}</span>
        <span className="font-mono">{item.user_short}</span>
        <span>{item.lang}</span>
        <span>{item.status}</span>
        {item.crisis_flag ? <span className="rounded-full bg-(--care) px-2 py-0.5 font-medium text-(--care-text)">Reply with care</span> : null}
      </header>
      <p className="whitespace-pre-wrap break-words">{item.body}</p>
      {item.status === "replied" && item.reply_body ? (
        <div className="rounded-lg bg-(--raised) p-3 text-sm">
          <p className="text-(--ink-2)">Your reply{item.replied_at ? `, ${when(item.replied_at)}` : ""}</p>
          <p className="whitespace-pre-wrap break-words">{item.reply_body}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {item.status === "unread" ? (
          <form action={markRead}>
            <input type="hidden" name="app" value={item.app} />
            <input type="hidden" name="id" value={item.id} />
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <button type="submit" className="rounded-lg border border-(--control) px-3 py-1.5 text-sm">
              Mark read
            </button>
          </form>
        ) : null}
      </div>
      <form action={sendReply} className="space-y-2">
        <input type="hidden" name="app" value={item.app} />
        <input type="hidden" name="id" value={item.id} />
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <label className="block text-sm text-(--ink-2)" htmlFor={`reply-${item.id}`}>
          {item.status === "replied" ? "Replace your reply" : "Reply"}
        </label>
        <textarea id={`reply-${item.id}`} name="body" required maxLength={REPLY_MAX} rows={3} className="w-full rounded-lg border border-(--control) bg-(--page) p-2" />
        <button type="submit" className="rounded-lg bg-(--ink) px-3 py-1.5 text-sm font-medium text-(--surface)">
          Send reply
        </button>
      </form>
    </article>
  );
}
