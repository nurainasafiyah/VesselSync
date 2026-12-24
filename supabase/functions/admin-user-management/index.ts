import { createClient } from "npm:@supabase/supabase-js@2";

type StaffProfileRow = {
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  created_at: string | null;
};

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

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return null;
  }

  return email;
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

Deno.serve(async (request: Request) => {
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
    console.error(
      "Admin user management configuration is incomplete.",
    );
    return jsonResponse(
      { error: "The user management service is not configured." },
      500,
      origin,
    );
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse(
      { error: "Authentication required." },
      401,
      origin,
    );
  }

  const jwt = authorization.slice("Bearer ".length).trim();
  if (!jwt) {
    return jsonResponse(
      { error: "Authentication required." },
      401,
      origin,
    );
  }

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
  const { data: callerProfile, error: callerProfileError } =
    await adminClient
      .from("profiles")
      .select("role")
      .eq("user_id", callerId)
      .maybeSingle();

  if (callerProfileError) {
    console.error("Unable to verify the caller's profile role.");
    return jsonResponse(
      { error: "Unable to verify account permissions." },
      500,
      origin,
    );
  }

  if (!callerProfile || callerProfile.role !== "admin") {
    return jsonResponse(
      { error: "Admin access required." },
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

  if (!body || typeof body !== "object") {
    return jsonResponse(
      { error: "Invalid request body." },
      400,
      origin,
    );
  }

  const action = (body as Record<string, unknown>).action;
  if (action !== "list" && action !== "create") {
    return jsonResponse(
      { error: "Invalid action." },
      400,
      origin,
    );
  }

  if (action === "list") {
    const { data, error } = await adminClient
      .from("profiles")
      .select("user_id, full_name, email, role, created_at")
      .eq("role", "staff")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Unable to list Staff profiles.");
      return jsonResponse(
        { error: "Unable to load Staff accounts." },
        500,
        origin,
      );
    }

    const staffProfiles = ((data ?? []) as StaffProfileRow[])
      .filter((profile) => profile.role === "staff")
      .map((profile) => ({
        user_id: profile.user_id,
        full_name: profile.full_name,
        email: profile.email,
        role: "staff",
        created_at: profile.created_at,
      }));

    return jsonResponse(
      { staff: staffProfiles },
      200,
      origin,
    );
  }

  const requestBody = body as Record<string, unknown>;
  if (
    Object.prototype.hasOwnProperty.call(requestBody, "role") ||
    Object.prototype.hasOwnProperty.call(requestBody, "owner_id")
  ) {
    return jsonResponse(
      { error: "Do not provide role or owner_id." },
      400,
      origin,
    );
  }

  const fullName =
    typeof requestBody.fullName === "string"
      ? requestBody.fullName.trim()
      : "";
  const email = normalizeEmail(requestBody.email);
  const temporaryPassword =
    typeof requestBody.temporaryPassword === "string"
      ? requestBody.temporaryPassword
      : "";

  if (!fullName) {
    return jsonResponse(
      { error: "Full name is required." },
      400,
      origin,
    );
  }
  if (fullName.length > 120) {
    return jsonResponse(
      { error: "Full name must be 120 characters or fewer." },
      400,
      origin,
    );
  }
  if (!email) {
    return jsonResponse(
      { error: "A valid email address is required." },
      400,
      origin,
    );
  }
  if (temporaryPassword.length < 8) {
    return jsonResponse(
      { error: "Temporary password must contain at least 8 characters." },
      400,
      origin,
    );
  }
  if (temporaryPassword.length > 128) {
    return jsonResponse(
      { error: "Temporary password must be 128 characters or fewer." },
      400,
      origin,
    );
  }

  const { data: existingProfile, error: existingProfileError } =
    await adminClient
      .from("profiles")
      .select("user_id, role")
      .eq("email", email)
      .maybeSingle();

  if (existingProfileError) {
    console.error("Unable to check for an existing profile email.");
    return jsonResponse(
      { error: "Unable to verify account availability." },
      500,
      origin,
    );
  }
  if (existingProfile) {
    return jsonResponse(
      { error: "An account with this email already exists." },
      409,
      origin,
    );
  }

  const { data: createdAuth, error: createAuthError } =
    await adminClient.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      app_metadata: {
        must_change_password: true,
      },
      user_metadata: {
        full_name: fullName,
      },
    });

  if (createAuthError || !createdAuth.user) {
    const details =
      `${createAuthError?.code ?? ""} ${createAuthError?.message ?? ""}`
        .toLowerCase();
    if (
      details.includes("already") ||
      details.includes("exists") ||
      details.includes("duplicate")
    ) {
      return jsonResponse(
        { error: "An account with this email already exists." },
        409,
        origin,
      );
    }

    console.error("Unable to create the Staff Auth user.");
    return jsonResponse(
      { error: "Unable to create the Staff account." },
      500,
      origin,
    );
  }

  const createdUserId = createdAuth.user.id;
  const { error: insertProfileError } = await adminClient
    .from("profiles")
    .insert({
      user_id: createdUserId,
      full_name: fullName,
      email,
      role: "staff",
      owner_id: null,
    });

  if (!insertProfileError) {
    return jsonResponse(
      {
        staff: {
          user_id: createdUserId,
          full_name: fullName,
          email,
          role: "staff",
          created_at: createdAuth.user.created_at ?? null,
        },
      },
      201,
      origin,
    );
  }

  const { data: newlyAssociatedProfile, error: profileCheckError } =
    await adminClient
      .from("profiles")
      .select("user_id")
      .eq("user_id", createdUserId)
      .maybeSingle();

  if (profileCheckError) {
    console.error(
      "Profile creation failed and the associated profile could not be verified.",
    );
    return jsonResponse(
      {
        error:
          "The account was created but its profile could not be verified. Admin follow-up is required.",
        unresolved_user_id: createdUserId,
      },
      500,
      origin,
    );
  }

  if (newlyAssociatedProfile) {
    console.error(
      "The profile insert failed despite a profile existing for the newly created user.",
    );
    return jsonResponse(
      {
        error:
          "The account was created but profile setup is unresolved. Admin follow-up is required.",
        unresolved_user_id: createdUserId,
      },
      500,
      origin,
    );
  }

  const { error: rollbackError } =
    await adminClient.auth.admin.deleteUser(createdUserId);

  if (rollbackError) {
    console.error(
      "Failed to roll back the newly created Staff Auth user.",
    );
    return jsonResponse(
      {
        error:
          "The account may be unresolved after profile creation failed. Admin follow-up is required.",
        unresolved_user_id: createdUserId,
      },
      500,
      origin,
    );
  }

  return jsonResponse(
    {
      error:
        "The Staff profile could not be created. The newly created Auth user was removed.",
    },
    500,
    origin,
  );
});
