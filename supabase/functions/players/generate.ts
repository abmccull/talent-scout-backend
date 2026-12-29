import { pickOne, randomInt } from "../_shared/rng.ts";
import type {
  GeneratedPlayer,
  PlayerAttributes,
  Position,
  Rng,
  ScoutingReport,
  ScoutSkills,
} from "../_shared/types.ts";
import { POSITIONS } from "../_shared/types.ts";

const FIRST_NAMES: Record<string, string[]> = {
  england: ["Harry", "John", "James", "Adam", "Jack", "Thomas", "William"],
  spain: ["Javier", "Carlos", "Antonio", "Miguel", "David", "Juan", "Sergio"],
  germany: ["Hans", "Thomas", "Franz", "Lukas", "Felix", "Jonas", "Paul"],
  italy: ["Marco", "Antonio", "Giuseppe", "Andrea", "Federico", "Mario", "Alessandro"],
  france: ["Jean", "Antoine", "Pierre", "Nicolas", "Paul", "Hugo", "Louis"],
  brazil: ["Carlos", "Rafael", "Gustavo", "Roberto", "Thiago", "Gabriel", "Lucas"],
  argentina: ["Lionel", "Diego", "Sergio", "Juan", "Gabriel", "Nicolas", "Roberto"],
};

const LAST_NAMES: Record<string, string[]> = {
  england: ["Smith", "Jones", "Williams", "Brown", "Taylor", "Davies", "Wilson"],
  spain: ["Garcia", "Rodriguez", "Fernandez", "Lopez", "Martinez", "Sanchez", "Perez"],
  germany: ["Muller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner"],
  italy: ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo"],
  france: ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit"],
  brazil: ["Silva", "Santos", "Oliveira", "Souza", "Costa", "Pereira", "Almeida"],
  argentina: ["Gonzalez", "Rodriguez", "Fernandez", "Lopez", "Martinez", "Garcia", "Sanchez"],
};

const AGE_RANGES = [
  { min: 16, max: 19, weight: 0.4 },
  { min: 20, max: 23, weight: 0.3 },
  { min: 24, max: 27, weight: 0.2 },
  { min: 28, max: 35, weight: 0.1 },
];

const BASE_RANGES: Record<keyof PlayerAttributes, { min: number; max: number }> = {
  technical: { min: 3, max: 9 },
  physical: { min: 3, max: 9 },
  mental: { min: 3, max: 9 },
};

const POSITION_BOOSTS: Record<Position, PlayerAttributes> = {
  GK: { technical: 0, physical: 1, mental: 1 },
  CB: { technical: 0, physical: 2, mental: 0 },
  RB: { technical: 1, physical: 1, mental: 0 },
  LB: { technical: 1, physical: 1, mental: 0 },
  CDM: { technical: 1, physical: 1, mental: 1 },
  CM: { technical: 2, physical: 0, mental: 1 },
  CAM: { technical: 3, physical: -1, mental: 1 },
  RM: { technical: 2, physical: 1, mental: 0 },
  LM: { technical: 2, physical: 1, mental: 0 },
  RW: { technical: 2, physical: 1, mental: 0 },
  LW: { technical: 2, physical: 1, mental: 0 },
  ST: { technical: 2, physical: 1, mental: 0 },
  CF: { technical: 3, physical: 0, mental: 0 },
};

export function generatePlayerName(region: string, rng: Rng): string {
  const firstNames = FIRST_NAMES[region] ?? FIRST_NAMES.england;
  const lastNames = LAST_NAMES[region] ?? LAST_NAMES.england;
  return `${pickOne(rng, firstNames)} ${pickOne(rng, lastNames)}`;
}

export function generatePlayerAge(rng: Rng): number {
  const random = rng();
  let weightSum = 0;
  for (const range of AGE_RANGES) {
    weightSum += range.weight;
    if (random <= weightSum) {
      return randomInt(rng, range.min, range.max);
    }
  }
  return randomInt(rng, 16, 35);
}

export function generatePlayerPosition(rng: Rng): Position {
  return pickOne(rng, POSITIONS);
}

function positionKnowledge(position: Position, scoutSkills: ScoutSkills): number {
  if (position === "GK") {
    return scoutSkills.goalkeeper_knowledge ?? 0;
  }
  if (position === "CB" || position === "RB" || position === "LB") {
    return scoutSkills.defender_knowledge ?? 0;
  }
  if (
    position === "CDM" || position === "CM" || position === "CAM" ||
    position === "RM" || position === "LM"
  ) {
    return scoutSkills.midfielder_knowledge ?? 0;
  }
  return scoutSkills.forward_knowledge ?? 0;
}

function clampAttribute(value: number): number {
  return Math.max(1, Math.min(10, Math.round(value)));
}

export function generatePlayerAttributes(
  position: Position,
  scoutSkills: ScoutSkills,
  rng: Rng,
): PlayerAttributes {
  const knowledgeImpact = positionKnowledge(position, scoutSkills) / 10;
  const talentSpottingImpact = (scoutSkills.talent_spotting ?? 0) / 10;
  const scoutAdjustment = knowledgeImpact * 2;
  const talentBoost = Math.floor(talentSpottingImpact * 3);

  const attributes = {} as PlayerAttributes;
  for (const attr of ["technical", "physical", "mental"] as const) {
    const boost = POSITION_BOOSTS[position][attr];
    let min = BASE_RANGES[attr].min + boost;
    let max = BASE_RANGES[attr].max + boost;
    min = Math.max(1, min + scoutAdjustment / 2);
    max = Math.min(10, max - scoutAdjustment / 2 + talentBoost);
    if (min > max) {
      const midpoint = (min + max) / 2;
      min = midpoint;
      max = midpoint;
    }
    attributes[attr] = clampAttribute(randomInt(rng, Math.round(min), Math.round(max)));
  }
  return attributes;
}

