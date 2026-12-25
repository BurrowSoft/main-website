// Where sign-in lands. Only these fixed keys travel through ?next= (sign-in → GitHub → /admin/continue), so the
// parameter can never point anywhere else: an unknown or missing key is the inbox.
export const NEXT_PATHS = {
  dashboard: "/admin/moodbow/dashboard",
} as const;
export type NextKey = keyof typeof NEXT_PATHS;

export function nextKey(v: unknown): NextKey | null {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(NEXT_PATHS, v) ? (v as NextKey) : null;
}

export function nextPath(v: unknown): string {
  const k = nextKey(v);
  return k ? NEXT_PATHS[k] : "/admin/suggestions";
}
