export interface SupabaseEnv {
  url: string;
  anonKey: string;
}

function readPublishableKey(): string | null {
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && "default" in parsed) {
      const value = (parsed as { default?: unknown }).default;
      return typeof value === "string" && value.length > 0 ? value : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function readSupabaseEnv(): SupabaseEnv | null {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? readPublishableKey() ?? "";
  if (!url || !anonKey) {
    return null;
  }
  return { url, anonKey };
}
