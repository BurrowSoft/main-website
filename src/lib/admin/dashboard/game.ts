// The words of the pet adventure's two cards. An id not known here shows as itself, so a new one is never missing.
import type { Game } from "./contract";

const WEAPONS: Record<string, string> = { beam: "Beam", wand: "Wand", staff: "Staff", bow: "Bow", dagger: "Dagger", sword: "Sword", axe: "Axe", hammer: "Hammer" };
export const weaponName = (id: string): string => WEAPONS[id] ?? id;

// "1–5"; "10 or more" for a group without an end.
export const stepName = ({ from, to }: { from: number; to: number | null }): string => (to === null ? `${from} or more` : `${from}–${to}`);

// How many times people sat down to play: every one is in one group.
export const sittingsOf = (game: Game): number => game.sittings.reduce((a, x) => a + x.n, 0);
