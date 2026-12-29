export type ErrorCode =
  | "INVALID_ENDPOINT"
  | "METHOD_NOT_ALLOWED"
  | "MISSING_FIELDS"
  | "INVALID_INPUT"
  | "PAYLOAD_TOO_LARGE"
  | "UNAUTHORIZED"
  | "AUTH_ERROR"
  | "USER_NOT_FOUND"
  | "SAVE_NOT_FOUND"
  | "SIGNUP_ERROR"
  | "SIGNIN_ERROR"
  | "SIGNOUT_ERROR"
  | "GET_USER_ERROR"
  | "RESET_PASSWORD_ERROR"
  | "LIST_SAVES_ERROR"
  | "CREATE_SAVE_ERROR"
  | "UPDATE_SAVE_ERROR"
  | "UPDATE_AUTOSAVE_ERROR"
  | "FETCH_SAVE_ERROR"
  | "DELETE_SAVE_ERROR"
  | "GET_SAVE_ERROR"
  | "GET_PLAYERS_ERROR"
  | "GENERATE_PLAYER_ERROR"
  | "GET_SCOUTS_ERROR"
  | "GENERATE_SCOUT_ERROR"
  | "GET_MATCHES_ERROR"
  | "GENERATE_MATCH_ERROR"
  | "CONFIG_ERROR"
  | "INTERNAL_ERROR";

export interface ErrorResponse {
  error: {
    message: string;
    code: ErrorCode;
  };
}

export interface SuccessResponse<T = unknown> {
  data: T;
  status: number;
}

export type ApiResponse<T = unknown> = ErrorResponse | SuccessResponse<T>;

export const POSITIONS = [
  "GK",
  "CB",
  "RB",
  "LB",
  "CDM",
  "CM",
  "CAM",
  "RM",
  "LM",
  "RW",
  "LW",
  "ST",
  "CF",
] as const;

export type Position = (typeof POSITIONS)[number];

export const REGIONS = [
  "england",
  "spain",
  "germany",
  "italy",
  "france",
  "brazil",
  "argentina",
] as const;

export type RegionId = (typeof REGIONS)[number];

export interface PlayerAttributes {
  technical: number;
  physical: number;
  mental: number;
}

export interface ScoutSkills {
  talent_spotting?: number;
  player_potential?: number;
  goalkeeper_knowledge?: number;
  defender_knowledge?: number;
  midfielder_knowledge?: number;
  forward_knowledge?: number;
}

export interface GeneratedPlayer {
  name: string;
  regionId: string;
  age: number;
  position: Position;
  attributes: PlayerAttributes;
  potential: number;
}

export interface ScoutingReport {
  perceivedAttributes: PlayerAttributes;
  perceivedPotential: number;
  reportText: string;
  confidence: {
    attributes: number;
    potential: number;
  };
}

export type Rng = () => number;
