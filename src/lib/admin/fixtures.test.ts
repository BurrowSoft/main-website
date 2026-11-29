// The fixture stand-in (for walking the page without keys) answers every exchange of the contract as the contract
// says, on a fresh copy of the fixture items.
import { beforeEach, describe, expect, it } from "vitest";
import contract from "../../../contracts/admin-suggestions.json";
import type { Request } from "./contract";
import { fixtureCall, resetFixtures } from "./fixtures";

type Exchange = { name: string; request: { headers: Record<string, string>; body: Record<string, unknown> }; response: { status: number; body: Record<string, unknown> } };
const items = contract.fixtures.items;
const resolve = (body: Record<string, unknown>) =>
  Array.isArray(body.items) ? { ...body, items: (body.items as string[]).map((ref) => items[Number(ref.split("/")[1])]) } : body;

beforeEach(() => resetFixtures());

describe("the fixture stand-in", () => {
  // The exchanges about headers (Origin, keys) and the function's own state (`given`: its rate limit, its configured
  // key) are the real function's; the stand-in has no network and no such state.
  const exchanges = (contract.fixtures.exchanges as unknown as (Exchange & { given?: unknown })[]).filter((e) => e.request.headers["x-admin-key"] === "<the key>" && !("Origin" in e.request.headers) && !("given" in e));
  for (const ex of exchanges) {
    it(ex.name, () => {
      resetFixtures();
      const body = { ...ex.request.body } as Request & { body?: string };
      if (body.body === "<2,001 characters>") body.body = "x".repeat(2001);
      const answer = fixtureCall(body);
      expect(answer.status).toBe(ex.response.status);
      if (ex.name === "reply") expect(answer.json).toMatchObject({ ok: true });
      else expect(answer.json).toEqual(resolve(ex.response.body));
    });
  }
});
