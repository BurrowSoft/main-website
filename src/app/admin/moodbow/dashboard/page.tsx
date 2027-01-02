// /admin/moodbow/dashboard: Moodbow's totals for the owner. Signed-in only (isAdmin, the same GitHub sign-in as the
// inbox), English only, under the admin layout + middleware (CSP with a nonce, noindex, no-store, 404 off Production
// unless ADMIN_ON_PREVIEW=1, and then fixtures only). The numbers come server to server from moodbow's
// admin-dashboard function (lib/admin/dashboard/client.ts); the browser gets only the rendered totals.
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/auth";
import { loadRange } from "@/lib/admin/dashboard/client";
import { BACK_FLOOR, type Dashboard, type Game, type GotHow, type PerPetKey, type Platform, type Range, RANGES, type Shop, offsetOf, platformOf } from "@/lib/admin/dashboard/contract";
import { sittingsOf, stepName, weaponName } from "@/lib/admin/dashboard/game";
import { petName } from "@/lib/admin/dashboard/pets";
import { checkedWords, dollars, packName, paid, placeName, spentName } from "@/lib/admin/dashboard/shop";
import { average, balanceRows, counted, counterNote, rangeWords, share } from "@/lib/admin/dashboard/words";
import { SignOutButton } from "../../suggestions/SignOutButton";
import { BackTable, Card, fmt, HBars, HStack, Lines, ListTable, VStack } from "./charts";
import { OrderBox } from "./order-box";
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
  const platform = platformOf(q.platform);
  const { range, result } = await loadRange(q.days, platform);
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
      {fixtures ? <p role="status" className={s.fixtures}>Made-up numbers (fixtures). This is not real data.</p> : null}
    </header>
  );
}

const md = (iso: string) => iso.slice(5, 10);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const regions = new Intl.DisplayNames(["en"], { type: "region" });
// A code that isn't one shows as itself: regions.of throws on it.
const countryName = (c: string) => (/^([a-z]{2}|[0-9]{3})$/i.test(c) ? regions.of(c) ?? c : c);

// Every row, the biggest first, and by name where two are the same: no list of pets or countries has an "other" row (UX, 29 Dec).
const ranked = (rows: [string, number][]) => [...rows].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));

function byPet(rows: { pet: string; n: number }[]): [string, number][] {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.pet, (m.get(r.pet) ?? 0) + r.n));
  return ranked([...m].map(([k, v]) => [petName(k), v]));
}

// Every country by its name, then the people whose country isn't known. Only the answer's list of all accounts says which ones
// may be named: those with `floor` accounts or more in all, as the privacy text says. The people in the others are one row between
// the two, named after what it is. Once that list names every country, there is no such row here either.
const fewIn = (d: Dashboard) => `Countries with fewer than ${d.countries.floor} accounts`;
function byCountry(d: Dashboard, all: { country: string; n: number }[]): [string, number][] {
  const may = new Set(d.countries.countries.map((c) => c.country).filter((c) => c !== "other" && c !== "not set"));
  const named = all.filter((c) => may.has(c.country)), unknown = all.filter((c) => c.country === "not set");
  const total = (rows: { n: number }[]) => sum(rows.map((c) => c.n));
  const few = total(all) - total(named) - total(unknown);
  return [
    ...ranked(named.map((c) => [countryName(c.country), c.n])),
    ...(few > 0 ? [[fewIn(d), few] as [string, number]] : []),
    ...unknown.map((c): [string, number] => ["Unknown", c.n]),
  ];
}

// One per-pet counter as rows; only through PerPetKey, so a renamed counter fails the type check.
function perPet(d: Dashboard, key: PerPetKey): [string, number][] {
  return byPet(d.pets.per_pet.map((p) => ({ pet: p.pet, n: p[key] }))).filter(([, n]) => n > 0);
}

