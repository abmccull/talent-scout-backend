import { pickOne, randomInt } from "../_shared/rng.ts";
import type { Rng } from "../_shared/types.ts";

/** Placeholder salary band from the schema comment, not live market data. */
export const PLACEHOLDER_SALARY_RANGE = { min: 1000, max: 5000 };

const NATIONALITIES = [
  "england",
  "spain",
  "germany",
  "italy",
  "france",
  "brazil",
  "argentina",
] as const;

const FIRST_NAMES = ["Alex", "Sam", "Jordan", "Casey", "Riley", "Morgan", "Quinn"];
const LAST_NAMES = ["Reed", "Walsh", "Nguyen", "Khan", "Costa", "Berg", "Ibrahim"];

export interface GeneratedScout {
  name: string;
  nationality: string;
  skills: {
    talent_spotting: number;
    player_potential: number;
    goalkeeper_knowledge: number;
    defender_knowledge: number;
    midfielder_knowledge: number;
    forward_knowledge: number;
  };
  salary: number;
  description: string;
}

export function generateScout(rng: Rng, nationality?: string): GeneratedScout {
  const resolvedNationality = nationality && NATIONALITIES.includes(
      nationality as typeof NATIONALITIES[number],
    )
    ? nationality
    : pickOne(rng, NATIONALITIES);

  const skills = {
    talent_spotting: randomInt(rng, 1, 10),
    player_potential: randomInt(rng, 1, 10),
    goalkeeper_knowledge: randomInt(rng, 1, 10),
    defender_knowledge: randomInt(rng, 1, 10),
    midfielder_knowledge: randomInt(rng, 1, 10),
    forward_knowledge: randomInt(rng, 1, 10),
  };

  const average = Object.values(skills).reduce((sum, value) => sum + value, 0) /
    Object.values(skills).length;
  const salary = Math.round(
    PLACEHOLDER_SALARY_RANGE.min +
      ((average - 1) / 9) * (PLACEHOLDER_SALARY_RANGE.max - PLACEHOLDER_SALARY_RANGE.min),
  );

  return {
    name: `${pickOne(rng, FIRST_NAMES)} ${pickOne(rng, LAST_NAMES)}`,
    nationality: resolvedNationality,
    skills,
    salary,
    description: `Placeholder scout profile for ${resolvedNationality}. Skill average ${
      average.toFixed(1)
    } / 10.`,
  };
}
