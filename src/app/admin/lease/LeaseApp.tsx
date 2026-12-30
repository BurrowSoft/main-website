"use client";
import { type FormEvent, useMemo, useState } from "react";
import { checkLease, type LeasePresets, MAX_OTHERS, type Person } from "@/lib/lease/form";

const CODES = "AF AL DZ AD AO AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DO EC EG SV EE ET FJ FI FR GA GM GE DE GH GR GT GN GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KW KG LA LV LB LR LY LI LT LU MO MG MW MY MV ML MT MR MU MX MD MC MN ME MA MZ MM NA NP NL NZ NI NE NG KP MK NO OM PK PS PA PG PY PE PH PL PT QA RO RU RW SA SN RS SC SL SG SK SI SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TT TN TR TM UG UA AE GB US UY UZ VE VN YE ZM ZW".split(" ");
const input = "mt-1 block min-h-11 w-full rounded-lg border border-(--control) bg-(--surface) px-3 py-2 text-(--ink)";
const button = "min-h-11 rounded-lg bg-(--accent) px-5 py-2 font-semibold text-(--page) disabled:opacity-60";
const nobody = (): Person => ({ name: "", passport: "", nationality: "" });

function Problem({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-lg bg-(--warn) p-3 text-(--warn-text)">{text}</p> : null;
}

function Switch({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3">
      <input type="checkbox" role="switch" className="peer sr-only" checked={on} onChange={(e) => set(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 rounded-full bg-(--control) transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-(--ink) after:transition-transform peer-checked:bg-(--accent) peer-checked:after:translate-x-5 peer-checked:after:bg-(--page) peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--accent)" />
      {label}
    </label>
  );
}

export function LeaseApp() {
  const [password, setPassword] = useState("");
  const [presets, setPresets] = useState<LeasePresets | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(form?: unknown): Promise<Response | null> {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/lease", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password, form }) });
      if (r.ok) return r;
      setError(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "That didn't work. Please try again.");
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(false);
    }
    return null;
  }

  if (presets) return <Lease presets={presets} send={send} busy={busy} error={error} setError={setError} />;
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await send(); if (r) setPresets((await r.json()).presets); }}>
      <h1 className="text-2xl font-semibold">Lease agreement</h1>
      <label className="block max-w-sm">Password
        <input className={input} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <Problem text={error} />
      <button className={button} disabled={busy}>{busy ? "Checking…" : "Open"}</button>
    </form>
  );
}

