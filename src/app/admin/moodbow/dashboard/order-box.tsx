"use client";

// A refund asked for by email: Google's order number in, a line of words out. Nothing of it is in the page's address.
import { useActionState } from "react";
import { orderAction } from "./actions";
import s from "./dashboard.module.css";

export function OrderBox() {
  const [answer, action, pending] = useActionState(orderAction, "");
  return (
    <form action={action} className={s.order}>
      <label htmlFor="order">Google&apos;s order number, for a refund asked for by email</label>
      <div>
        <input id="order" name="order" required autoComplete="off" spellCheck={false} maxLength={40} placeholder="GPA.1234-5678-9012-34567" />
        <button disabled={pending}>{pending ? "Looking…" : "Look up"}</button>
      </div>
      <p role="status">{answer}</p>
    </form>
  );
}
