// Made-up people, numbers and places only: this repository is public.
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/lease/route";
import { lastLease, openDoor, resetTries } from "./door";
import { checkLease, type LeaseForm, type LeasePresets } from "./form";
import { leasePdf } from "./pdf";
import { leaseBlocks } from "./text";
import { baht, dayTh, wordsEn, wordsTh } from "./words";

const L: LeasePresets = {
  lessorEn: "MISS TEST OWNER", lessorTh: "นางสาวทดสอบ ตัวอย่าง", lessorId: "0000000000000", bankEn: "Test Bank", bankTh: "ธนาคารทดสอบ",
  branchEn: "Test Branch", branchTh: "สาขาทดสอบ", account: "000-0-00000-0", addressEn: "1/1 Test Road", addressTh: "1/1 ถนนทดสอบ", witness: "MR. TEST WITNESS",
};
const F: LeaseForm = {
  start: "2030-01-01", end: "2030-12-31", per: "month", rent: 21_000, deposit: 40_000, upfront: 21_000, witness: "MR. TEST WITNESS", grace: 7, fine: 500,
  lessee: { name: "MR. ADAM SAMPLE", passport: "X0000001", nationality: "DE" }, others: [{ name: "MRS. EVE SAMPLE", passport: "X0000002", nationality: "BR" }],
};
const words = (f: LeaseForm) => leaseBlocks(f, L, "9-11").map((b) => ("text" in b ? b.text : "")).join("\n");
const env = { LEASE_PASSWORD: "made-up", LEASE_PRESETS: JSON.stringify(L) } as unknown as NodeJS.ProcessEnv;

