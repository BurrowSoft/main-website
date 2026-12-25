"use client";

import { useEffect, useState } from "react";
import type { Range } from "@/lib/admin/dashboard/contract";
import { dayWords } from "@/lib/admin/dashboard/words";
import s from "./dashboard.module.css";

// Which hours the days picked are, by the reader's clock. Worked out in the browser after loading, so the server's page
// and the browser's first one are the same.
export function Since({ from, to, days }: Range) {
  const [words, setWords] = useState("Days are UTC.");
  useEffect(() => setWords(dayWords({ from, to, days }, new Date())), [from, to, days]);
  return <p className={s.since}>{words}</p>;
}
