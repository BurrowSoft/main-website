"use client";

import { useEffect, useState } from "react";
import { sinceWords } from "@/lib/admin/dashboard/words";
import s from "./dashboard.module.css";

// Today is a UTC day, so it can start in the middle of the reader's own, or the day before: this says when, by their
// clock. Worked out in the browser after loading, so the server's page and the browser's first one are the same.
export function Since({ day }: { day: string }) {
  const [since, setSince] = useState("");
  useEffect(() => setSince(sinceWords(day, new Date())), [day]);
  return <p className={s.since}>{since ? `Today so far, ${since}.` : "Today so far."}</p>;
}
