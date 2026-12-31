"use client";
import { type FormEvent, type ReactNode, useMemo, useState } from "react";
import { checkLease, type LeaseForm, type LeasePresets, MAX_OTHERS, type Person } from "@/lib/lease/form";
import { type Lang, UI } from "@/lib/lease/ui";

const CODES = "AF AL DZ AD AO AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DO EC EG SV EE ET FJ FI FR GA GM GE DE GH GR GT GN GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KW KG LA LV LB LR LY LI LT LU MO MG MW MY MV ML MT MR MU MX MD MC MN ME MA MZ MM NA NP NL NZ NI NE NG KP MK NO OM PK PS PA PG PY PE PH PL PT QA RO RU RW SA SN RS SC SL SG SK SI SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TT TN TR TM UG UA AE GB US UY UZ VE VN YE ZM ZW".split(" ");
const input = "mt-1 block min-h-11 w-full rounded-lg border border-(--control) bg-(--surface) px-3 py-2 text-(--ink) disabled:cursor-not-allowed disabled:opacity-70";
const button = "min-h-11 rounded-lg bg-(--accent) px-5 py-2 font-semibold text-(--page) disabled:opacity-60";
const nobody = (): Person => ({ name: "", passport: "", nationality: "" });

function Problem({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-lg bg-(--warn) p-3 text-(--warn-text)">{text}</p> : null;
}

function Switch({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:opacity-70">
      <input type="checkbox" role="switch" className="peer sr-only" checked={on} onChange={(e) => set(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 rounded-full bg-(--control) transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-(--ink) after:transition-transform peer-checked:bg-(--accent) peer-checked:after:translate-x-5 peer-checked:after:bg-(--page) peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--accent)" />
      {label}
    </label>
  );
}

/** The agreement as the form's fields hold it. */
const fields = (l: LeaseForm) => ({
  f: { start: l.start, end: l.end, deposit: String(l.deposit ?? ""), upfront: String(l.upfront), per: l.per, rent: String(l.rent), grace: String(l.grace), fine: String(l.fine) },
  hasDeposit: l.deposit !== null, hasWitness: l.witness !== null, witness: l.witness ?? "", people: [l.lessee, ...l.others],
});

export function LeaseApp() {
  const [lang, setLang] = useState<Lang>("th");
  const t = UI[lang];
  const [last, setLast] = useState<LeaseForm | null>(null);
  const [password, setPassword] = useState("");
  const [presets, setPresets] = useState<LeasePresets | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(form?: unknown): Promise<Response | null> {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/lease", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password, form, lang }) });
      if (r.ok) return r;
      setError(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? t.failed);
    } catch {
      setError(t.offline);
    } finally {
      setBusy(false);
    }
    return null;
  }

  const top = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <div role="group" aria-label="ภาษา / Language" className="flex gap-2">
        {([["th", "ไทย"], ["en", "English"]] as const).map(([l, name]) => (
          <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => { setLang(l); setError(""); }}
            className="min-h-11 rounded-lg border border-(--control) px-4 py-2 aria-pressed:border-(--accent) aria-pressed:bg-(--accent) aria-pressed:font-semibold aria-pressed:text-(--page)">{name}</button>
        ))}
      </div>
    </div>
  );
  if (presets) return <div lang={lang}><Lease top={top} lang={lang} presets={presets} last={last} send={send} busy={busy} error={error} setError={setError} /></div>;
  return (
    <form lang={lang} className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await send(); if (r) { const got = await r.json(); setLast(got.last); setPresets(got.presets); } }}>
      {top}
      <label className="block max-w-sm">{t.password}
        <input className={input} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <Problem text={error} />
      <button className={button} disabled={busy}>{busy ? t.checking : t.open}</button>
    </form>
  );
}