export function generatePlayerPotential(
  age: number,
  scoutSkills: ScoutSkills,
  rng: Rng,
): number {
  const ageFactor = Math.max(0, 1 - (age - 16) / 14);
  const assessment = (scoutSkills.player_potential ?? 0) / 10;
  const rangeReduction = assessment * 2;
  let min = 5 + rangeReduction / 2;
  let max = 9 - (1 - ageFactor) * 3 - rangeReduction / 2;
  min = Math.max(1, min);
  max = Math.min(10, max);
  if (min > max) {
    const midpoint = (min + max) / 2;
    min = midpoint;
    max = midpoint;
  }
  return clampAttribute(randomInt(rng, Math.round(min), Math.round(max)));
}

function reportCommentForAge(age: number): string {
  if (age < 20) return "Very young player with time to develop.";
  if (age <= 23) return "Young player entering their development prime.";
  if (age <= 27) return "Player in their prime years.";
  return "Experienced player with limited development potential.";
}

function attributeComments(attrs: PlayerAttributes): string[] {
  const comments: string[] = [];
  if (attrs.technical >= 8) comments.push("Technically exceptional.");
  else if (attrs.technical >= 6) comments.push("Good technical ability.");
  else if (attrs.technical <= 4) comments.push("Limited technical skills.");

  if (attrs.physical >= 8) comments.push("Physically dominant.");
  else if (attrs.physical >= 6) comments.push("Physically capable.");
  else if (attrs.physical <= 4) comments.push("Physically needs development.");

  if (attrs.mental >= 8) comments.push("Exceptional mental attributes.");
  else if (attrs.mental >= 6) comments.push("Good mental approach.");
  else if (attrs.mental <= 4) comments.push("Mental aspects need work.");
  return comments;
}

function potentialComment(potential: number): string {
  if (potential >= 9) return "Has world-class potential.";
  if (potential === 8) return "Could develop into an elite player.";
  if (potential === 7) return "Has the potential to be a very good player.";
  if (potential === 6) return "Decent potential to develop further.";
  return "Limited potential for future growth.";
}

function positionComment(position: Position, attrs: PlayerAttributes): string {
  if (position === "GK") {
    return attrs.physical >= 7
      ? "Good physical presence in goal."
      : "Could improve physical presence in goal.";
  }
  if (position === "CB" || position === "RB" || position === "LB") {
    return attrs.physical >= 7
      ? "Strong defensive attributes."
      : "Has room to improve defensively.";
  }
  if (
    position === "CDM" || position === "CM" || position === "CAM" ||
    position === "RM" || position === "LM"
  ) {
    return attrs.technical >= 7
      ? "Technically gifted midfielder."
      : "Midfield fundamentals could improve.";
  }
  return attrs.technical >= 7
    ? "Shows good attacking qualities."
    : "Attacking skills need development.";
}

export function generateReportText(
  player: GeneratedPlayer,
  perceivedAttributes: PlayerAttributes,
  perceivedPotential: number,
): string {
  return [
    reportCommentForAge(player.age),
    ...attributeComments(perceivedAttributes),
    positionComment(player.position, perceivedAttributes),
    potentialComment(perceivedPotential),
  ].join(" ");
}

export function generateScoutingReport(
  player: GeneratedPlayer,
  scoutSkills: ScoutSkills,
  rng: Rng,
): ScoutingReport {
  const talentSpottingImpact = (scoutSkills.talent_spotting ?? 0) / 10;
  const potentialAssessmentImpact = (scoutSkills.player_potential ?? 0) / 10;
  const knowledgeImpact = positionKnowledge(player.position, scoutSkills) / 10;
  const attributeAccuracy = Math.min(
    0.95,
    0.7 + talentSpottingImpact * 0.15 + knowledgeImpact * 0.15,
  );
  const potentialAccuracy = Math.min(
    0.95,
    0.7 + potentialAssessmentImpact * 0.20 + talentSpottingImpact * 0.10,
  );

  const perceivedAttributes = {} as PlayerAttributes;
  for (const attr of ["technical", "physical", "mental"] as const) {
    const maxError = 10 - Math.floor(attributeAccuracy * 10);
    const magnitude = randomInt(rng, 0, maxError);
    const signed = rng() < 0.5 ? -magnitude : magnitude;
    perceivedAttributes[attr] = clampAttribute(player.attributes[attr] + signed);
  }

  const maxPotentialError = 10 - Math.floor(potentialAccuracy * 10);
  const potentialMagnitude = randomInt(rng, 0, maxPotentialError);
  const potentialSigned = rng() < 0.5 ? -potentialMagnitude : potentialMagnitude;
  const perceivedPotential = clampAttribute(player.potential + potentialSigned);

  return {
    perceivedAttributes,
    perceivedPotential,
    reportText: generateReportText(player, perceivedAttributes, perceivedPotential),
    confidence: {
      attributes: Math.floor(attributeAccuracy * 100),
      potential: Math.floor(potentialAccuracy * 100),
    },
  };
}

export function generatePlayer(
  regionId: string,
  scoutSkills: ScoutSkills,
  rng: Rng,
): { player: GeneratedPlayer; scoutingReport: ScoutingReport } {
  const position = generatePlayerPosition(rng);
  const age = generatePlayerAge(rng);
  const attributes = generatePlayerAttributes(position, scoutSkills, rng);
  const potential = generatePlayerPotential(age, scoutSkills, rng);
  const player: GeneratedPlayer = {
    name: generatePlayerName(regionId, rng),
    regionId,
    age,
    position,
    attributes,
    potential,
  };
  return {
    player,
    scoutingReport: generateScoutingReport(player, scoutSkills, rng),
  };
}
