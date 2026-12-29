import { assertEquals } from "jsr:@std/assert@1.0.14";
import {
  getRouteAction,
  handleError,
  jsonResponse,
  readJsonBody,
  statusForError,
} from "../supabase/functions/_shared/http.ts";
import {
  isRegionId,
  isUuid,
  normalizeEmail,
  parseLimit,
  parseScoutSkills,
} from "../supabase/functions/_shared/validation.ts";
import { generateMatch } from "../supabase/functions/matches/generate.ts";
import { generateScout, PLACEHOLDER_SALARY_RANGE } from "../supabase/functions/scouts/generate.ts";
import { mulberry32 } from "../supabase/functions/_shared/rng.ts";

Deno.test("statusForError maps auth and validation codes", () => {
  assertEquals(statusForError("UNAUTHORIZED"), 401);
  assertEquals(statusForError("SAVE_NOT_FOUND"), 404);
  assertEquals(statusForError("METHOD_NOT_ALLOWED"), 405);
  assertEquals(statusForError("PAYLOAD_TOO_LARGE"), 413);
  assertEquals(statusForError("MISSING_FIELDS"), 400);
  assertEquals(statusForError("INTERNAL_ERROR"), 500);
});

Deno.test("getRouteAction supports nested paths and health fallback", () => {
  assertEquals(
    getRouteAction(new URL("https://example.test/functions/v1/auth/signup"), "auth"),
    "signup",
  );
  assertEquals(getRouteAction(new URL("https://example.test/functions/v1/auth"), "auth"), "health");
  assertEquals(
    getRouteAction(new URL("https://example.test/functions/v1/saves?action=list"), "saves"),
    "list",
  );
});

Deno.test("jsonResponse includes CORS and no-store headers", async () => {
  const response = jsonResponse(handleError("nope", "UNAUTHORIZED"));
  assertEquals(response.status, 401);
  assertEquals(response.headers.get("Access-Control-Allow-Origin"), "*");
  assertEquals(response.headers.get("Cache-Control"), "no-store");
  const body = await response.json();
  assertEquals(body.error.code, "UNAUTHORIZED");
});

Deno.test("readJsonBody rejects oversized and invalid payloads", async () => {
  const oversized = new Request("https://example.test", {
    method: "POST",
    headers: { "content-length": "100" },
    body: "x".repeat(100),
  });
  const tooBig = await readJsonBody(oversized, 10);
  assertEquals(tooBig.ok, false);

  const invalid = new Request("https://example.test", {
    method: "POST",
    body: "{not-json",
  });
  const parsed = await readJsonBody(invalid, 1000);
  assertEquals(parsed.ok, false);
});

Deno.test("validation helpers accept only expected values", () => {
  assertEquals(normalizeEmail("  Scout@Example.COM "), "scout@example.com");
  assertEquals(normalizeEmail("not-an-email"), null);
  assertEquals(isUuid("11111111-1111-4111-8111-111111111111"), true);
  assertEquals(isUuid("nope"), false);
  assertEquals(isRegionId("spain"), true);
  assertEquals(isRegionId("mars"), false);
  assertEquals(parseLimit(null), 10);
  assertEquals(parseLimit("50"), 50);
  assertEquals(parseLimit("51"), null);
  assertEquals(parseScoutSkills({ talent_spotting: 99 })?.talent_spotting, 10);
  assertEquals(parseScoutSkills("bad"), null);
});

Deno.test("scout and match generators stay inside placeholder ranges", () => {
  const scout = generateScout(mulberry32(5), "italy");
  assertEquals(scout.nationality, "italy");
  assertEquals(scout.salary >= PLACEHOLDER_SALARY_RANGE.min, true);
  assertEquals(scout.salary <= PLACEHOLDER_SALARY_RANGE.max, true);

  const match = generateMatch("england", mulberry32(8), 12);
  assertEquals(match.regionId, "england");
  assertEquals(match.date, 12);
  assertEquals(match.homeTeam === match.awayTeam, false);
  assertEquals(match.talentProbability >= 0.1, true);
  assertEquals(match.talentProbability <= 0.5, true);
});
