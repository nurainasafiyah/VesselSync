import { createClient } from "npm:@supabase/supabase-js@2";

const DEPLOYED_SITE_ORIGIN = "https://nurainasafiyah.github.io";
const LOCAL_ORIGIN_PATTERN =
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function getAllowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (origin === DEPLOYED_SITE_ORIGIN) return origin;
  if (LOCAL_ORIGIN_PATTERN.test(origin)) return origin;
  return null;
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = getAllowedOrigin(origin);
  if (!allowedOrigin) return {};

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });
}

function getPublishableKey(): string | null {
  const directKey = Deno.env.get("SUPABASE_ANON_KEY")?.trim();
  if (directKey) return directKey;

  const publishableKeysJson = Deno.env
    .get("SUPABASE_PUBLISHABLE_KEYS")
    ?.trim();
  if (!publishableKeysJson) return null;

  try {
    const publishableKeys = JSON.parse(publishableKeysJson);
    const defaultKey = publishableKeys?.default;
    return typeof defaultKey === "string" && defaultKey.trim()
      ? defaultKey.trim()
      : null;
  } catch {
    return null;
  }
}

function getServiceRoleKey(): string | null {
  const directKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  if (directKey) return directKey;

  const secretKeysJson = Deno.env.get("SUPABASE_SECRET_KEYS")?.trim();
  if (!secretKeysJson) return null;

  try {
    const secretKeys = JSON.parse(secretKeysJson);
    const defaultKey = secretKeys?.default;
    return typeof defaultKey === "string" && defaultKey.trim()
      ? defaultKey.trim()
      : null;
  } catch {
    return null;
  }
}

async function handleRequest(request: Request): Promise<Response> {
  const origin = request.headers.get("Origin");
  const allowedOrigin = getAllowedOrigin(origin);

  if (request.method === "OPTIONS") {
    if (origin && !allowedOrigin) {
      return new Response(null, { status: 403 });
    }

    return new Response(null, {
      status: 204,
      headers: corsHeaders(origin),
    });
  }

  if (origin && !allowedOrigin) {
    return jsonResponse(
      { error: "Origin is not allowed." },
      403,
      origin,
    );
  }

  if (request.method !== "POST") {
    return jsonResponse(
      { error: "Method not allowed." },
      405,
      origin,
    );
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const publishableKey = getPublishableKey();
  const serviceRoleKey = getServiceRoleKey();

  if (!supabaseUrl || !publishableKey || !serviceRoleKey) {
    console.error("Staff password service configuration is incomplete.");
    return jsonResponse(
      { error: "The password service is not configured." },
      500,
      origin,
    );
  }

  const authorization = request.headers.get("Authorization");
  const bearerMatch = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!bearerMatch) {
    return jsonResponse(
      { error: "Authentication required." },
      401,
      origin,
    );
  }

  const jwt = bearerMatch[1];
  const callerClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
    },
  });

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: authData, error: authError } =
    await callerClient.auth.getUser(jwt);
  if (authError || !authData.user) {
    return jsonResponse(
      { error: "Authentication required." },
      401,
      origin,
    );
  }

  const callerId = authData.user.id;
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("user_id", callerId)
    .maybeSingle();

  if (profileError) {
    console.error("Unable to verify the Staff profile.");
    return jsonResponse(
      { error: "Unable to verify account permissions." },
      500,
      origin,
    );
  }

  if (!profile || profile.role !== "staff") {
    return jsonResponse(
      { error: "This operation is available only to Staff accounts." },
      403,
      origin,
    );
  }

  if (authData.user.app_metadata?.must_change_password !== true) {
    return jsonResponse(
      { error: "A first-login password change is not required." },
      403,
      origin,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: "Invalid JSON request body." },
      400,
      origin,
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(
      { error: "Invalid request body." },
      400,
      origin,
    );
  }

  const requestBody = body as Record<string, unknown>;
  const bodyKeys = Object.keys(requestBody);
  if (
    bodyKeys.length !== 1 ||
    bodyKeys[0] !== "newPassword" ||
    typeof requestBody.newPassword !== "string" ||
    requestBody.newPassword.length < 8 ||
    requestBody.newPassword.trim().length === 0
  ) {
    return jsonResponse(
      { error: "Provide a new password of at least 8 characters." },
      400,
      origin,
    );
  }

  const newPassword = requestBody.newPassword;
  const appMetadata = {
    ...authData.user.app_metadata,
    must_change_password: false,
  };

  const { data: updatedAuth, error: updateError } =
    await adminClient.auth.admin.updateUserById(callerId, {
      password: newPassword,
      app_metadata: appMetadata,
    });

  if (updateError || !updatedAuth.user) {
    console.error("Unable to update the Staff password.");
    return jsonResponse(
      { error: "Unable to update the password. Please try again." },
      500,
      origin,
    );
  }

  if (
    updatedAuth.user.id !== callerId ||
    updatedAuth.user.app_metadata?.must_change_password !== false
  ) {
    console.error("The Staff password update was not confirmed.");
    return jsonResponse(
      { error: "The password update could not be confirmed." },
      500,
      origin,
    );
  }

  return jsonResponse(
    { success: true },
    200,
    origin,
  );
}

Deno.serve(async (request: Request) => {
  try {
    return await handleRequest(request);
  } catch {
    console.error("Unexpected error handling a Staff password change.");
    return jsonResponse(
      { error: "Unable to update the password. Please try again." },
      500,
      request.headers.get("Origin"),
    );
  }
});
