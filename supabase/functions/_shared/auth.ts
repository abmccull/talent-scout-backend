import type { SupabaseClient } from "@supabase/supabase-js";
import { createRequestClient, requireUser } from "./client.ts";
import { handleError } from "./http.ts";
import type { ApiResponse } from "./types.ts";

export interface AuthedContext {
  supabase: SupabaseClient;
  userId: string;
}

export async function authenticateRequest(
  req: Request,
  createClient: (req: Request) => SupabaseClient = createRequestClient,
): Promise<{ ok: true; ctx: AuthedContext } | { ok: false; response: ApiResponse }> {
  if (!req.headers.get("Authorization")) {
    return {
      ok: false,
      response: handleError("Missing Authorization header", "UNAUTHORIZED"),
    };
  }

  try {
    const supabase = createClient(req);
    const user = await requireUser(supabase);
    if (!user) {
      return {
        ok: false,
        response: handleError("Unauthorized", "UNAUTHORIZED"),
      };
    }
    return { ok: true, ctx: { supabase, userId: user.id } };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Authentication error";
    if (message.includes("Missing SUPABASE_URL")) {
      return {
        ok: false,
        response: handleError("Server is missing Supabase configuration", "CONFIG_ERROR"),
      };
    }
    return {
      ok: false,
      response: handleError("Authentication error", "AUTH_ERROR"),
    };
  }
}
