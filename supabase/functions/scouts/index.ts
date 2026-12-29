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
import { generateScout } from "./generate.ts";

export interface ScoutsDeps {
  createClient: (req: Request) => SupabaseClient;
  rng?: Rng;
}

function methodNotAllowed(): ApiResponse {
  return handleError("Method not allowed", "METHOD_NOT_ALLOWED");
}

async function handleGenerateScout(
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

  const nationality = body.value.nationality;
  if (nationality !== undefined && !isRegionId(nationality)) {
    return handleError("nationality must be a supported region id", "INVALID_INPUT");
  }

  const scout = generateScout(rng, typeof nationality === "string" ? nationality : undefined);
  const { data, error } = await supabase
    .from("generated_scouts")
    .insert({
      user_id: userId,
      name: scout.name,
      nationality: scout.nationality,
      skills: scout.skills,
      salary: scout.salary,
      description: scout.description,
    })
    .select()
    .single();

  if (error) {
    console.error("Error saving generated scout:", error);
    return handleError("Failed to persist generated scout", "GENERATE_SCOUT_ERROR");
  }

  return handleSuccess({ scout: { ...scout, id: data.id } }, 201);
}

async function handleListScouts(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();
  const limit = parseLimit(new URL(req.url).searchParams.get("limit"));
  if (limit === null) {
    return handleError("limit must be an integer from 1 to 50", "INVALID_INPUT");
  }

  const { data, error } = await supabase
    .from("generated_scouts")
    .select("*")
    .eq("user_id", userId)
    .order("generated_at", { ascending: false })
    .limit(limit);

  if (error) {
    return handleError("Failed to list scouts", "GET_SCOUTS_ERROR");
  }
  return handleSuccess({ scouts: data ?? [] });
}

export async function handleScoutsRequest(
  req: Request,
  deps: ScoutsDeps,
): Promise<ApiResponse> {
  const url = new URL(req.url);
  const action = getRouteAction(url, "scouts");
  if (action === "health") {
    if (req.method !== "GET") return methodNotAllowed();
    return handleSuccess({ ok: true, function: "scouts" });
  }

  const auth = await authenticateRequest(req, deps.createClient);
  if (!auth.ok) return auth.response;
  const rng = deps.rng ?? defaultRng;

  switch (action) {
    case "generate":
      return await handleGenerateScout(req, auth.ctx.supabase, auth.ctx.userId, rng);
    case "list":
      return await handleListScouts(req, auth.ctx.supabase, auth.ctx.userId);
    default:
      return handleError("Invalid endpoint", "INVALID_ENDPOINT");
  }
}

export default createEdgeHandler((req) =>
  handleScoutsRequest(req, { createClient: createRequestClient })
);
