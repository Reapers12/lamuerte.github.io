import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authorization required" }, 401);

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await caller.auth.getUser(token);
  if (userError || !userData.user || userData.user.id !== "658c61b2-0c08-4b76-9ac7-c9fb1261e5f3") {
    return json({ error: "Only the site owner can manage account sessions" }, 403);
  }

  let body: { user_id?: string; status?: string; role?: string | null };
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const userId = body.user_id;
  const status = body.status;
  if (!userId || !["approved", "rejected", "blocked", "pending"].includes(status || "")) {
    return json({ error: "Invalid user_id or status" }, 400);
  }
  if (userId === userData.user.id) return json({ error: "Owner account cannot be changed" }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (status !== "approved") {
    const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
    if (error) return json({ error: "Could not block account sign-in", details: error.message }, 500);
  }

  const { error: rpcError } = await caller.rpc("owner_set_account_access", {
    p_user_id: userId, p_status: status, p_role: body.role ?? null,
  });
  if (rpcError) {
    if (status !== "approved") await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
    return json({ error: rpcError.message }, 400);
  }

  if (status === "approved") {
    const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
    if (error) return json({ success: true, warning: "Access approved, but account ban could not be cleared: " + error.message });
  }
  return json({ success: true, status, accountSignInBlocked: status !== "approved", dataAccessBlocked: status !== "approved" });
});
