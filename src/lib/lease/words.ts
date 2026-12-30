// Dates, amounts and countries as the agreement writes them, in English and Thai.
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_TH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

export const dayEn = (iso: string) => `${iso.slice(8)} ${MONTHS_EN[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
/** The Thai year is 543 more. */
export const dayTh = (iso: string) => `${iso.slice(8)} ${MONTHS_TH[+iso.slice(5, 7) - 1]} ${+iso.slice(0, 4) + 543}`;

export const baht = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}.-`.replace(/(\.\d+)\.-$/, "$1");

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
export function wordsEn(n: number): string {
  if (n < 20) return ONES[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  const [size, name]: [number, string] = n < 1000 ? [100, "Hundred"] : n < 1e6 ? [1000, "Thousand"] : [1e6, "Million"];
  const rest = n % size;
  return `${wordsEn(Math.floor(n / size))} ${name}${rest ? ` ${wordsEn(rest)}` : ""}`;
}

const DIGITS_TH = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES_TH = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
export function wordsTh(n: number): string {
  if (n >= 1e6) return `${wordsTh(Math.floor(n / 1e6))}ล้าน${n % 1e6 ? wordsTh(n % 1e6) : ""}`;
  const s = String(n);
  return [...s].map((c, i) => {
    const d = +c, place = s.length - 1 - i;
    if (!d) return "";
    if (place === 1) return (d === 1 ? "" : d === 2 ? "ยี่" : DIGITS_TH[d]) + "สิบ";
    if (place === 0 && d === 1 && s.length > 1) return "เอ็ด";
    return DIGITS_TH[d]! + PLACES_TH[place]!;
  }).join("");
}

const names = { en: new Intl.DisplayNames("en", { type: "region" }), th: new Intl.DisplayNames("th", { type: "region" }) };
export const country = (code: string, l: "en" | "th") => names[l].of(code) ?? code;
