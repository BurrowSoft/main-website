import type { Metadata } from "next";
import { LeaseApp } from "./LeaseApp";

// Open to everybody with the page's own password: no GitHub sign-in here, and nothing secret in this page.
export const metadata: Metadata = { title: "สัญญาเช่า / Lease agreement" };

export default function LeasePage() {
  return <LeaseApp />;
}
