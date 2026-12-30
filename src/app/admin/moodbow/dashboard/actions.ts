"use server";

// The box for Google's order number. An action is an endpoint of its own, so it checks the session itself.
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { findOrder, orderNumber } from "@/lib/admin/dashboard/order";
import { packName } from "@/lib/admin/dashboard/shop";

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(iso));

// The words under the box; "" before the first try.
export async function orderAction(_before: string, form: FormData): Promise<string> {
  if (!(await isAdmin())) redirect("/admin/sign-in?next=dashboard");
  const order = orderNumber(form.get("order"));
  if (!order) return "That isn't an order number of Google Play. It looks like GPA.1234-5678-9012-34567.";
  const found = await findOrder(order);
  if (!found.ok) return "The answer couldn't load. Please try again in a minute.";
  if (!found.order) return `${order}: no pack of paws with this number. It may be an order for Plus, or the account has been deleted.`;
  const { pack, bought_at, used, refunded_at } = found.order;
  return `${order}: ${packName(pack)}, bought on ${day(bought_at)} (UTC). ${used ? "Used" : "Not used"}. ${refunded_at ? `Refunded on ${day(refunded_at)} (UTC)` : "Not refunded"}.`;
}