// Everything is about the days picked: every number is only from those days. The totals up to this moment are still there,
// behind one closed line at the very end, and the page says that the date doesn't change them (UX, 25 Dec).
function Body({ d, range, platform }: { d: Dashboard; range: Range; platform: Platform | null }) {
  const words = rangeWords(range.days);
  // One day (or one week) is one number for each colour, and a line or a column of it says nothing: bars with the number.
  const oneDay = range.from === range.to;
  const every = range.days === "yesterday" ? 1 : range.days > 30 ? 15 : range.days > 7 ? 5 : 1;
  // A week is more than what a shorter range picked.
  const weekly = range.days !== "yesterday" && range.days >= 7;
  const days = d.people.new_per_day.map((x) => md(x.day));
  const guests = d.people.new_per_day.map((x) => x.guest);
  const emails = d.people.new_per_day.map((x) => x.email);
  const active = d.activity.active_per_day.map((x) => x.n);
  const weeks = d.activity.per_week;
  const oneWeek = weeks.length === 1 ? weeks[0] : undefined;
  // This week up to now, with every range that ends today. Yesterday's answer ends with yesterday, so it hasn't got it.
  const thisWeek = range.days === "yesterday" ? undefined : weeks[weeks.length - 1];
  const earned = d.paws.per_day.map((x) => x.earned);
  const given = d.paws.per_day.map((x) => x.gifted);
  const spent = d.paws.per_day.map((x) => x.spent);
  // Bought paws have a line of their own from the first pack on.
  const packDays = new Map((d.paws.packs ?? []).map((x) => [x.day, x]));
  const fromPacks = d.paws.per_day.map((x) => packDays.get(x.day)?.bought ?? 0);
  const takenBack = d.paws.per_day.map((x) => packDays.get(x.day)?.refunded ?? 0);
  const withPacks = packDays.size > 0;
  const pawLines: { name: string; color: string; values: number[] }[] = [
    { name: "Earned", color: "--s1", values: earned },
    { name: "Given", color: "--s3", values: given },
    ...(withPacks ? [{ name: "Bought", color: "--s4", values: fromPacks }] : []),
    { name: "Spent", color: "--s2", values: spent },
  ];
  const pawTitle = withPacks ? "Paws earned, given, bought and spent" : "Paws earned, given and spent";
  const owned = byPet(d.pets.owned);
  const starter = byPet(d.pets.owned.filter((o) => o.how === "starter"));
  // These came with the database's clock: without them in the answer, their tile and cards aren't there, and the words are
  // those of UTC days.
  const { clock, trials_started: started, trials } = d.people;
  const newFrom = d.people.new_countries && byCountry(d, d.people.new_countries);
  const got = (how: GotHow) => d.pets.got && byPet(d.pets.got.filter((g) => g.how === how));
  const picks = got("starter");
  const bought = got("paws");
  const note = counterNote(range.from, clock);
  // And these after it: a card whose key isn't in the answer isn't there either.
  const activeFrom = d.activity.active_countries && byCountry(d, d.activity.active_countries);
  const inUse = d.pets.in_use && byPet(d.pets.in_use);
  const held = d.paws.held && balanceRows(d.paws.held);
  const back = d.activity.came_back;
  const plans: [string, number][] | undefined = trials && [["Yearly", trials.by_plan.yearly], ["Monthly", trials.by_plan.monthly], ["Web (plan not known)", trials.by_plan.other]];
  const stores: [string, number][] | undefined = trials && [["Google Play", trials.by_store.play], ["App Store", trials.by_store.apple], ["Web", trials.by_store.stripe]];
  // The pets' rows are whole sums, and the bars go by them: one day shows them, more days a day's average.
  const installs = (n: number) => (oneDay || range.days === "yesterday" ? fmt(n) : average(n / range.days));
  const wanted = perPet(d, "wanted");
  const plusFromPet = perPet(d, "plus_started");
  const f = d.installs.funnel;
  const funnel: [string, number][] = [
    ["Opened the app", f.first_open], ["First check-in", f.checkin_done], ["Saw the consent", f.consent_shown],
    ["Continued", f.consent_continue], ["Account ready", f.account_ok],
  ];
  // App versions: the 3 newest major.minor lines, the rest "Older". A new one has its own colour from its first day.
  const line = (v: string) => v.split(".").slice(0, 2).join(".");
  const top = [...new Set(d.installs.versions.map((v) => line(v.version)))].sort((a, b) => b.localeCompare(a, "en", { numeric: true })).slice(0, 3);
  const groups = [...top, "Older"];
  const verRows: [string, number[]][] = (["android", "ios"] as const)
    .filter((p) => !platform || p === platform)
    .map((p) => [p === "android" ? "Android" : "iPhone", groups.map((g) =>
      sum(d.installs.versions.filter((v) => v.platform === p && (g === "Older" ? !top.includes(line(v.version)) : line(v.version) === g)).map((v) => v.n)))]);
  const verColors = ["--s1", "--s2", "--s3", "--s4"];
  const countries = byCountry(d, d.countries.countries);
  const balances = balanceRows(d.paws.balances);
  const platformNote = platform ? `${platform === "android" ? "Android" : "iPhone"} only.` : "All platforms.";
  // Cards fed by accounts or pet counters ignore the platform filter; say so plainly when one is set.
  const ignores = platform ? " Shows all platforms: this card ignores the platform filter." : "";
  const small = (rows: [string, number][]) => (rows.some(([name]) => name === fewIn(d)) ? ` ${fewIn(d)} in all share one row, as our privacy text says.` : "");
  // A card with nothing to draw says so.
  const nothing = (...counts: number[]) => (sum(counts) > 0 ? undefined : words.nothing);
  const noRows = (rows: [string, number][]) => (rows.length > 0 ? undefined : "Nothing so far.");

  return (
    <>
      <section className={s.part} aria-labelledby="days">
        <h2 id="days">{words.filter}</h2>
        <Since from={range.from} to={range.to} days={range.days} offset={clock && offsetOf(clock)} />
        <div className={s.tiles}>
          <Tile k="New people" v={fmt(sum(guests) + sum(emails))} dd={accounts(sum(guests), sum(emails))} />
          {oneDay ? <Tile k="Active people" v={fmt(sum(active))} dd="checked in that day" />
            : <Tile k="Active people per day" v={fmt(Math.round(sum(active) / Math.max(active.length, 1)))} dd="on average" />}
          <Tile k="Paws earned" v={fmt(sum(earned))} dd={`${fmt(sum(given))} given, ${fmt(sum(spent))} spent`} />
          {started !== undefined && <Tile k="Free trials started" v={fmt(started)} dd="each person's first" />}
        </div>

        <div className={s.grid}>
          {d.shop && <Buying shop={d.shop} title={`What people buy (${words.title})`} ignores={ignores} nothing={words.nothing} />}
          {d.shop && <OrderBox />}

          <Card title={oneDay ? `New people ${words.title}` : "New people per day"} sub={`People who still have an account, by the day they joined${clock ? "" : " (UTC)"}.${ignores}`}
                src={<><code>auth.users.created_at</code>, split by <code>is_anonymous</code>.</>}
                legend={oneDay ? undefined : [["Guest (no email)", "--s1"], ["With email", "--s2"]]}
                empty={nothing(...guests, ...emails)}
                table={{ head: ["Day", "Guest", "Email"], rows: d.people.new_per_day.map((x) => [x.day, x.guest, x.email]) }}>
            {oneDay ? <HBars rows={[["Guest", sum(guests)], ["With email", sum(emails)]]} colors={["--s1", "--s2"]} />
              : <VStack cats={days} series={[{ name: "Guest", color: "--s1", values: guests }, { name: "Email", color: "--s2", values: emails }]} every={every} />}
          </Card>

          {newFrom && (
            <Card title={`Where new people are (${words.title})`} sub={`New people by the country in their account.${ignores}${small(newFrom)}`}
                  src={<><code>profiles.country</code>, by <code>auth.users.created_at</code>.</>}
                  empty={nothing(...newFrom.map(([, n]) => n))}
                  table={{ head: ["Country", "People"], rows: newFrom }}>
              <HBars rows={newFrom} color="--s1" />
            </Card>
          )}

          {back && (
            <Card title="New people who came back" sub={`${offsetOf(clock) ? "Days end at your midnight. " : ""}People who asked to be left out are not counted, so "New" can be lower than on the first card. Days with fewer than ${BACK_FLOOR} new people show no return numbers. "Came back" means they made or changed a check-in or an entry, or wrote to their pet, exactly 1, 3 or 7 days after the day they joined, by their own calendar. "Too early" means that day isn't over yet for all of them.${oneDay ? "" : " The average is for everyone who joined on the days that have numbers."}${ignores}`}
                  src={<><code>auth.users.created_at</code>; <code>check_ins</code>, <code>entries</code>, <code>bo_messages</code> by their own day; <code>comeback_left_out</code> excluded.</>}
                  empty={nothing(...back.map((x) => x.new_users))}>
              <BackTable days={back} />
            </Card>
          )}

          <Card title={oneDay ? `Active people ${words.title}` : "Active people per day"} sub={`${clock ? "People who saved a new check-in that day." : "People with a check-in on that day (their own calendar day)."} People who asked to be left out of come-back totals are not counted.${ignores}`}
                src={<><code>{clock ? "check_ins.created_at" : "check_ins.local_date"}</code>, distinct people per day; <code>comeback_left_out</code> excluded.</>}
                empty={nothing(...active)}
                table={{ head: ["Day", "Active"], rows: d.activity.active_per_day.map((x) => [x.day, x.n]) }}>
            {oneDay ? <HBars rows={[["Checked in", sum(active)]]} />
              : <Lines cats={d.activity.active_per_day.map((x) => md(x.day))} series={[{ name: "Active", color: "--s1", values: active }]} labelEnds={false} every={every} />}
          </Card>

          {activeFrom && (
            <Card title={`Where active people are (${words.title})`} sub={`People who saved a check-in, by the country in their account.${ignores}${small(activeFrom)}`}
                  src={<><code>check_ins.created_at</code>, <code>profiles.country</code>.</>}
                  empty={nothing(...activeFrom.map(([, n]) => n))}
                  table={{ head: ["Country", "People"], rows: activeFrom }}>
              <HBars rows={activeFrom} color="--s1" />
            </Card>
          )}

          {picks && (
            <Card title={`Starter pet picks (${words.title})`} sub={`The first pet new people chose with their 3 starting paws.${ignores}`}
                  src={<><code>owned_pets</code> where <code>how = &apos;starter&apos;</code>, by <code>got_at</code>.</>}
                  empty={nothing(...picks.map(([, n]) => n))}
                  table={{ head: ["Pet", "Picks"], rows: picks }}>
              <HBars rows={picks} color="--s3" />
            </Card>
          )}

          {bought && (
            <Card title={`Pets people got with paws (${words.title})`} sub={`Starter picks have their own card.${ignores}`}
                  src={<><code>owned_pets</code> where <code>how = &apos;paws&apos;</code>, by <code>got_at</code>.</>}
                  empty={nothing(...bought.map(([, n]) => n))}
                  table={{ head: ["Pet", "People"], rows: bought }}>
              <HBars rows={bought} color="--s1" />
            </Card>
          )}

          {inUse && (
            <Card title={`${oneDay ? "Pets in use" : "Pets in use per day"} (${words.title})`} sub={`The pet on screen in each active install${oneDay ? "" : ", per day on average"}. Installs, not people.${ignores}${note}`}
                  src={<><code>pet_daily</code> event <code>active</code>, per pet.</>}
                  empty={nothing(...inUse.map(([, n]) => n))}
                  table={{ head: ["Pet", oneDay ? "Installs" : "Installs per day"], rows: inUse.map(([pet, n]) => [pet, installs(n)]) }}>
              <HBars rows={inUse} color="--s1" show={installs} />
            </Card>
          )}

          <Card title={`Pets people want (${words.title})`} sub={`Taps on a pet they couldn't afford yet (the "Not enough paws" pop-up). Counted from app 2.2.4 on. Installs, not people.${ignores}${note}`}
                src={<><code>pet_daily</code> event <code>locked</code>, per pet.</>}
                empty={nothing(...wanted.map(([, n]) => n))}
                table={{ head: ["Pet", "Taps"], rows: wanted }}>
            <HBars rows={wanted} color="--s2" />
          </Card>

          <Card title={`${pawTitle} ${oneDay ? words.title : "per day"}`} sub={`Given = paws from us: 3 for each new account's first pet, and once 3 for each older account. Paws started on 23 Dec 2026.${withPacks ? " Bought = paws from packs; a refund takes back the ones not used yet (in the table)." : ""}${clock ? "" : " Days are UTC."}${ignores}`}
                src={<><code>paws_ledger.kind</code> (earn / gift, legacy_gift / spend), <code>amount</code>.</>}
                legend={oneDay ? undefined : pawLines.map((x) => [x.name, x.color])}
                empty={nothing(...pawLines.flatMap((x) => x.values), ...takenBack)}
                table={{
                  head: ["Day", ...pawLines.map((x) => x.name), ...(withPacks ? ["Taken back"] : [])],
                  rows: d.paws.per_day.map((x, i) => [x.day, ...pawLines.map((l) => l.values[i] ?? 0), ...(withPacks ? [takenBack[i] ?? 0] : [])]),
                }}>
            {oneDay ? <HBars rows={pawLines.map((x) => [x.name, sum(x.values)])} colors={pawLines.map((x) => x.color)} />
              : <Lines cats={d.paws.per_day.map((x) => md(x.day))} series={pawLines} every={every} />}
          </Card>

          {held && (
            <Card title={`Paws active people hold (${words.title})`} sub={`People who saved a check-in, by the paws they ${range.days === 1 ? "have now" : "had at the end of it"}.${ignores}`}
                  src={<><code>check_ins.created_at</code>; <code>paws_ledger</code> up to the end of the range, summed per account.</>}
                  empty={nothing(...held.map(([, n]) => n))}
                  table={{ head: ["Balance", "People"], rows: held }}>
              <HBars rows={held} color="--s1" />
            </Card>
          )}

          {plans && (
            <Card title={`Free trials started (${words.title}), by plan`} sub={`Each person's first free week, by the plan they are on now. Plus bought without a free week isn't in it: we don't store when it began.${ignores}`}
                  src={<><code>entitlements.trial_started_at</code>; plan from <code>store_product_id</code>.</>}
                  empty={nothing(...plans.map(([, n]) => n))}
                  table={{ head: ["Plan", "People"], rows: plans }}>
              <HBars rows={plans} colors={["--s1", "--s2", "--s3"]} />
            </Card>
          )}

          {stores && (
            <Card title={`Free trials started (${words.title}), by store`} sub={`The same free weeks, by where they were started.${ignores}`}
                  src={<><code>entitlements.trial_started_at</code>, <code>source</code>.</>}
                  empty={nothing(...stores.map(([, n]) => n))}
                  table={{ head: ["Store", "People"], rows: stores }}>
              <HBars rows={stores} colors={["--s1", "--s2", "--s3"]} />
            </Card>
          )}

          <Card title={`Plus started from a pet (${words.title})`} sub={`Plus purchases started from the pet picker, by the pet on screen. Installs, not people.${ignores}${note}`}
                src={<><code>pet_daily</code> event <code>bought</code>, per pet.</>}
                empty={nothing(...plusFromPet.map(([, n]) => n))}
                table={{ head: ["Pet", "Purchases started"], rows: plusFromPet }}>
            <HBars rows={plusFromPet} color="--s4" />
          </Card>

          <Card title={`First-run steps (${words.title})`} sub={`How many new installs reached each step, in the order the first run goes. First check-in counts Save and Skip (${fmt(f.checkin_skip)} skipped). In the newest app versions people choose their pet first, before the check-in; in older ones, after the account (see Starter pet picks). Installs, not people. ${platformNote}${note}`}
                src={<><code>funnel_daily</code>: <code>first_open</code> → <code>checkin_done</code> (of which <code>checkin_skip</code>) → <code>consent_shown</code> → <code>consent_continue</code> → <code>account_ok</code>.</>}
                empty={nothing(...funnel.map(([, n]) => n))}
                table={{ head: ["Step", "Installs"], rows: funnel }}>
            <HBars rows={funnel} colors={["--o1", "--o2", "--o3", "--o4", "--o4"]} />
          </Card>

          <Card title={`App versions in use (${words.title})`} sub={`Share of daily active installs on each version line. Installs, not people. ${platformNote}${note}`}
                src={<><code>pet_daily</code> event <code>active</code> by <code>platform</code>, <code>app_version</code>.</>}
                legend={groups.map((g, i) => [g, verColors[i]] as [string, string])}
                empty={nothing(...verRows.flatMap(([, v]) => v))}
                table={{ head: ["Platform", ...groups], rows: verRows.map(([p, v]) => [p, ...v]) }}>
            <HStack rows={verRows} series={groups.map((g, i) => [g, verColors[i]] as [string, string])} />
          </Card>

          {weekly && (
            <Card title="Weekly active and returning" sub={`Weeks start on Monday. Active = a check-in that week. Returning = check-ins on 2 or more days that week. Left-out accounts not counted. The first week is counted whole; the last can be partial.${ignores}`}
                  src={<><code>check_ins.local_date</code> by week; <code>comeback_left_out</code> excluded.</>}
                  legend={oneWeek ? undefined : [["Active that week", "--s1"], ["Returning (2+ days)", "--s2"]]}
                  empty={nothing(...weeks.map((w) => w.active))}
                  table={{ head: ["Week of", "Active", "Returning"], rows: weeks.map((w) => [w.week, w.active, w.returning]) }}>
              {oneWeek ? <HBars rows={[["Active that week", oneWeek.active], ["Returning (2+ days)", oneWeek.returning]]} colors={["--s1", "--s2"]} />
                : <Lines cats={weeks.map((w) => md(w.week))} series={[{ name: "Active", color: "--s1", values: weeks.map((w) => w.active) }, { name: "Returning", color: "--s2", values: weeks.map((w) => w.returning) }]} every={weeks.length > 8 ? 2 : 1} />}
            </Card>
          )}

          <Playing game={d.adventure} range={range} ignores={ignores} />
        </div>
      </section>

      {/* Another key is another element, and a new one is closed: no range or platform keeps an opened one. The filters are
          plain links today, a whole new page each; this holds if that changes. */}
      <details key={`${range.days} ${platform}`} className={`${s.part} ${s.totals}`}>
        <summary><h2>All-time totals</h2></summary>
        <p className={s.since}>Totals up to this moment. The date you pick doesn&apos;t change them.</p>
        <div className={s.tiles}>
          <Tile k="People with an account" v={fmt(d.people.accounts.guest + d.people.accounts.email)} dd={accounts(d.people.accounts.guest, d.people.accounts.email)} />
          <Tile k="Plus" v={fmt(d.plus.plus_now)} dd={`incl. ${fmt(d.plus.trialing)} on a free trial`} />
          {thisWeek && <Tile k="Active this week" v={fmt(thisWeek.active)} dd={`since Monday; ${fmt(thisWeek.returning)} came back on 2+ days`} />}
        </div>

        <div className={s.grid}>
          <Card title="Plus right now, by plan" sub={`A snapshot of today. We keep one row per person, so there is no history of past subscriptions. ${counted(d.plus.pending_cancel, "renewal is", "renewals are")} due to stop.${ignores}`}
                src={<><code>entitlements</code>: has_plus&apos;s rule; plan from <code>store_product_id</code>.</>}
                table={{ head: ["Plan", "People"], rows: [["Yearly", d.plus.by_plan.yearly], ["Monthly", d.plus.by_plan.monthly], ["Web (plan not known)", d.plus.by_plan.other]] }}>
            <HBars rows={[["Yearly", d.plus.by_plan.yearly], ["Monthly", d.plus.by_plan.monthly], ["Web (plan not known)", d.plus.by_plan.other]]} colors={["--s1", "--s2", "--s3"]} />
          </Card>

          <Card title="Plus right now, by store" sub={`Same snapshot. ${counted(d.plus.in_store_grace, "is", "are")} in the store's grace period; ${counted(d.plus.web_past_due, "web payment is late but still inside its", "web payments are late but still inside their")} 7 days.${ignores}`}
                src={<><code>entitlements.source</code>; <code>grace_until</code>; web <code>past_due</code>.</>}
                table={{ head: ["Store", "People"], rows: [["Google Play", d.plus.by_store.play], ["App Store", d.plus.by_store.apple], ["Web", d.plus.by_store.stripe]] }}>
            <HBars rows={[["Google Play", d.plus.by_store.play], ["App Store", d.plus.by_store.apple], ["Web", d.plus.by_store.stripe]]} colors={["--s1", "--s2", "--s3"]} />
          </Card>

          <Card title="Pets owned, all so far" sub={`People who own each pet: bought with paws, the starter pick, and Bo for accounts from before 2.2 (the old-account gift).${ignores}`}
                src={<><code>owned_pets.pet_id</code>, <code>how</code> (paws / starter / legacy).</>}
                empty={noRows(owned)}
                table={{ head: ["Pet", "Owners"], rows: owned }}>
            <HBars rows={owned} color="--s1" />
          </Card>

          <Card title="Starter pet picks, all so far" sub={`The first pet new people chose with their 3 starting paws. Until app 2.2.4 Bo was selected for them. Only 3-paw pets can be picked.${ignores}`}
                src={<><code>owned_pets</code> where <code>how = &apos;starter&apos;</code>.</>}
                empty={noRows(starter)}
                table={{ head: ["Pet", "Picks"], rows: starter }}>
            <HBars rows={starter} color="--s3" />
          </Card>

          <Card title="Paws people hold now" sub={`Accounts by their paws balance today, among accounts that ever earned or spent a paw.${ignores}`}
                src={<><code>paws_ledger</code>, summed per account, then counted per band.</>}
                table={{ head: ["Balance", "Accounts"], rows: balances }}>
            <HBars rows={balances} color="--s1" />
          </Card>

          <Card title="Where people are, all accounts" sub={`From the country in each account (the phone's region when it was made, or what the person set in Me).${ignores}${small(countries)}`}
                src={<><code>profiles.country</code>, counts only, floor {d.countries.floor}.</>}
                empty={noRows(countries)}
                table={{ head: ["Country", "People"], rows: countries }}>
            <HBars rows={countries} color="--s1" />
          </Card>

          <PlayedSoFar game={d.adventure} ignores={ignores} />
        </div>
      </details>

      <footer className={s.footer}>
        Counts that come from accounts cover <b>people who still have an account</b>: when someone deletes theirs, or a guest account is
        cleared after 12 months, they drop out of the past numbers too. Counts marked &quot;installs&quot; are anonymous app counters:
        one phone = one install, and they keep their history. Totals only: this page never shows a person.
      </footer>
      <Tip />
    </>
  );
}

