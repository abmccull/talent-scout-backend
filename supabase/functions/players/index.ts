import type { SupabaseClient } from "@supabase/supabase-js";
import { authenticateRequest } from "../_shared/auth.ts";
import { createRequestClient } from "../_shared/client.ts";
import {
  createEdgeHandler,
  getRouteAction,
  handleError,
  handleSuccess,
  isRecord,
  readJsonBody,
} from "../_shared/http.ts";
import { defaultRng } from "../_shared/rng.ts";
import type { ApiResponse, Rng } from "../_shared/types.ts";
import {
  GENERATE_BODY_LIMIT_BYTES,
  isPosition,
  isRegionId,
  parseLimit,
  parseScoutSkills,
} from "../_shared/validation.ts";
import { generatePlayer } from "./generate.ts";

export interface PlayersDeps {
  createClient: (req: Request) => SupabaseClient;
  rng?: Rng;
}

function methodNotAllowed(): ApiResponse {
  return handleError("Method not allowed", "METHOD_NOT_ALLOWED");
}

async function handleGeneratePlayer(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
  rng: Rng,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();

  const body = await readJsonBody(req, GENERATE_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }
  if (!isRegionId(body.value.regionId)) {
    return handleError("A supported regionId is required", "MISSING_FIELDS");
  }

  const scoutSkills = parseScoutSkills(body.value.scoutSkills);
  if (!scoutSkills) {
    return handleError("scoutSkills must be an object", "INVALID_INPUT");
  }

  const { player, scoutingReport } = generatePlayer(body.value.regionId, scoutSkills, rng);

  const { data, error } = await supabase
    .from("generated_players")
    .insert({
      user_id: userId,
      name: player.name,
      region_id: player.regionId,
      age: player.age,
      position: player.position,
      attributes: player.attributes,
      potential: player.potential,
      scouting_report: scoutingReport,
    })
    .select()
    .single();

  if (error) {
    console.error("Error saving generated player:", error);
    return handleError("Failed to persist generated player", "GENERATE_PLAYER_ERROR");
  }

  return handleSuccess({
    player: {
      ...player,
      id: data.id,
      scoutingReport,
    },
  }, 201);
}

async function handleGetPlayersByRegion(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const url = new URL(req.url);
  const regionId = url.searchParams.get("regionId");
  const limit = parseLimit(url.searchParams.get("limit"));
  if (!isRegionId(regionId)) {
    return handleError("A supported regionId is required", "MISSING_FIELDS");
  }
  if (limit === null) {
    return handleError("limit must be an integer from 1 to 50", "INVALID_INPUT");
  }

  const { data, error } = await supabase
    .from("generated_players")
    .select("*")
    .eq("user_id", userId)
    .eq("region_id", regionId)
    .order("generated_at", { ascending: false })
    .limit(limit);

  if (error) {
    return handleError("Failed to get players by region", "GET_PLAYERS_ERROR");
  }
  return handleSuccess({ players: data ?? [] });
}

async function handleGetPlayersByPosition(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const url = new URL(req.url);
  const position = url.searchParams.get("position");
  const limit = parseLimit(url.searchParams.get("limit"));
  if (!isPosition(position)) {
    return handleError("A supported position is required", "MISSING_FIELDS");
  }
  if (limit === null) {
    return handleError("limit must be an integer from 1 to 50", "INVALID_INPUT");
  }

  const { data, error } = await supabase
    .from("generated_players")
    .select("*")
    .eq("user_id", userId)
    .eq("position", position)
    .order("generated_at", { ascending: false })
    .limit(limit);

  if (error) {
    return handleError("Failed to get players by position", "GET_PLAYERS_ERROR");
  }
  return handleSuccess({ players: data ?? [] });
}

export async function handlePlayersRequest(
  req: Request,
  deps: PlayersDeps,
): Promise<ApiResponse> {
  const url = new URL(req.url);
  const action = getRouteAction(url, "players");
  if (action === "health") {
    if (req.method !== "GET") return methodNotAllowed();
    return handleSuccess({ ok: true, function: "players" });
  }

  const auth = await authenticateRequest(req, deps.createClient);
  if (!auth.ok) return auth.response;
  const rng = deps.rng ?? defaultRng;

  switch (action) {
    case "generate":
      return await handleGeneratePlayer(req, auth.ctx.supabase, auth.ctx.userId, rng);
    case "getByRegion":
      return await handleGetPlayersByRegion(req, auth.ctx.supabase, auth.ctx.userId);
    case "getByPosition":
      return await handleGetPlayersByPosition(req, auth.ctx.supabase, auth.ctx.userId);
    default:
      return handleError("Invalid endpoint", "INVALID_ENDPOINT");
  }
}

export default createEdgeHandler((req) =>
  handlePlayersRequest(req, { createClient: createRequestClient })
);
