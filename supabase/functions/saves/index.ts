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
import type { ApiResponse } from "../_shared/types.ts";
import {
  isUuid,
  MAX_SAVE_NAME_LENGTH,
  MAX_SAVE_VERSION_LENGTH,
  SAVE_BODY_LIMIT_BYTES,
} from "../_shared/validation.ts";

export interface SavesDeps {
  createClient: (req: Request) => SupabaseClient;
}

function methodNotAllowed(): ApiResponse {
  return handleError("Method not allowed", "METHOD_NOT_ALLOWED");
}

function parseSaveName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (name.length < 1 || name.length > MAX_SAVE_NAME_LENGTH) return null;
  return name;
}

function parseSaveVersion(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const version = value.trim();
  if (version.length < 1 || version.length > MAX_SAVE_VERSION_LENGTH) return null;
  return version;
}

async function handleListSaves(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const { data, error } = await supabase
    .from("saved_games")
    .select("id, name, version, is_auto_save, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) {
    return handleError("Failed to list saves", "LIST_SAVES_ERROR");
  }
  return handleSuccess({ saves: data ?? [] });
}

async function handleCreateSave(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();

  const body = await readJsonBody(req, SAVE_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }

  const name = parseSaveName(body.value.name);
  const version = parseSaveVersion(body.value.version);
  if (!name || !version || !isRecord(body.value.gameData)) {
    return handleError("name, version, and gameData object are required", "MISSING_FIELDS");
  }

  const isAutoSave = body.value.isAutoSave === true;

  if (isAutoSave) {
    const { data: existingAutoSave } = await supabase
      .from("saved_games")
      .select("id")
      .eq("user_id", userId)
      .eq("is_auto_save", true)
      .maybeSingle();

    if (existingAutoSave) {
      const { data, error } = await supabase
        .from("saved_games")
        .update({
          version,
          game_data: body.value.gameData,
        })
        .eq("id", existingAutoSave.id)
        .eq("user_id", userId)
        .select()
        .single();

      if (error) {
        return handleError("Failed to update auto-save", "UPDATE_AUTOSAVE_ERROR");
      }
      return handleSuccess({ save: data });
    }
  }

  const { data, error } = await supabase
    .from("saved_games")
    .insert({
      user_id: userId,
      name,
      version,
      is_auto_save: isAutoSave,
      game_data: body.value.gameData,
    })
    .select()
    .single();

  if (error) {
    return handleError("Failed to create save", "CREATE_SAVE_ERROR");
  }
  return handleSuccess({ save: data }, 201);
}

async function handleUpdateSave(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "PUT" && req.method !== "PATCH") return methodNotAllowed();

  const body = await readJsonBody(req, SAVE_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }
  if (!isUuid(body.value.id)) {
    return handleError("A valid save ID is required", "MISSING_FIELDS");
  }

  const { data: existingSave, error: fetchError } = await supabase
    .from("saved_games")
    .select("id")
    .eq("id", body.value.id)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    return handleError("Failed to fetch save", "FETCH_SAVE_ERROR");
  }
  if (!existingSave) {
    return handleError("Save not found or does not belong to user", "SAVE_NOT_FOUND");
  }

  const updateData: Record<string, unknown> = {};
  if (body.value.name !== undefined) {
    const name = parseSaveName(body.value.name);
    if (!name) return handleError("Invalid save name", "INVALID_INPUT");
    updateData.name = name;
  }
  if (body.value.version !== undefined) {
    const version = parseSaveVersion(body.value.version);
    if (!version) return handleError("Invalid save version", "INVALID_INPUT");
    updateData.version = version;
  }
  if (body.value.gameData !== undefined) {
    if (!isRecord(body.value.gameData)) {
      return handleError("gameData must be a JSON object", "INVALID_INPUT");
    }
    updateData.game_data = body.value.gameData;
  }

  const { data, error } = await supabase
    .from("saved_games")
    .update(updateData)
    .eq("id", body.value.id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) {
    return handleError("Failed to update save", "UPDATE_SAVE_ERROR");
  }
  return handleSuccess({ save: data });
}

async function handleDeleteSave(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "DELETE") return methodNotAllowed();

  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) {
    return handleError("A valid save ID is required", "MISSING_FIELDS");
  }

  const { data: existingSave, error: fetchError } = await supabase
    .from("saved_games")
    .select("id")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchError) {
    return handleError("Failed to fetch save", "FETCH_SAVE_ERROR");
  }
  if (!existingSave) {
    return handleError("Save not found or does not belong to user", "SAVE_NOT_FOUND");
  }

  const { error } = await supabase
    .from("saved_games")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    return handleError("Failed to delete save", "DELETE_SAVE_ERROR");
  }
  return handleSuccess({ message: "Save deleted successfully" });
}

async function handleGetSave(
  req: Request,
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) {
    return handleError("A valid save ID is required", "MISSING_FIELDS");
  }

  const { data, error } = await supabase
    .from("saved_games")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return handleError("Failed to get save", "GET_SAVE_ERROR");
  }
  if (!data) {
    return handleError("Save not found or does not belong to user", "SAVE_NOT_FOUND");
  }
  return handleSuccess({ save: data });
}

export async function handleSavesRequest(
  req: Request,
  deps: SavesDeps,
): Promise<ApiResponse> {
  const url = new URL(req.url);
  const action = getRouteAction(url, "saves");
  if (action === "health") {
    if (req.method !== "GET") return methodNotAllowed();
    return handleSuccess({ ok: true, function: "saves" });
  }

  const auth = await authenticateRequest(req, deps.createClient);
  if (!auth.ok) return auth.response;

  switch (action) {
    case "list":
      return await handleListSaves(req, auth.ctx.supabase, auth.ctx.userId);
    case "create":
      return await handleCreateSave(req, auth.ctx.supabase, auth.ctx.userId);
    case "update":
      return await handleUpdateSave(req, auth.ctx.supabase, auth.ctx.userId);
    case "delete":
      return await handleDeleteSave(req, auth.ctx.supabase, auth.ctx.userId);
    case "get":
      return await handleGetSave(req, auth.ctx.supabase, auth.ctx.userId);
    default:
      return handleError("Invalid endpoint", "INVALID_ENDPOINT");
  }
}

export default createEdgeHandler((req) =>
  handleSavesRequest(req, { createClient: createRequestClient })
);