function Lease({ top, lang, presets, last, send, busy, error, setError }: {
  top: ReactNode; lang: Lang; presets: LeasePresets; last: LeaseForm | null; send: (form: unknown) => Promise<Response | null>; busy: boolean; error: string; setError: (t: string) => void;
}) {
  const t = UI[lang];
  const [useLast, setUseLast] = useState(false);
  const [typed, setTyped] = useState({ f: { start: "", end: "", deposit: "", upfront: "", per: "month" as "month" | "day", rent: "", grace: "7", fine: "1750" }, hasDeposit: true, hasWitness: true, witness: presets.witness, people: [nobody()] });
  // The last agreement's dates can be changed, the rest of it can't. What was typed stays as it is while it's shown.
  const [lastDates, setLastDates] = useState({ start: last?.start ?? "", end: last?.end ?? "" });
  const { f, hasDeposit, hasWitness, witness, people } = useLast && last ? fields({ ...last, ...lastDates }) : typed;
  const change = (c: Partial<typeof typed>) => setTyped({ ...typed, ...c });
  const countries = useMemo(() => {
    const names = new Intl.DisplayNames(lang, { type: "region" });
    return CODES.map((c) => [c, names.of(c) ?? c] as const).sort((a, b) => a[1].localeCompare(b[1], lang));
  }, [lang]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => change({ f: { ...f, [k]: e.target.value } });
  const setDate = (k: "start" | "end") => (e: { target: { value: string } }) => (useLast ? setLastDates({ ...lastDates, [k]: e.target.value }) : set(k)(e));
  const setPerson = (i: number, k: keyof Person, v: string) => change({ people: people.map((p, n) => (n === i ? { ...p, [k]: v } : p)) });

  async function download(e: FormEvent) {
    e.preventDefault();
    const [lessee, ...others] = people;
    const n = (v: string) => (/^\d+$/.test(v) ? Number(v) : NaN);
    const checked = checkLease({ ...f, deposit: hasDeposit ? n(f.deposit) : null, upfront: n(f.upfront), rent: n(f.rent), grace: n(f.grace), fine: n(f.fine), witness: hasWitness ? witness : null, lessee: lessee!, others }, lang);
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
      <legend className="px-1 font-semibold">{i === 0 ? t.lessee : t.person(i)}</legend>
      <label className="block">{t.name}
        <input className={input} required maxLength={100} placeholder="MR. JOHN SMITH" autoComplete="off" value={p.name} onChange={(e) => setPerson(i, "name", e.target.value)} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">{t.passport}
          <input className={input} required maxLength={100} autoComplete="off" value={p.passport} onChange={(e) => setPerson(i, "passport", e.target.value)} />
        </label>
        <label className="block">{t.nationality}
          <select className={input} required value={p.nationality} onChange={(e) => setPerson(i, "nationality", e.target.value)}>
            <option value="">{t.choose}</option>
            {countries.map(([c, name]) => <option key={c} value={c}>{name}</option>)}
          </select>
        </label>
      </div>
    </fieldset>
  );
  const money = (k: "deposit" | "upfront" | "rent" | "fine" | "grace", label: string) => (
    <label className="block">{label}
      <input className={input} required inputMode="numeric" pattern="[0-9]+" title={t.whole} autoComplete="off" value={f[k]} onChange={set(k)} />
    </label>
  );

  return (
    <form className="space-y-6" onSubmit={download}>
      {top}
      {last ? (
        <div>
          <Switch label={t.last} on={useLast} set={(on) => { setUseLast(on); setError(""); }} />
          {useLast ? <p className="mt-1 text-(--ink-2)">{t.lastNote}</p> : null}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">{t.start}<input className={input} type="date" required value={f.start} onChange={setDate("start")} /></label>
        <label className="block">{t.end}<input className={input} type="date" required min={f.start} value={f.end} onChange={setDate("end")} /></label>
      </div>
      <fieldset disabled={useLast} className="min-w-0 space-y-6">
      {person(people[0]!, 0)}
      <label className="block max-w-xs">{t.others}
        <select className={input} value={people.length - 1} onChange={(e) => { const n = Number(e.target.value) + 1; change({ people: Array.from({ length: n }, (_, i) => people[i] ?? nobody()) }); }}>
          {Array.from({ length: MAX_OTHERS + 1 }, (_, i) => <option key={i}>{i}</option>)}
        </select>
      </label>
      {people.slice(1).map((p, i) => person(p, i + 1))}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">{t.per}
          <select className={input} value={f.per} onChange={set("per")}><option value="month">{t.month}</option><option value="day">{t.day}</option></select>
        </label>
        {money("rent", f.per === "month" ? t.rentMonth : t.rentDay)}
        {money("upfront", t.upfront)}
        <span className="hidden sm:block" />
        {money("grace", t.grace)}
        {money("fine", t.fine)}
      </div>
      <Switch label={t.hasDeposit} on={hasDeposit} set={(on) => change({ hasDeposit: on })} />
      {hasDeposit ? <div className="grid gap-3 sm:grid-cols-2">{money("deposit", t.deposit)}</div> : null}
      <Switch label={t.hasWitness} on={hasWitness} set={(on) => change({ hasWitness: on })} />
      {hasWitness ? (
        <label className="block">{t.witness}
          <input className={input} required maxLength={100} autoComplete="off" value={witness} onChange={(e) => change({ witness: e.target.value })} />
        </label>
      ) : null}
      </fieldset>
      <section className="rounded-lg border border-(--line) p-4">
        <h2 className="font-semibold">{t.lessor}</h2>
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-(--ink-2) sm:grid-cols-[8rem_1fr]">
          {([[t.lName, `${presets.lessorEn} / ${presets.lessorTh}`], [t.lId, presets.lessorId], [t.lBank, lang === "th" ? `${presets.bankTh} ${presets.branchTh}` : `${presets.bankEn}, ${presets.branchEn}`], [t.lAccount, presets.account], [t.lCondo, lang === "th" ? presets.addressTh : presets.addressEn]] as const).map(([k, v]) => (
            <div key={k} className="contents"><dt>{k}</dt><dd className="text-(--ink)">{v}</dd></div>
          ))}
        </dl>
      </section>
      <Problem text={error} />
      <button className={button} disabled={busy}>{busy ? t.making : t.download}</button>
    </form>
  );
}
