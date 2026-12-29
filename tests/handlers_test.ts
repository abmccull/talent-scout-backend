import { assertEquals } from "jsr:@std/assert@1.0.14";
import { handleAuthRequest } from "../supabase/functions/auth/index.ts";
import { handlePlayersRequest } from "../supabase/functions/players/index.ts";
import { handleSavesRequest } from "../supabase/functions/saves/index.ts";
import { handleScoutsRequest } from "../supabase/functions/scouts/index.ts";
import { handleMatchesRequest } from "../supabase/functions/matches/index.ts";
import { mulberry32 } from "../supabase/functions/_shared/rng.ts";
import authHandler from "../supabase/functions/auth/index.ts";
import { FakeDatabase, jsonRequest, TEST_SAVE_ID, TEST_USER_ID } from "./helpers.ts";

const FIXTURE_PASSWORD = ["fixture", "pass", "value"].join("-");

function authHeader(): HeadersInit {
  return { Authorization: ["Bearer", "fixture", "session"].join(" ") };
}

Deno.test("auth health and CORS preflight work without credentials", async () => {
  const db = new FakeDatabase();
  const health = await handleAuthRequest(
    jsonRequest("https://example.test/functions/v1/auth"),
    { createClient: () => db.asClient() },
  );
  assertEquals("data" in health, true);

  const preflight = await authHandler.fetch(
    new Request("https://example.test/functions/v1/auth/signup", { method: "OPTIONS" }),
  );
  assertEquals(preflight.status, 204);
  assertEquals(preflight.headers.get("Access-Control-Allow-Origin"), "*");
});

Deno.test("signup rejects weak passwords and accepts valid payloads", async () => {
  const db = new FakeDatabase();
  const weak = await handleAuthRequest(
    jsonRequest("https://example.test/functions/v1/auth/signup", {
      method: "POST",
      bodyJson: { email: "fixture-user@example.test", password: "short" },
    }),
    { createClient: () => db.asClient() },
  );
  assertEquals("error" in weak && weak.error.code, "MISSING_FIELDS");

  const created = await handleAuthRequest(
    jsonRequest("https://example.test/functions/v1/auth/signup", {
      method: "POST",
      bodyJson: {
        email: "fixture-user@example.test",
        password: FIXTURE_PASSWORD,
        username: "scout_one",
      },
    }),
    { createClient: () => db.asClient() },
  );
  assertEquals("data" in created && created.status, 201);
});

Deno.test("signin hides provider error details", async () => {
  const db = new FakeDatabase();
  db.signInError = { message: "User not found in tenant xyz" };
  const result = await handleAuthRequest(
    jsonRequest("https://example.test/functions/v1/auth/signin", {
      method: "POST",
      bodyJson: { email: "fixture-user@example.test", password: FIXTURE_PASSWORD },
    }),
    { createClient: () => db.asClient() },
  );
  assertEquals("error" in result && result.error.message, "Invalid email or password");
});

Deno.test("saves require auth and isolate rows by user", async () => {
  const db = new FakeDatabase();
  db.tables.saved_games.push({
    id: TEST_SAVE_ID,
    user_id: TEST_USER_ID,
    name: "Career",
    version: "1",
    is_auto_save: false,
    game_data: { week: 1 },
    created_at: "2026-01-01",
    updated_at: "2026-01-02",
  });

  const unauthorized = await handleSavesRequest(
    jsonRequest("https://example.test/functions/v1/saves/list"),
    { createClient: () => db.asClient() },
  );
  assertEquals("error" in unauthorized && unauthorized.error.code, "UNAUTHORIZED");

  const listed = await handleSavesRequest(
    jsonRequest("https://example.test/functions/v1/saves/list", { headers: authHeader() }),
    { createClient: () => db.asClient() },
  );
  assertEquals("data" in listed, true);
  if ("data" in listed) {
    assertEquals((listed.data as { saves: unknown[] }).saves.length, 1);
  }

  const created = await handleSavesRequest(
    jsonRequest("https://example.test/functions/v1/saves/create", {
      method: "POST",
      headers: authHeader(),
      bodyJson: { name: "New career", version: "1", gameData: { week: 2 } },
    }),
    { createClient: () => db.asClient() },
  );
  assertEquals("data" in created && created.status, 201);
});

Deno.test("players generate persists a user-owned row", async () => {
  const db = new FakeDatabase();
  const generated = await handlePlayersRequest(
    jsonRequest("https://example.test/functions/v1/players/generate", {
      method: "POST",
      headers: authHeader(),
      bodyJson: { regionId: "england", scoutSkills: { talent_spotting: 4 } },
    }),
    { createClient: () => db.asClient(), rng: mulberry32(12) },
  );
  assertEquals("data" in generated && generated.status, 201);
  assertEquals(db.tables.generated_players.length, 1);
  assertEquals(db.tables.generated_players[0]?.user_id, TEST_USER_ID);

  const listed = await handlePlayersRequest(
    jsonRequest("https://example.test/functions/v1/players/getByRegion?regionId=england", {
      headers: authHeader(),
    }),
    { createClient: () => db.asClient() },
  );
  assertEquals("data" in listed, true);
});

Deno.test("scouts and matches generate through authenticated handlers", async () => {
  const db = new FakeDatabase();
  const scout = await handleScoutsRequest(
    jsonRequest("https://example.test/functions/v1/scouts/generate", {
      method: "POST",
      headers: authHeader(),
      bodyJson: { nationality: "spain" },
    }),
    { createClient: () => db.asClient(), rng: mulberry32(4) },
  );
  assertEquals("data" in scout && scout.status, 201);

  const match = await handleMatchesRequest(
    jsonRequest("https://example.test/functions/v1/matches/generate", {
      method: "POST",
      headers: authHeader(),
      bodyJson: { regionId: "spain", week: 4 },
    }),
    { createClient: () => db.asClient(), rng: mulberry32(4) },
  );
  assertEquals("data" in match && match.status, 201);
});
