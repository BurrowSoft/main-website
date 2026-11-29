"use server";

// Mark read and Send reply. Each action checks the session itself (a page check alone isn't enough: an action is
// its own endpoint), then checks every field before anything reaches an app. Next refuses a server action whose
// Origin isn't this site. Logs: none here; never a suggestion's or a reply's text.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/admin/auth";
import { configuredApps, markRead, reply } from "@/lib/admin/client";
import { isApp, isStatus, isUuid, replyBodyOk } from "@/lib/admin/contract";

function back(app: string, status: string | null, done: string): never {
  const q = new URLSearchParams({ app, done });
  if (status) q.set("status", status);
  redirect(`/admin/suggestions?${q.toString()}`);
}

async function target(form: FormData) {
  if (!(await isAdmin())) redirect("/admin/sign-in");
  const app = form.get("app");
  const id = form.get("id");
  const status = form.get("status");
  if (!isApp(app) || !configuredApps().includes(app) || !isUuid(id)) return null;
  return { app, id, status: isStatus(status) ? status : null };
}

export async function markReadAction(form: FormData) {
  const t = await target(form);
  if (!t) redirect("/admin/suggestions?done=invalid");
  const result = await markRead(t.app, t.id);
  revalidatePath("/admin/suggestions");
  back(t.app, t.status, result.ok ? "read" : `error_${result.error}`);
}

export async function replyAction(form: FormData) {
  const t = await target(form);
  if (!t) redirect("/admin/suggestions?done=invalid");
  const body = form.get("body");
  if (!replyBodyOk(body)) back(t.app, t.status, "invalid_reply");
  const result = await reply(t.app, t.id, body);
  revalidatePath("/admin/suggestions");
  back(t.app, t.status, result.ok ? "replied" : `error_${result.error}`);
}
