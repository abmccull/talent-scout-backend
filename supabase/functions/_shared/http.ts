import type { ApiResponse, ErrorCode, ErrorResponse, SuccessResponse } from "./types.ts";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export function corsHeaders(): Headers {
  return new Headers(CORS_HEADERS);
}

export function handleError(message: string, code: ErrorCode): ErrorResponse {
  return { error: { message, code } };
}

export function handleSuccess<T>(data: T, status = 200): SuccessResponse<T> {
  return { data, status };
}

export function statusForError(code: ErrorCode): number {
  switch (code) {
    case "UNAUTHORIZED":
    case "AUTH_ERROR":
      return 401;
    case "METHOD_NOT_ALLOWED":
      return 405;
    case "INVALID_ENDPOINT":
    case "USER_NOT_FOUND":
    case "SAVE_NOT_FOUND":
      return 404;
    case "PAYLOAD_TOO_LARGE":
      return 413;
    case "CONFIG_ERROR":
    case "INTERNAL_ERROR":
    case "GENERATE_PLAYER_ERROR":
    case "GENERATE_SCOUT_ERROR":
    case "GENERATE_MATCH_ERROR":
      return 500;
    case "MISSING_FIELDS":
    case "INVALID_INPUT":
    case "SIGNUP_ERROR":
    case "SIGNIN_ERROR":
    case "SIGNOUT_ERROR":
    case "GET_USER_ERROR":
    case "RESET_PASSWORD_ERROR":
    case "LIST_SAVES_ERROR":
    case "CREATE_SAVE_ERROR":
    case "UPDATE_SAVE_ERROR":
    case "UPDATE_AUTOSAVE_ERROR":
    case "FETCH_SAVE_ERROR":
    case "DELETE_SAVE_ERROR":
    case "GET_SAVE_ERROR":
    case "GET_PLAYERS_ERROR":
    case "GET_SCOUTS_ERROR":
    case "GET_MATCHES_ERROR":
      return 400;
    default: {
      const exhaustive: never = code;
      return exhaustive;
    }
  }
}

export function jsonResponse(body: ApiResponse, status?: number): Response {
  const resolvedStatus = status ??
    ("error" in body ? statusForError(body.error.code) : body.status);
  const headers = corsHeaders();
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status: resolvedStatus, headers });
}

export function optionsResponse(): Response {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export function getRouteAction(url: URL, functionName: string): string {
  const segments = url.pathname.split("/").filter(Boolean);
  const last = segments.at(-1) ?? "";
  if (!last || last === functionName) {
    return url.searchParams.get("action") ?? "health";
  }
  return last;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function readJsonBody(
  req: Request,
  maxBytes: number,
): Promise<{ ok: true; value: unknown } | { ok: false; response: ErrorResponse }> {
  const contentLength = req.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    return {
      ok: false,
      response: handleError("Request body is too large", "PAYLOAD_TOO_LARGE"),
    };
  }

  const buffer = await req.arrayBuffer();
  if (buffer.byteLength > maxBytes) {
    return {
      ok: false,
      response: handleError("Request body is too large", "PAYLOAD_TOO_LARGE"),
    };
  }

  if (buffer.byteLength === 0) {
    return {
      ok: false,
      response: handleError("Request body is required", "MISSING_FIELDS"),
    };
  }

  try {
    const text = new TextDecoder().decode(buffer);
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return {
      ok: false,
      response: handleError("Request body must be valid JSON", "INVALID_INPUT"),
    };
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createEdgeHandler(
  handler: (req: Request) => Promise<ApiResponse>,
): { fetch: (req: Request) => Promise<Response> } {
  return {
    fetch: async (req: Request): Promise<Response> => {
      if (req.method === "OPTIONS") {
        return optionsResponse();
      }
      try {
        const body = await handler(req);
        return jsonResponse(body);
      } catch (error) {
        console.error("Unhandled edge function error:", error);
        return jsonResponse(handleError("Internal server error", "INTERNAL_ERROR"));
      }
    },
  };
}
