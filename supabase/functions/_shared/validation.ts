import { type Position, POSITIONS, REGIONS, type ScoutSkills } from "./types.ts";

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_SAVE_NAME_LENGTH = 80;
export const MAX_SAVE_VERSION_LENGTH = 32;
export const DEFAULT_LIST_LIMIT = 10;
export const MAX_LIST_LIMIT = 50;
export const AUTH_BODY_LIMIT_BYTES = 16_384;
export const GENERATE_BODY_LIMIT_BYTES = 16_384;
export const SAVE_BODY_LIMIT_BYTES = 1_048_576;

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const email = value.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return null;
  }
  return email;
}

export function isValidPassword(value: unknown): value is string {
  return typeof value === "string" &&
    value.length >= MIN_PASSWORD_LENGTH &&
    value.length <= MAX_PASSWORD_LENGTH;
}

export function normalizeUsername(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (typeof value !== "string") {
    return null;
  }
  const username = value.trim();
  if (!USERNAME_PATTERN.test(username)) {
    return null;
  }
  return username;
}

export function normalizeDisplayName(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  if (typeof value !== "string") {
    return null;
  }
  const displayName = value.trim();
  if (displayName.length < 1 || displayName.length > 80) {
    return null;
  }
  return displayName;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isRegionId(value: unknown): value is string {
  return typeof value === "string" &&
    (REGIONS as readonly string[]).includes(value);
}

export function isPosition(value: unknown): value is Position {
  return typeof value === "string" &&
    (POSITIONS as readonly string[]).includes(value);
}

export function parseLimit(value: string | null): number | null {
  if (value === null || value === "") {
    return DEFAULT_LIST_LIMIT;
  }
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_LIST_LIMIT) {
    return null;
  }
  return parsed;
}

export function clampSkill(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(10, Math.max(0, value));
}

export function parseScoutSkills(value: unknown): ScoutSkills | null {
  if (value === undefined || value === null) {
    return {};
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  return {
    talent_spotting: clampSkill(record.talent_spotting),
    player_potential: clampSkill(record.player_potential),
    goalkeeper_knowledge: clampSkill(record.goalkeeper_knowledge),
    defender_knowledge: clampSkill(record.defender_knowledge),
    midfielder_knowledge: clampSkill(record.midfielder_knowledge),
    forward_knowledge: clampSkill(record.forward_knowledge),
  };
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
