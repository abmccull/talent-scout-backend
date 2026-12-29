import type { SupabaseClient } from "@supabase/supabase-js";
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
  AUTH_BODY_LIMIT_BYTES,
  isValidPassword,
  normalizeDisplayName,
  normalizeEmail,
  normalizeUsername,
} from "../_shared/validation.ts";

export interface AuthDeps {
  createClient: (req: Request) => SupabaseClient;
}

function methodNotAllowed(): ApiResponse {
  return handleError("Method not allowed", "METHOD_NOT_ALLOWED");
}

async function handleSignUp(
  req: Request,
  supabase: SupabaseClient,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();

  const body = await readJsonBody(req, AUTH_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }

  const email = normalizeEmail(body.value.email);
  if (!email || !isValidPassword(body.value.password)) {
    return handleError(
      "A valid email and a password of 8-128 characters are required",
      "MISSING_FIELDS",
    );
  }

  const username = normalizeUsername(body.value.username);
  if (username === null) {
    return handleError(
      "Username must be 3-30 characters of letters, numbers, or underscore",
      "INVALID_INPUT",
    );
  }
  const displayName = normalizeDisplayName(body.value.displayName);
  if (displayName === null) {
    return handleError("Display name must be 1-80 characters", "INVALID_INPUT");
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password: body.value.password,
    options: {
      data: {
        username,
        display_name: displayName,
      },
    },
  });

  if (error) {
    return handleError(error.message, "SIGNUP_ERROR");
  }

  return handleSuccess({ user: data.user }, 201);
}

async function handleSignIn(
  req: Request,
  supabase: SupabaseClient,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();

  const body = await readJsonBody(req, AUTH_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }

  const email = normalizeEmail(body.value.email);
  if (!email || typeof body.value.password !== "string" || !body.value.password) {
    return handleError("Email and password are required", "MISSING_FIELDS");
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: body.value.password,
  });

  if (error) {
    return handleError("Invalid email or password", "SIGNIN_ERROR");
  }

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, username, display_name, avatar_url, created_at, updated_at")
    .eq("id", data.user?.id)
    .maybeSingle();

  if (profileError) {
    console.error("Error fetching profile:", profileError);
  }

  return handleSuccess({
    user: data.user,
    profile: profileData ?? null,
    session: data.session,
  });
}

async function handleSignOut(
  req: Request,
  supabase: SupabaseClient,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();
  const { error } = await supabase.auth.signOut();
  if (error) {
    return handleError(error.message, "SIGNOUT_ERROR");
  }
  return handleSuccess({ message: "Successfully signed out" });
}

async function handleGetUser(
  req: Request,
  supabase: SupabaseClient,
): Promise<ApiResponse> {
  if (req.method !== "GET") return methodNotAllowed();

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    return handleError("Unauthorized", "UNAUTHORIZED");
  }
  if (!user) {
    return handleError("User not found", "USER_NOT_FOUND");
  }

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, username, display_name, avatar_url, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Error fetching profile:", profileError);
  }

  return handleSuccess({
    user,
    profile: profileData ?? null,
  });
}

async function handleResetPassword(
  req: Request,
  supabase: SupabaseClient,
): Promise<ApiResponse> {
  if (req.method !== "POST") return methodNotAllowed();

  const body = await readJsonBody(req, AUTH_BODY_LIMIT_BYTES);
  if (!body.ok) return body.response;
  if (!isRecord(body.value)) {
    return handleError("Request body must be a JSON object", "INVALID_INPUT");
  }

  const email = normalizeEmail(body.value.email);
  if (!email) {
    return handleError("A valid email is required", "MISSING_FIELDS");
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) {
    return handleError("Unable to start password reset", "RESET_PASSWORD_ERROR");
  }

  return handleSuccess({
    message: "If that account exists, a password reset email will be sent",
  });
}

export async function handleAuthRequest(
  req: Request,
  deps: AuthDeps,
): Promise<ApiResponse> {
  const url = new URL(req.url);
  const action = getRouteAction(url, "auth");

  if (action === "health") {
    if (req.method !== "GET") return methodNotAllowed();
    return handleSuccess({ ok: true, function: "auth" });
  }

  let supabase: SupabaseClient;
  try {
    supabase = deps.createClient(req);
  } catch {
    return handleError("Server is missing Supabase configuration", "CONFIG_ERROR");
  }

  switch (action) {
    case "signup":
      return await handleSignUp(req, supabase);
    case "signin":
      return await handleSignIn(req, supabase);
    case "signout":
      return await handleSignOut(req, supabase);
    case "user":
      return await handleGetUser(req, supabase);
    case "reset-password":
      return await handleResetPassword(req, supabase);
    default:
      return handleError("Invalid endpoint", "INVALID_ENDPOINT");
  }
}

export default createEdgeHandler((req) =>
  handleAuthRequest(req, { createClient: createRequestClient })
);
