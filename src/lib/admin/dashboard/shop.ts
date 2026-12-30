// The words of the "What people buy" card: packs, places, what paws were spent on, and money. An id not known here shows as
// itself, so a new one is never missing from the card.
import type { Shop } from "./contract";
import { petName } from "./pets";

// "paws_25" -> "25 paws"
export const packName = (pack: string): string => {
  const n = /^paws_([0-9]+)$/.exec(pack)?.[1];
  return n ? `${n} paws` : pack;
};

const PLACES: Record<string, string> = {
  paws: "Paw counter",
  room: "Room",
  scenario: "Scenarios",
  pets: "Pets",
  themes: "Themes",
  feelings: "Feelings",
  tones: "Tone",
  plus: "Plus page",
  other: "Somewhere else",
};
export const placeName = (place: string): string => PLACES[place] ?? place;

// "Pet: Fen"; "Theme: First theme"; "All feelings"; "Color: Bo, Mint"; "Object: Big ball (Mango)"; "Wearable: Red scarf (Mango)".
// The names come with the answer. One without a name shows its id, so a gap is seen.
export function spentName({ kind, id, name, what }: Shop["spent"][number]): string {
  if (kind === "pet") return `Pet: ${petName(id)}`;
  if (!name || !what) return id;
  const pet = petName(id.split(".")[0] ?? "");
  if (what === "unlock") return name;
  if (what === "theme") return `Theme: ${name}`;
  if (what === "color") return `Color: ${pet}, ${name}`;
  return `${what === "object" ? "Object" : "Wearable"}: ${name} (${pet})`;
}

// How long ago the refunds were last read, and whether that is too long. It happens at most once a day, and only when a buy, a
// restore or a message from the store reaches the server: with few of those, two days can pass with nothing wrong. Before the
// first pack nothing is checked at all, so there is nothing to say.
export function checkedWords(at: string | null, now: Date, bought: boolean): { words: string; late: boolean } | null {
  if (at === null) return bought ? { words: "Refunds at Google have never been checked.", late: true } : null;
  const hours = Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 3_600_000));
  const ago = hours < 1 ? "less than an hour ago" : hours < 48 ? `${hours} ${hours === 1 ? "hour" : "hours"} ago` : `${Math.floor(hours / 24)} days ago`;
  return { words: `Refunds at Google were last checked ${ago}.`, late: hours >= 48 };
}

export const dollars = (cents: number): string => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

// A sum in the currency it was paid in, with that currency's own decimals. toLocaleString throws on a code that isn't one.
export function paid(micros: number, currency: string): string {
  const n = micros / 1_000_000;
  return /^[A-Z]{3}$/.test(currency) ? n.toLocaleString("en-US", { style: "currency", currency }) : `${n.toLocaleString("en-US")} ${currency}`;
}
