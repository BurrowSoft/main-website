"use client";

import { useEffect, useState } from "react";
import type { Range } from "@/lib/admin/dashboard/contract";
import { dayWords } from "@/lib/admin/dashboard/words";
import s from "./dashboard.module.css";

// Which hours the days picked are, by the reader's clock. Worked out in the browser after loading, so the server's page
// and the browser's first one are the same. Until then an empty line, unless the days really are UTC.
export function Since({ from, to, days, offset }: Range & { offset?: number }) {
  const [words, setWords] = useState(offset ? "\u00a0" : "Days are UTC.");
  useEffect(() => setWords(dayWords({ from, to, days, offset }, new Date())), [from, to, days, offset]);
  return <p className={s.since}>{words}</p>;
}
