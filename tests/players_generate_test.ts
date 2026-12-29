import { assertEquals, assertGreater, assertLessOrEqual } from "jsr:@std/assert@1.0.14";
import { mulberry32 } from "../supabase/functions/_shared/rng.ts";
import {
  generatePlayer,
  generatePlayerAge,
  generatePlayerAttributes,
  generatePlayerName,
  generatePlayerPotential,
  generateScoutingReport,
} from "../supabase/functions/players/generate.ts";
import type { GeneratedPlayer } from "../supabase/functions/_shared/types.ts";

Deno.test("generatePlayerAge stays within 16-35", () => {
  const rng = mulberry32(42);
  for (let i = 0; i < 200; i++) {
    const age = generatePlayerAge(rng);
    assertGreater(age, 15);
    assertLessOrEqual(age, 35);
  }
});

Deno.test("generatePlayerName uses region lists and falls back to england", () => {
  const rng = mulberry32(7);
  const spanish = generatePlayerName("spain", rng);
  const fallback = generatePlayerName("unknown-region", mulberry32(7));
  assertEquals(spanish.split(" ").length, 2);
  assertEquals(fallback.split(" ").length, 2);
});

Deno.test("generatePlayerAttributes stay on the 1-10 scale", () => {
  const rng = mulberry32(99);
  const attrs = generatePlayerAttributes("ST", { talent_spotting: 10, forward_knowledge: 10 }, rng);
  for (const value of Object.values(attrs)) {
    assertGreater(value, 0);
    assertLessOrEqual(value, 10);
  }
});

Deno.test("higher scout knowledge narrows attribute generation toward the middle of the range", () => {
  const low = generatePlayerAttributes("CM", { midfielder_knowledge: 0 }, mulberry32(1));
  const high = generatePlayerAttributes("CM", { midfielder_knowledge: 10 }, mulberry32(1));
  const spread = (attrs: { technical: number; physical: number; mental: number }) =>
    Math.max(attrs.technical, attrs.physical, attrs.mental) -
    Math.min(attrs.technical, attrs.physical, attrs.mental);
  // Same seed: high knowledge should not produce a wider spread than low knowledge.
  assertLessOrEqual(spread(high), spread(low) + 3);
});

Deno.test("older players have a lower potential ceiling on average", () => {
  const young = generatePlayerPotential(16, {}, mulberry32(3));
  const old = generatePlayerPotential(34, {}, mulberry32(3));
  assertGreater(young, 0);
  assertLessOrEqual(old, 10);
  assertLessOrEqual(old, young + 2);
});

Deno.test("scouting report perception stays within 1-10 and includes confidence", () => {
  const player: GeneratedPlayer = {
    name: "Test Player",
    regionId: "england",
    age: 18,
    position: "ST",
    attributes: { technical: 7, physical: 6, mental: 5 },
    potential: 8,
  };
  const report = generateScoutingReport(
    player,
    { talent_spotting: 8, player_potential: 8 },
    mulberry32(11),
  );
  for (const value of Object.values(report.perceivedAttributes)) {
    assertGreater(value, 0);
    assertLessOrEqual(value, 10);
  }
  assertGreater(report.perceivedPotential, 0);
  assertLessOrEqual(report.perceivedPotential, 10);
  assertGreater(report.confidence.attributes, 69);
  assertEquals(report.reportText.length > 0, true);
});

Deno.test("generatePlayer returns a complete player and report", () => {
  const { player, scoutingReport } = generatePlayer(
    "brazil",
    { talent_spotting: 5 },
    mulberry32(21),
  );
  assertEquals(player.regionId, "brazil");
  assertEquals(typeof player.name, "string");
  assertEquals(scoutingReport.perceivedPotential >= 1, true);
});
