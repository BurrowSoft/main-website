// /admin/moodbow/dashboard: Moodbow's totals for the owner. Signed-in only (isAdmin, the same GitHub sign-in as the
// inbox), English only, under the admin layout + middleware (CSP with a nonce, noindex, no-store, 404 off Production
// unless ADMIN_ON_PREVIEW=1, and then fixtures only). The numbers come server to server from moodbow's
// admin-dashboard function (lib/admin/dashboard/client.ts); the browser gets only the rendered totals.
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { loadDashboard } from "@/lib/admin/dashboard/client";
import { type Dashboard, type PerPetKey, type Platform, type Range, RANGES, dashRequest, platformOf, rangeOf } from "@/lib/admin/dashboard/contract";
import { petName } from "@/lib/admin/dashboard/pets";
import { balanceRows, rangeWords } from "@/lib/admin/dashboard/words";
import { SignOutButton } from "../../suggestions/SignOutButton";
import { Card, fmt, HBars, HStack, Lines, VStack } from "./charts";
import { Since } from "./since";
import { Tip } from "./tip";
import s from "./dashboard.module.css";

type Search = Promise<{ days?: string; platform?: string }>;

const ERRORS: Record<string, string> = {
  not_configured: "Moodbow isn't connected on this site yet.",
  network: "Moodbow didn't answer. Please try again in a minute.",
  rate_limited: "Too many tries just now. Please wait a few minutes.",
};

export default async function DashboardPage({ searchParams }: { searchParams: Search }) {
  if (!(await isAdmin())) redirect("/admin/sign-in?next=dashboard");
  const q = await searchParams;
  const range = rangeOf(q.days);
  const platform = platformOf(q.platform);
  const result = await loadDashboard(dashRequest(range, platform));
  if (!result.ok) {
    return (
      <div className={s.root}>
        <Header range={range} platform={platform} fixtures={false} />
        <p role="alert" className={s.panel}>{ERRORS[result.error] ?? `The numbers couldn't load (${result.error}). Please try again later.`}</p>
      </div>
    );
  }
  return (
    <div className={s.root}>
      <Header range={range} platform={platform} fixtures={result.fixtures} />
      <Body d={result.value} range={range} platform={platform} />
    </div>
  );
}

function Header({ range, platform, fixtures }: { range: Range; platform: Platform | null; fixtures: boolean }) {
  const link = (days: Range["days"], p: Platform | null) => `/admin/moodbow/dashboard?days=${days}${p ? `&platform=${p}` : ""}`;
  return (
    <header className={s.header}>
      <h1>Moodbow <span>dashboard</span></h1>
      <nav className={s.filters} aria-label="Filters">
        {RANGES.map((n) => <a key={n} href={link(n, platform)} aria-current={range.days === n}>{rangeWords(n).filter}</a>)}
        {([null, "android", "ios"] as const).map((p) => (
          <a key={p ?? "all"} href={link(range.days, p)} aria-current={platform === p}>{p === "android" ? "Android" : p === "ios" ? "iPhone" : "All platforms"}</a>
        ))}
        <a href="/admin/suggestions">Suggestions</a>
        <SignOutButton />
      </nav>
      {range.from === range.to ? <Since day={range.from} yesterday={range.days === "yesterday"} /> : null}
      {fixtures ? <p role="status" className={s.fixtures}>Made-up numbers (fixtures). This is not real data.</p> : null}
    </header>
  );
}

const md = (iso: string) => iso.slice(5, 10);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const regions = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (c: string) => (c === "other" ? "Other" : c === "not set" ? "Not set" : regions.of(c) ?? c);

// Top n by value, the rest folded into one "Other …" row.
function topN(rows: [string, number][], n: number, otherLabel: (k: number) => string): [string, number][] {
  const sorted = [...rows].sort((a, b) => b[1] - a[1]);
  if (sorted.length <= n + 1) return sorted;
  const rest = sorted.slice(n);
  return [...sorted.slice(0, n), [otherLabel(rest.length), sum(rest.map((r) => r[1]))]];
}

function byPet(rows: { pet: string; n: number }[]): [string, number][] {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.pet, (m.get(r.pet) ?? 0) + r.n));
  return [...m].map(([k, v]) => [petName(k), v]);
}

// One per-pet counter as rows; only through PerPetKey, so a renamed counter fails the type check.
function perPet(d: Dashboard, key: PerPetKey): [string, number][] {
  return byPet(d.pets.per_pet.map((p) => ({ pet: p.pet, n: p[key] }))).filter(([, n]) => n > 0);
}