function Lease({ presets, send, busy, error, setError }: {
  presets: LeasePresets; send: (form: unknown) => Promise<Response | null>; busy: boolean; error: string; setError: (t: string) => void;
}) {
  const [f, setF] = useState({ start: "", end: "", deposit: "", upfront: "", per: "month" as "month" | "day", rent: "", grace: "7", fine: "1750" });
  const [hasDeposit, setHasDeposit] = useState(true);
  const [hasWitness, setHasWitness] = useState(true);
  const [witness, setWitness] = useState(presets.witness);
  const [people, setPeople] = useState<Person[]>([nobody()]);
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames("en", { type: "region" });
    return CODES.map((c) => [c, names.of(c) ?? c] as const).sort((a, b) => a[1].localeCompare(b[1]));
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setPerson = (i: number, k: keyof Person, v: string) => setPeople(people.map((p, n) => (n === i ? { ...p, [k]: v } : p)));

  async function download(e: FormEvent) {
    e.preventDefault();
    const [lessee, ...others] = people;
    const n = (v: string) => (/^\d+$/.test(v) ? Number(v) : NaN);
    const checked = checkLease({ ...f, deposit: hasDeposit ? n(f.deposit) : null, upfront: n(f.upfront), rent: n(f.rent), grace: n(f.grace), fine: n(f.fine), witness: hasWitness ? witness : null, lessee: lessee!, others });
    if ("error" in checked) return setError(checked.error);
    const r = await send(checked.form);
    if (!r) return;
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `lease-agreement-${f.start}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const person = (p: Person, i: number) => (
    <fieldset key={i} className="space-y-3 rounded-lg border border-(--line) p-4">
      <legend className="px-1 font-semibold">{i === 0 ? "Lessee" : `Person ${i} under the lessee`}</legend>
      <label className="block">Name, with title
        <input className={input} required maxLength={100} placeholder="MR. JOHN SMITH" autoComplete="off" value={p.name} onChange={(e) => setPerson(i, "name", e.target.value)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">Passport number
          <input className={input} required maxLength={100} autoComplete="off" value={p.passport} onChange={(e) => setPerson(i, "passport", e.target.value)} />
        </label>
        <label className="block">Nationality
          <select className={input} required value={p.nationality} onChange={(e) => setPerson(i, "nationality", e.target.value)}>
            <option value="">Choose</option>
            {countries.map(([c, name]) => <option key={c} value={c}>{name}</option>)}
          </select>
        </label>
      </div>
    </fieldset>
  );
  const money = (k: "deposit" | "upfront" | "rent" | "fine" | "grace", label: string) => (
    <label className="block">{label}
      <input className={input} required inputMode="numeric" pattern="[0-9]+" title="Whole numbers only" autoComplete="off" value={f[k]} onChange={set(k)} />
    </label>
  );

  return (
    <form className="space-y-6" onSubmit={download}>
      <h1 className="text-2xl font-semibold">Lease agreement</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">Start date<input className={input} type="date" required value={f.start} onChange={set("start")} /></label>
        <label className="block">End date<input className={input} type="date" required min={f.start} value={f.end} onChange={set("end")} /></label>
      </div>
      {person(people[0]!, 0)}
      <label className="block max-w-xs">Number of people under the lessee
        <select className={input} value={people.length - 1} onChange={(e) => { const n = Number(e.target.value) + 1; setPeople(Array.from({ length: n }, (_, i) => people[i] ?? nobody())); }}>
          {Array.from({ length: MAX_OTHERS + 1 }, (_, i) => <option key={i}>{i}</option>)}
        </select>
      </label>
      {people.slice(1).map((p, i) => person(p, i + 1))}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">Rent is
          <select className={input} value={f.per} onChange={set("per")}><option value="month">Monthly</option><option value="day">Daily</option></select>
        </label>
        {money("rent", f.per === "month" ? "Amount per month (baht)" : "Amount per day (baht)")}
        {money("upfront", "Upfront payment (baht)")}
        <span className="hidden sm:block" />
        {money("grace", "Grace period for late rent (days)")}
        {money("fine", "Fine per day after that (baht)")}
      </div>
      <Switch label="Has deposit" on={hasDeposit} set={setHasDeposit} />
      {hasDeposit ? <div className="grid gap-3 sm:grid-cols-2">{money("deposit", "Deposit (baht)")}</div> : null}
      <Switch label="Has witness" on={hasWitness} set={setHasWitness} />
      {hasWitness ? (
        <label className="block">Witness name, with title
          <input className={input} required maxLength={100} autoComplete="off" value={witness} onChange={(e) => setWitness(e.target.value)} />
        </label>
      ) : null}
      <section className="rounded-lg border border-(--line) p-4">
        <h2 className="font-semibold">Lessor (filled in for you)</h2>
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-(--ink-2) sm:grid-cols-[8rem_1fr]">
          {([["Name", `${presets.lessorEn} / ${presets.lessorTh}`], ["Thai ID", presets.lessorId], ["Bank", `${presets.bankEn}, ${presets.branchEn}`], ["Account", presets.account], ["Condo", presets.addressEn]] as const).map(([k, v]) => (
            <div key={k} className="contents"><dt>{k}</dt><dd className="text-(--ink)">{v}</dd></div>
          ))}
        </dl>
      </section>
      <Problem text={error} />
      <button className={button} disabled={busy}>{busy ? "Making the PDF…" : "Download PDF"}</button>
    </form>
  );
}