describe("the lease agreement", () => {
  beforeEach(resetTries);

  it("writes dates and amounts in both languages", () => {
    expect(dayTh("2026-05-01")).toBe("01 พฤษภาคม 2569");
    expect([35_000, 70_000, 21, 101, 1_250_111].map(wordsEn)).toEqual(["Thirty-Five Thousand", "Seventy Thousand", "Twenty-One", "One Hundred One", "One Million Two Hundred Fifty Thousand One Hundred Eleven"]);
    expect([35_000, 70_000, 21, 101, 1_250_111, 10, 1, 11_000_000].map(wordsTh)).toEqual(["สามหมื่นห้าพัน", "เจ็ดหมื่น", "ยี่สิบเอ็ด", "หนึ่งร้อยเอ็ด", "หนึ่งล้านสองแสนห้าหมื่นหนึ่งร้อยสิบเอ็ด", "สิบ", "หนึ่ง", "สิบเอ็ดล้าน"]);
    expect([baht(1750), baht(61.25)]).toEqual(["1,750.-", "61.25"]);
  });

  it("monthly and daily each say their own rent; the upfront amount is in 2.1", () => {
    expect(words(F)).toContain("**Baht 21,000.-** (Twenty-One Thousand Thai Baht) per month");
    expect(words(F)).toContain("more than 7 days, there is a penalty of **Baht 500.-** (Five Hundred Thai Baht) for each day");
    expect(words(F)).toContain("สำหรับเดือนแรกของสัญญา");
    const day = words({ ...F, per: "day", rent: 1500 });
    expect(day).toContain("(One Thousand Five Hundred Thai Baht) per day");
    expect(day).not.toMatch(/per month|monthly rent|เดือนละ|undefined/);
    expect(day).toContain("The first payment of rent, **Baht 21,000.-**");
  });

  it("without a deposit, none is mentioned but to say so", () => {
    const none = words({ ...F, deposit: null });
    expect(none.match(/deposit/gi)).toHaveLength(2); // the heading and 3.1
    expect(none.match(/เงินประกัน/g)).toHaveLength(2);
    expect(none).toContain("No security deposit is required");
    expect(checkLease({ ...F, deposit: null })).toEqual({ form: { ...F, deposit: null } });
    expect(words(F)).not.toContain("No security deposit");
  });

  it("everybody has a line to sign, the witness only if there is one", () => {
    const signs = (f: LeaseForm) => leaseBlocks(f, L, "9-11").flatMap((b) => (b.kind === "sign" ? [b.name] : []));
    expect(signs(F)).toEqual(["MR. ADAM SAMPLE", "MRS. EVE SAMPLE", "MISS TEST OWNER", "MR. TEST WITNESS"]);
    expect(signs({ ...F, witness: null })).toEqual(["MR. ADAM SAMPLE", "MRS. EVE SAMPLE", "MISS TEST OWNER"]);
    expect(words(F)).toMatch(/presence of witness[^]*ต่อหน้าพยาน/);
    expect(words({ ...F, witness: null })).not.toMatch(/witness hereof, .*presence|พยาน/);
  });

  it("checks what is typed", () => {
    expect(checkLease(F)).toEqual({ form: F });
    for (const bad of [{ end: "2029-01-01" }, { start: "2030-02-30" }, { rent: 0 }, { deposit: 1.5 }, { deposit: 0 }, { grace: 0 }, { fine: 0 }, { witness: " " }, { witness: undefined }, { lessee: { ...F.lessee, nationality: "" } }, { per: "week" }, { lessee: { name: "**x**", passport: "1" } }, { others: Array(11).fill(F.lessee) }]) {
      expect(checkLease({ ...F, ...bad })).toHaveProperty("error");
    }
  });

  it("says what's wrong in Thai, or in English if asked", () => {
    expect(checkLease({ ...F, rent: 0 })).toEqual({ error: "กรุณากรอกค่าเช่าเป็นจำนวนเต็มบาท" });
    expect(checkLease({ ...F, rent: 0 }, "en")).toEqual({ error: "Enter the rent in whole baht." });
  });

  it("gives the last agreement only if it's a whole one", () => {
    const last = (v?: string) => lastLease({ LEASE_LAST: v } as unknown as NodeJS.ProcessEnv);
    expect(last(JSON.stringify(F))).toEqual(F);
    for (const bad of [undefined, "", "{", "null", JSON.stringify({ ...F, rent: 0 })]) expect(last(bad)).toBeNull();
  });

  it("makes a PDF, also with ten more people", async () => {
    for (const f of [F, { ...F, others: Array(10).fill(F.lessee) }]) expect((await leasePdf(f, L)).subarray(0, 5).toString()).toBe("%PDF-");
  }, 60_000);

  it("opens with the password only, and stops after five wrong ones", () => {
    expect(openDoor("made-up", "a", {} as NodeJS.ProcessEnv)).toBe("off");
    for (let i = 0; i < 5; i++) expect(openDoor("no", "a", env, 0)).toBe("wrong");
    expect(openDoor("made-up", "a", env, 1)).toBe("wait");
    expect(openDoor("made-up", "b", env, 1)).toBe("ok");
    expect(openDoor("made-up", "a", env, 16 * 60_000)).toBe("ok");
  });

  it("sends the lessor's side and the PDF only with the password", async () => {
    Object.assign(process.env, env);
    const ask = (body: unknown) => POST(new Request("https://x.test/api/lease", { method: "POST", body: JSON.stringify(body) }));
    const no = await ask({ password: "no", form: F });
    expect(no.status).toBe(401);
    expect(await no.text()).not.toContain("OWNER");
    expect(await (await ask({ password: "made-up" })).json()).toEqual({ presets: L, last: null });
    process.env.LEASE_LAST = JSON.stringify(F);
    expect(await (await ask({ password: "made-up" })).json()).toEqual({ presets: L, last: F });
    delete process.env.LEASE_LAST;
    const pdf = await ask({ password: "made-up", form: F });
    expect([pdf.status, pdf.headers.get("content-type"), pdf.headers.get("cache-control")]).toEqual([200, "application/pdf", "no-store, max-age=0"]);
    delete process.env.LEASE_PASSWORD;
    delete process.env.LEASE_PRESETS;
  }, 60_000);
});
