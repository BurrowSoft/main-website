// /admin/suggestions: one inbox across the apps this server can reach. An app filter with unread counts, a status
// filter, the cards, and "Older" through the contract's cursor. The deep link from a suggestion email is
// ?app=<app>&id=<id>: that app's list opens and the card is outlined. Signed-in only (isAdmin), English only.
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { configuredApps, list } from "@/lib/admin/client";
import { type App, type Status, STATUSES, isApp, isStatus, isUuid, listRequest } from "@/lib/admin/contract";
import { markReadAction, replyAction } from "./actions";
import { SignOutButton } from "./SignOutButton";
import { SuggestionCard } from "./SuggestionCard";

const APP_NAMES: Record<App, string> = { moodbow: "Moodbow", piggybow: "Piggybow" };
const DONE: Record<string, string> = {
  read: "Marked read.",
  replied: "Reply sent.",
  invalid_reply: "A reply needs 1 to 2,000 characters.",
  invalid: "That suggestion couldn't be found here.",
};

type Search = { app?: string; status?: string; before?: string; before_id?: string; id?: string; done?: string };

function href(q: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `/admin/suggestions?${s}` : "/admin/suggestions";
}

export default async function Suggestions({ searchParams }: { searchParams: Promise<Search> }) {
  if (!(await isAdmin())) redirect("/admin/sign-in");
  const q = await searchParams;
  const apps = configuredApps();
  const first = apps[0];
  if (!first) {
    return <p>No app is connected yet.</p>;
  }
  const app: App = isApp(q.app) && apps.includes(q.app) ? q.app : first;
  const status: Status | null = isStatus(q.status) ? q.status : null;
  const unread = await Promise.all(apps.map(async (a) => ({ app: a, result: await list(a, { action: "list", status: "unread", limit: 50 }) })));
  const page = await list(app, listRequest({ status, before: q.before, before_id: q.before_id }));
  const done = q.done ? (DONE[q.done] ?? (q.done.startsWith("error_") ? "That didn't go through. Please try again." : null)) : null;

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Suggestions</h1>
        <div className="flex items-center gap-4">
          <a href="/admin/moodbow/dashboard" className="text-sm underline">
            Moodbow dashboard
          </a>
          <SignOutButton />
        </div>
      </header>
      {done ? (
        <p role="status" className="rounded-lg bg-(--raised) p-3">
          {done}
        </p>
      ) : null}
      <nav aria-label="Apps" className="flex flex-wrap gap-2">
        {unread.map(({ app: a, result }) => (
          <a
            key={a}
            href={href({ app: a, status: status ?? undefined })}
            aria-current={a === app ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-sm ${a === app ? "bg-(--ink) text-(--surface)" : "border border-(--control)"}`}
          >
            {APP_NAMES[a]} {result.ok ? `(${result.value.items.length + result.value.skipped}${result.value.next ? "+" : ""} unread)` : "(unavailable)"}
          </a>
        ))}
      </nav>
      <nav aria-label="Status" className="flex flex-wrap gap-2 text-sm">
        <a href={href({ app })} aria-current={status === null ? "page" : undefined} className={status === null ? "font-semibold underline" : "underline"}>
          All
        </a>
        {STATUSES.map((s) => (
          <a key={s} href={href({ app, status: s })} aria-current={status === s ? "page" : undefined} className={status === s ? "font-semibold underline" : "underline"}>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </a>
        ))}
      </nav>
      {!page.ok ? (
        <p role="alert" className="rounded-lg bg-(--warn) p-3 text-(--warn-text)">
          {APP_NAMES[app]} didn&apos;t answer ({page.error}
          {page.status === undefined ? "" : `, status ${page.status}`}). Please try again later.
        </p>
      ) : page.value.items.length === 0 && page.value.skipped === 0 ? (
        <p>Nothing here.</p>
      ) : (
        <div className="space-y-4">
          {page.value.skipped > 0 ? (
            <p role="status" className="rounded-lg bg-(--warn) p-3 text-(--warn-text)">
              {page.value.skipped === 1 ? "1 suggestion" : `${page.value.skipped} suggestions`} couldn&apos;t be shown.
            </p>
          ) : null}
          {page.value.items.map((item) => (
            <SuggestionCard key={item.id} item={item} status={status} highlight={isUuid(q.id) && q.id === item.id} markRead={markReadAction} sendReply={replyAction} />
          ))}
          {page.value.next && page.value.next_id ? (
            <a href={href({ app, status: status ?? undefined, before: page.value.next, before_id: page.value.next_id })} className="inline-block font-medium underline">
              Older
            </a>
          ) : null}
        </div>
      )}
    </section>
  );
}
