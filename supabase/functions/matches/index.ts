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
import { GENERATE_BODY_LIMIT_BYTES, isRegionId, parseLimit } from "../_shared/validation.ts";
import { generateMatch } from "./generate.ts";

export interface MatchesDeps {
  createClient: (req: Request) => SupabaseClient;
  rng?: Rng;
}

function methodNotAllowed(): ApiResponse {
  return handleError("Method not allowed", "METHOD_NOT_ALLOWED");
}

async function handleGenerateMatch(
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

  let week: number | undefined;
  if (body.value.week !== undefined) {
    if (
      typeof body.value.week !== "number" ||
      !Number.isInteger(body.value.week) ||
      body.value.week < 1 ||
      body.value.week > 38
    ) {
      return handleError("week must be an integer from 1 to 38", "INVALID_INPUT");
    }
    week = body.value.week;
  }

  const match = generateMatch(body.value.regionId, rng, week);
  const { data, error } = await supabase
    .from("generated_matches")
    .insert({
      user_id: userId,
      home_team: match.homeTeam,
      away_team: match.awayTeam,
      location: match.location,
      region_id: match.regionId,
      date: match.date,
      talent_probability: match.talentProbability,
      action_point_cost: match.actionPointCost,
    })
    .select()
    .single();

  if (error) {
    console.error("Error saving generated match:", error);
    return handleError("Failed to persist generated match", "GENERATE_MATCH_ERROR");
  }

  return handleSuccess({ match: { ...match, id: data.id } }, 201);
}

async function handleListMatches(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const url = new URL(req.url);
  const regionId = url.searchParams.get("regionId");
  const limit = parseLimit(url.searchParams.get("limit"));
  if (regionId !== null && !isRegionId(regionId)) {
    return handleError("regionId must be a supported region", "INVALID_INPUT");
  }
  if (limit === null) {
    return handleError("limit must be an integer from 1 to 50", "INVALID_INPUT");
  }

  let query = supabase
    .from("generated_matches")
    .select("*")
    .eq("user_id", userId)
    .order("generated_at", { ascending: false })
    .limit(limit);

  if (regionId) {
    query = query.eq("region_id", regionId);
  }

  const { data, error } = await query;
  if (error) {
    return handleError("Failed to list matches", "GET_MATCHES_ERROR");
  }
  return handleSuccess({ matches: data ?? [] });
}

export async function handleMatchesRequest(
  req: Request,
  deps: MatchesDeps,
): Promise<ApiResponse> {
  const url = new URL(req.url);
  const action = getRouteAction(url, "matches");
  if (action === "health") {
    if (req.method !== "GET") return methodNotAllowed();
    return handleSuccess({ ok: true, function: "matches" });
  }

  const auth = await authenticateRequest(req, deps.createClient);
  if (!auth.ok) return auth.response;
  const rng = deps.rng ?? defaultRng;

  switch (action) {
    case "generate":
      return await handleGenerateMatch(req, auth.ctx.supabase, auth.ctx.userId, rng);
    case "list":
      return await handleListMatches(req, auth.ctx.supabase, auth.ctx.userId);
    default:
      return handleError("Invalid endpoint", "INVALID_ENDPOINT");
  }
}

export default createEdgeHandler((req) =>
  handleMatchesRequest(req, { createClient: createRequestClient })
);
