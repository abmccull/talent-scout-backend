import { pickOne, randomInt } from "../_shared/rng.ts";
import type { Rng } from "../_shared/types.ts";

/** Placeholder ranges from schema comments, not live competition data. */
export const PLACEHOLDER_TALENT_PROBABILITY = { min: 0.1, max: 0.5 };
export const PLACEHOLDER_ACTION_POINT_COST = { min: 1, max: 3 };

const PLACEHOLDER_TEAMS = [
  "Northbridge FC",
  "Harbor Athletic",
  "Redstone United",
  "Lakeside Town",
  "Cedar Rovers",
  "Ironworks City",
  "Maple Wanderers",
  "Station Athletic",
];

export interface GeneratedMatch {
  homeTeam: string;
  awayTeam: string;
  location: string;
  regionId: string;
  date: number;
  talentProbability: number;
  actionPointCost: number;
}

export function generateMatch(
  regionId: string,
  rng: Rng,
  week?: number,
): GeneratedMatch {
  const homeTeam = pickOne(rng, PLACEHOLDER_TEAMS);
  let awayTeam = pickOne(rng, PLACEHOLDER_TEAMS);
  while (awayTeam === homeTeam) {
    awayTeam = pickOne(rng, PLACEHOLDER_TEAMS);
  }

  const talentSpan = PLACEHOLDER_TALENT_PROBABILITY.max - PLACEHOLDER_TALENT_PROBABILITY.min;
  const talentProbability = Number(
    (PLACEHOLDER_TALENT_PROBABILITY.min + rng() * talentSpan).toFixed(3),
  );

  return {
    homeTeam,
    awayTeam,
    location: `${homeTeam} Ground`,
    regionId,
    date: week ?? randomInt(rng, 1, 38),
    talentProbability,
    actionPointCost: randomInt(
      rng,
      PLACEHOLDER_ACTION_POINT_COST.min,
      PLACEHOLDER_ACTION_POINT_COST.max,
    ),
  };
}
