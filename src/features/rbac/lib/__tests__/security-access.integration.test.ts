import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

// Run against the connected project with its public key, never a user session.
// These checks only read role metadata and do not touch financial records.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const publicClient = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

describe("anonymous role metadata access", () => {
  it.each(["roles", "permissions", "role_permissions"] as const)(
    "does not expose any rows from %s without signing in",
    async (table) => {
      const { data, error } = await publicClient.from(table).select("*").limit(1);
      if (error) {
        expect(error.code).toBe("42501");
        expect(data).toBeNull();
      } else {
        expect(data).toEqual([]);
      }
    },
  );

  it("does not allow anonymous callers to invoke the role visibility helper", async () => {
    const { data, error } = await publicClient.rpc("can_view_role_definitions");
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
  });
});