// Packs of paws for money, and what paws, bought or earned, went to. Once the shop is there.
function Buying({ shop, title, ignores, nothing }: { shop: Shop; title: string; ignores: string; nothing: string }) {
  const sold = sum(shop.packs.map((p) => p.sold)), cents = sum(shop.packs.map((p) => p.usd_cents));
  const paws = sum(shop.spent.map((x) => x.paws)), known = sum(shop.money.map((m) => m.n));
  const places = [...shop.places].sort((a, b) => b.opened - a.opened || b.bought - a.bought || placeName(a.place).localeCompare(placeName(b.place), "en"));
  const spent = shop.spent.map((x) => ({ ...x, name: spentName(x) })).sort((a, b) => b.paws - a.paws || a.name.localeCompare(b.name, "en"));
  const checked = checkedWords(shop.refunds_checked_at, new Date(), sold + shop.refunded.n + shop.unknown_packs > 0);
  const some = sold + shop.unknown_packs + shop.refunded.n + paws + sum(places.map((p) => p.opened + p.bought)) > 0;
  return (
    <Card wide title={title} sub={`Packs of paws sold for money, and what all paws were spent on. Test purchases are not counted. When someone deletes their account, all of it stays counted, but not the person.${ignores}`}
          src={<><code>paw_purchases</code>; <code>paws_ledger</code>; the anonymous counter of shop openings.</>}
          empty={some ? undefined : nothing}>
      <div className={s.tiles}>
        <Tile k="Sold for about" v={dollars(cents)} dd="at our US prices, the lower ones outside the USA and Europe; before Google's share and taxes" />
        <Tile k="Packs sold" v={fmt(sold)} dd="those refunded later too" />
        <Tile k="People who bought" v={fmt(shop.buyers)} dd="who still have an account" />
        <Tile k="Bought a second time" v={fmt(shop.again)} dd="of them, two packs or more so far" />
        <Tile k="Refunded" v={fmt(shop.refunded.n)} dd={`${dollars(shop.refunded.usd_cents)}, by the day of the refund`} />
      </div>
      <div className={s.lists}>
        <ListTable name="Packs" head={["Pack", "Sold", "About"]} rows={shop.packs.map((p) => [packName(p.pack), p.sold, dollars(p.usd_cents)])} />
        <ListTable name="Where they opened the shop" head={["Place", "Opened", "Bought"]} rows={places.map((p) => [placeName(p.place), p.opened, p.bought])} />
        {known > 0 && (
          <ListTable name={known < sold ? `What people paid (known for ${fmt(known)} of ${fmt(sold)} packs)` : "What people paid"} head={["Currency", "Packs", "Paid"]}
                     rows={[...shop.money].sort((a, b) => Number(a.currency === "other") - Number(b.currency === "other") || b.n - a.n || a.currency.localeCompare(b.currency, "en")).map((m) => (m.currency === "other" ? ["Small countries", m.n, "not shown"] : [m.currency, m.n, paid(m.micros, m.currency)]))} />
        )}
      </div>
      {checked && (
        <p className={checked.late ? s.panel : s.sub} role={checked.late ? "alert" : undefined}>{`${checked.words}${checked.late ? " It should happen every day. If this stays for another day, something has stopped." : ""}`}</p>
      )}
      {shop.unknown_packs > 0 && (
        <p className={s.panel} role="alert">{`${counted(shop.unknown_packs, "purchase was", "purchases were")} paid for a pack our server doesn't know. No paws were given. Compare the packs in Play Console with the server's list.`}</p>
      )}
      {paws > 0 && (
        <>
          <ListTable name="What the paws went to" head={["Item", "Paws", "Times"]} rows={spent.map((x) => [x.name, x.paws, x.times])} bar={1} />
          <p className={s.note}>{`Of these ${counted(paws, "paw", "paws")}, ${fmt(shop.spent_from_packs)} ${shop.spent_from_packs === 1 ? "was" : "were"} bought and ${fmt(paws - shop.spent_from_packs)} came from check-ins and gifts. Earned and given paws are used first.`}</p>
        </>
      )}
    </Card>
  );
}

