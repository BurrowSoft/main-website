"use client";

import { useEffect, useState } from "react";
import { fromToWords, sinceWords } from "@/lib/admin/dashboard/words";
import s from "./dashboard.module.css";

// Today and yesterday are UTC days, so they can start in the middle of the reader's own, or the day before: this says
// when, by their clock. Worked out in the browser after loading, so the server's page and the browser's first one are
// the same.
export function Since({ day, yesterday }: { day: string; yesterday: boolean }) {
  const [when, setWhen] = useState("");
  useEffect(() => setWhen(yesterday ? fromToWords(day) : sinceWords(day, new Date())), [day, yesterday]);
  const name = yesterday ? "Yesterday" : "Today so far";
  return <p className={s.since}>{when ? `${name}, ${when}.` : `${name}.`}</p>;
}
