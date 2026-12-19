import { allowRequest, visitorKey } from "@/lib/limiter";

export const runtime = "nodejs";

function fail(error: string, status: number) {
  return Response.json({ ok: false, error }, { status });
}

/**
 * Create an email account that is ready to sign in at once.
 * Runs on the server with the service role key, so the key never reaches the browser.
 * Email confirmation links are skipped because this copy of Alignify has no mail server set up.
 */
export async function POST(request: Request) {
  if (!allowRequest(`signup:${visitorKey(request)}`, 8)) {
    return fail("Too many tries in a short time. Wait a minute and try again.", 429);
  }

  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { name?: unknown; email?: unknown; password?: unknown };
  } catch {
    return fail("We could not read that request.", 400);
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name) return fail("Enter your name, so the other person knows who answered.", 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email address.", 400);
  if (password.length < 6 || password.length > 200) return fail("Use a password of at least 6 characters.", 400);

  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) return fail("Accounts aren't set up on this copy of Alignify.", 503);

  try {
    const response = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        apikey: key,
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { name },
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      msg?: string;
      message?: string;
      error?: string;
      error_description?: string;
      code?: string;
    };
    if (!response.ok) {
      const reason = `${data.msg ?? ""} ${data.message ?? ""} ${data.error ?? ""} ${data.error_description ?? ""} ${data.code ?? ""}`;
      if (/already|exists|registered|email_exists/i.test(reason)) {
        return fail("An account with this email already exists. Sign in instead.", 409);
      }
      if (/password/i.test(reason)) return fail("Use a password of at least 6 characters.", 400);
      if (/email/i.test(reason)) return fail("That email address doesn't look right.", 400);
      return fail("We could not create the account right now. Try again.", 502);
    }
    return Response.json({ ok: true });
  } catch {
    return fail("Can't reach the cloud right now. Check your internet connection and try again.", 502);
  }
}