const NO_GAME = "No data yet.";

// The pet adventure in the days picked. Without an answer about it, or before anyone played, the card says so.
function Playing({ game, range, ignores }: { game: Game | undefined; range: Range; ignores: string }) {
  const words = rangeWords(range.days);
  const sat = game ? sittingsOf(game) : 0;
  const some = game !== undefined && game.players + game.used + sat + game.empty + game.short > 0;
  const old = range.days === 90 ? " Phones keep these counts for 35 days, so the older days are not complete." : "";
  return (
    <Card wide title={`The pet adventure (${words.title})`} sub={`How people play the game in the app. Its days are UTC days, and a day is counted once the phone has sent it. People who asked to be left out are not counted.${old}${ignores}`}
          src={<code>adventure_saves</code>}
          empty={some ? undefined : game && game.ever > 0 ? words.nothing : NO_GAME}>
      {game && (
        <>
          <div className={s.tiles}>
            <Tile k="People who played" v={fmt(game.players)} dd="used stamina at least once" />
            <Tile k="Stamina per player and day" v={game.player_days > 0 ? average(game.used / game.player_days) : "–"} dd={`on days they played; ${fmt(game.used)} in all`} />
            <Tile k="Times they played" v={fmt(sat)} dd="a new one starts after 30 minutes without a level" />
            <Tile k="Ran out of stamina" v={fmt(game.empty)} dd={sat > 0 ? `${share(game.empty, sat)} of the times they played` : "times they played"} />
            <Tile k="Not enough to start" v={fmt(game.short)} dd="taps on Start with too little stamina for the level" />
          </div>
          <div className={s.lists}>
            <ListTable name="Stamina used each time they played" head={["Stamina", "Times"]} rows={game.sittings.map((x) => [stepName(x), x.n])} bar={1} />
            {game.empty > 0 && (
              <ListTable name="When a pet ran out of stamina" head={["What they did", "Times"]} rows={[["Went on with another pet", game.changed], ["Stopped", Math.max(0, game.empty - game.changed)]]} bar={1} />
            )}
          </div>
        </>
      )}
    </Card>
  );
}