function Body({ d, range, platform }: { d: Dashboard; range: Range; platform: Platform | null }) {
  const words = rangeWords(range.days);
  // One day (or one week) is one number for each colour, and a line or a column of it says nothing: bars with the number.
  const oneDay = range.from === range.to;
  const every = range.days === "yesterday" ? 1 : range.days > 30 ? 15 : range.days > 7 ? 5 : 1;
  // What the "today" tiles count: the range's last day.
  const yesterday = range.days === "yesterday";
  const lastDay = yesterday ? "yesterday" : "today";
  const days = d.people.new_per_day.map((x) => md(x.day));
  const guests = d.people.new_per_day.map((x) => x.guest);
  const emails = d.people.new_per_day.map((x) => x.email);
  const active = d.activity.active_per_day;
  const weeks = d.activity.per_week;
  const lastWeek = weeks[weeks.length - 1];
  const oneWeek = weeks.length === 1 ? weeks[0] : undefined;
  const earned = d.paws.per_day.map((x) => x.earned);
  const spent = d.paws.per_day.map((x) => x.spent);
  const owned = topN(byPet(d.pets.owned), 7, (k) => `Other ${k} pets`);
  const starter = topN(byPet(d.pets.owned.filter((o) => o.how === "starter")), 6, (k) => `Other ${k} pets`);
  const wanted = topN(perPet(d, "wanted"), 7, (k) => `Other ${k} pets`);
  const plusFromPet = topN(perPet(d, "plus_started"), 5, () => "Other");
  const f = d.installs.funnel;
  const funnel: [string, number][] = [
    ["Opened the app", f.first_open], ["First check-in", f.checkin_done], ["Saw the consent", f.consent_shown],
    ["Continued", f.consent_continue], ["Account ready", f.account_ok],
  ];
  // App versions: the 3 most used major.minor lines, the rest "Older".
  const line = (v: string) => v.split(".").slice(0, 2).join(".");
  const lineTotals = new Map<string, number>();
  d.installs.versions.forEach((v) => lineTotals.set(line(v.version), (lineTotals.get(line(v.version)) ?? 0) + v.n));
  const top = [...lineTotals].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k).sort().reverse();
  const groups = [...top, "Older"];
  const verRows: [string, number[]][] = (["android", "ios"] as const)
    .filter((p) => !platform || p === platform)
    .map((p) => [p === "android" ? "Android" : "iPhone", groups.map((g) =>
      sum(d.installs.versions.filter((v) => v.platform === p && (g === "Older" ? !top.includes(line(v.version)) : line(v.version) === g)).map((v) => v.n)))]);
  const verColors = ["--s1", "--s2", "--s3", "--s4"];
  const countries: [string, number][] = d.countries.countries.map((c) => [countryName(c.country), c.n]);
  const balances = balanceRows(d.paws.balances);
  const platformNote = platform ? `${platform === "android" ? "Android" : "iPhone"} only.` : "All platforms.";
  // Cards fed by accounts or pet counters ignore the platform filter; say so plainly when one is set.
  const ignores = platform ? " Shows all platforms: this card ignores the platform filter." : "";

  return (
    <>
      <section className={s.tiles}>
        <Tile k="People with an account" v={fmt(d.people.accounts.guest + d.people.accounts.email)} dd={`+${fmt(sum(guests) + sum(emails))} ${words.added}`} />
        <Tile k={`Active ${lastDay}`} v={fmt(active[active.length - 1]?.n ?? 0)} dd={`checked in ${lastDay}`} />
        <Tile k={yesterday ? "Active that week" : "Active this week"} v={fmt(lastWeek?.active ?? 0)} dd={`${fmt(lastWeek?.returning ?? 0)} came back on 2+ days`} />
        <Tile k="Plus now" v={fmt(d.plus.plus_now)} dd={`incl. ${fmt(d.plus.trialing)} on a free trial`} />
        <Tile k={words.earned} v={fmt(sum(earned))} dd={`${fmt(sum(spent))} spent on pets`} />
      </section>

      <div className={s.grid}>
        <Card title={oneDay ? `New people ${words.title}` : "New people per day"} sub={`People who still have an account, by the day they joined (UTC).${ignores}`}
              src={<><code>auth.users.created_at</code>, split by <code>is_anonymous</code>.</>}
              legend={oneDay ? undefined : [["Guest (no email)", "--s1"], ["With email", "--s2"]]}
              table={{ head: ["Day", "Guest", "Email"], rows: d.people.new_per_day.map((x) => [x.day, x.guest, x.email]) }}>
          {oneDay ? <HBars rows={[["Guest", sum(guests)], ["With email", sum(emails)]]} colors={["--s1", "--s2"]} />
            : <VStack cats={days} series={[{ name: "Guest", color: "--s1", values: guests }, { name: "Email", color: "--s2", values: emails }]} every={every} />}
        </Card>

        <Card title={oneDay ? `Active people ${words.title}` : "Active people per day"} sub={`People with a check-in on that day (their own calendar day). People who asked to be left out of come-back totals are not counted.${ignores}`}
              src={<><code>check_ins.local_date</code>, distinct people per day; <code>comeback_left_out</code> excluded.</>}
              table={{ head: ["Day", "Active"], rows: active.map((x) => [x.day, x.n]) }}>
          {oneDay ? <HBars rows={[["Checked in", sum(active.map((x) => x.n))]]} />
            : <Lines cats={active.map((x) => md(x.day))} series={[{ name: "Active", color: "--s1", values: active.map((x) => x.n) }]} labelEnds={false} every={every} />}
        </Card>

        <Card title="Weekly active and returning" sub={`Weeks start on Monday. Active = a check-in that week. Returning = check-ins on 2 or more days that week. Left-out accounts not counted. The first week is counted whole; the last can be partial.${ignores}`}
              src={<><code>check_ins.local_date</code> by week; <code>comeback_left_out</code> excluded.</>}
              legend={oneWeek ? undefined : [["Active that week", "--s1"], ["Returning (2+ days)", "--s2"]]}
              table={{ head: ["Week of", "Active", "Returning"], rows: weeks.map((w) => [w.week, w.active, w.returning]) }}>
          {oneWeek ? <HBars rows={[["Active that week", oneWeek.active], ["Returning (2+ days)", oneWeek.returning]]} colors={["--s1", "--s2"]} />
            : <Lines cats={weeks.map((w) => md(w.week))} series={[{ name: "Active", color: "--s1", values: weeks.map((w) => w.active) }, { name: "Returning", color: "--s2", values: weeks.map((w) => w.returning) }]} every={weeks.length > 8 ? 2 : 1} />}
        </Card>

        <Card title="Plus right now, by plan" sub={`A snapshot of today. We keep one row per person, so there is no history of past subscriptions. ${fmt(d.plus.pending_cancel)} renewals are due to stop.${ignores}`}
              src={<><code>entitlements</code>: has_plus&apos;s rule; plan from <code>store_product_id</code>.</>}
              table={{ head: ["Plan", "People"], rows: [["Yearly", d.plus.by_plan.yearly], ["Monthly", d.plus.by_plan.monthly], ["Web (plan not known)", d.plus.by_plan.other]] }}>
          <HBars rows={[["Yearly", d.plus.by_plan.yearly], ["Monthly", d.plus.by_plan.monthly], ["Web (plan not known)", d.plus.by_plan.other]]} colors={["--s1", "--s2", "--s3"]} />
        </Card>

        <Card title="Plus right now, by store" sub={`Same snapshot. ${fmt(d.plus.in_store_grace)} are in the store's grace period; ${fmt(d.plus.web_past_due)} web payments are late but still inside their 7 days.${ignores}`}
              src={<><code>entitlements.source</code>; <code>grace_until</code>; web <code>past_due</code>.</>}
              table={{ head: ["Store", "People"], rows: [["Google Play", d.plus.by_store.play], ["App Store", d.plus.by_store.apple], ["Web", d.plus.by_store.stripe]] }}>
          <HBars rows={[["Google Play", d.plus.by_store.play], ["App Store", d.plus.by_store.apple], ["Web", d.plus.by_store.stripe]]} colors={["--s1", "--s2", "--s3"]} />
        </Card>

        <Card title="Pets owned" sub={`People who own each pet: bought with paws, the starter pick, and Bo for accounts from before 2.2 (the old-account gift).${ignores}`}
              src={<><code>owned_pets.pet_id</code>, <code>how</code> (paws / starter / legacy).</>}
              table={{ head: ["Pet", "Owners"], rows: owned }}>
          <HBars rows={owned} color="--s1" />
        </Card>

        <Card title={`Pets people want (${words.title})`} sub={`Taps on a pet they couldn't afford yet (the "Not enough paws" pop-up). Counted from app 2.2.4 on. Installs, not people.${ignores}`}
              src={<><code>pet_daily</code> event <code>locked</code>, per pet.</>}
              table={{ head: ["Pet", "Taps"], rows: wanted }}>
          <HBars rows={wanted} color="--s2" />
        </Card>

        <Card title={`Plus started from a pet (${words.title})`} sub={`Plus purchases started from the pet picker, by the pet on screen. Installs, not people.${ignores}`}
              src={<><code>pet_daily</code> event <code>bought</code>, per pet.</>}
              table={{ head: ["Pet", "Purchases started"], rows: plusFromPet }}>
          <HBars rows={plusFromPet} color="--s4" />
        </Card>

        <Card title="Starter pet picks" sub={`The first pet new people chose with their 3 starting paws (Bo is selected for them). Only 3-paw pets can be picked.${ignores}`}
              src={<><code>owned_pets</code> where <code>how = &apos;starter&apos;</code>.</>}
              table={{ head: ["Pet", "Picks"], rows: starter }}>
          <HBars rows={starter} color="--s3" />
        </Card>

        <Card title={oneDay ? `Paws earned and spent ${words.title}` : "Paws earned and spent per day"} sub={`Paws started on 23 Dec 2026. Days are UTC.${ignores}`}
              src={<><code>paws_ledger.kind</code> (earn / spend), <code>amount</code>.</>}
              legend={oneDay ? undefined : [["Earned", "--s1"], ["Spent", "--s2"]]}
              table={{ head: ["Day", "Earned", "Spent", "Gifted"], rows: d.paws.per_day.map((x) => [x.day, x.earned, x.spent, x.gifted]) }}>
          {oneDay ? <HBars rows={[["Earned", sum(earned)], ["Spent", sum(spent)]]} colors={["--s1", "--s2"]} />
            : <Lines cats={d.paws.per_day.map((x) => md(x.day))} series={[{ name: "Earned", color: "--s1", values: earned }, { name: "Spent", color: "--s2", values: spent }]} every={every} />}
        </Card>

        <Card title="Paws people hold now" sub={`Accounts by their paws balance today, among accounts that ever earned or spent a paw.${ignores}`}
              src={<><code>paws_ledger</code>, summed per account, then counted per band.</>}
              table={{ head: ["Balance", "Accounts"], rows: balances }}>
          <HBars rows={balances} color="--s1" />
        </Card>

        <Card title={`First-run steps (${words.title})`} sub={`How many new installs reached each step, in the order the first run goes. First check-in counts Save and Skip (${fmt(f.checkin_skip)} skipped). The starter pet pick comes after the account (see Starter pet picks). Installs, not people. ${platformNote}`}
              src={<><code>funnel_daily</code>: <code>first_open</code> → <code>checkin_done</code> (of which <code>checkin_skip</code>) → <code>consent_shown</code> → <code>consent_continue</code> → <code>account_ok</code>.</>}
              table={{ head: ["Step", "Installs"], rows: funnel }}>
          <HBars rows={funnel} colors={["--o1", "--o2", "--o3", "--o4", "--o4"]} />
        </Card>

        <Card title={`App versions in use (${words.title})`} sub={`Share of daily active installs on each version line. Installs, not people. ${platformNote}`}
              src={<><code>pet_daily</code> event <code>active</code> by <code>platform</code>, <code>app_version</code>.</>}
              legend={groups.map((g, i) => [g, verColors[i]] as [string, string])}
              table={{ head: ["Platform", ...groups], rows: verRows.map(([p, v]) => [p, ...v]) }}>
          <HStack rows={verRows} series={groups.map((g, i) => [g, verColors[i]] as [string, string])} />
        </Card>

        <Card title="Where people are" sub={`From the country in each account (the phone's region when it was made, or what the person set in Me). Any country with fewer than ${d.countries.floor} people is in Other.${ignores}`}
              src={<><code>profiles.country</code>, counts only, floor {d.countries.floor}.</>}
              table={{ head: ["Country", "People"], rows: countries }}>
          <HBars rows={countries} color="--s1" />
        </Card>
      </div>

      <footer className={s.footer}>
        Counts that come from accounts cover <b>people who still have an account</b>: when someone deletes theirs, or a guest account is
        cleared after 12 months, they drop out of the past numbers too. Counts marked &quot;installs&quot; are anonymous app counters:
        one phone = one install, and they keep their history. Totals only: this page never shows a person.
      </footer>
      <Tip />
    </>
  );
}

function Tile({ k, v, dd }: { k: string; v: string; dd: string }) {
  return <div className={s.tile}><div className={s.k}>{k}</div><div className={s.v}>{v}</div><div className={s.d}>{dd}</div></div>;
}