// The pet adventure up to now: how far people got, and how hard each level is.
function PlayedSoFar({ game, ignores }: { game: Game | undefined; ignores: string }) {
  return (
    <Card wide title="The pet adventure, all so far" sub={`${game && game.ever > 0 ? `${counted(game.ever, "person has", "people have")} a saved game. ` : ""}Wins, losses and weapons count fights, not people. People who asked to be left out are not counted.${ignores}`}
          src={<code>adventure_saves</code>}
          empty={game && game.ever > 0 ? undefined : NO_GAME}>
      {game && (
        <div className={s.lists}>
          <ListTable name="Highest level reached" head={["Level", "People"]} rows={game.reached.map((x) => [stepName(x), x.n])} bar={1} />
          {game.levels.length > 0 && (
            <ListTable name="Wins and losses by level" head={["Level", "Won", "Lost", "Won, in %"]} rows={game.levels.map((x) => [String(x.level), x.won, x.lost, x.won + x.lost > 0 ? share(x.won, x.won + x.lost) : "–"])} />
          )}
          {game.weapons.length > 0 && (
            <ListTable name="Fights by weapon" head={["Weapon", "Fights"]} rows={game.weapons.map((x) => [weaponName(x.weapon), x.n])} bar={1} />
          )}
        </div>
      )}
    </Card>
  );
}

// "12 guests, 3 with email"
const accounts = (guest: number, email: number) => `${fmt(guest)} ${guest === 1 ? "guest" : "guests"}, ${fmt(email)} with email`;

function Tile({ k, v, dd }: { k: string; v: string; dd: string }) {
  return <div className={s.tile}><div className={s.k}>{k}</div><div className={s.v}>{v}</div><div className={s.d}>{dd}</div></div>;
}
