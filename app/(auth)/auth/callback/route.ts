import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/shared/lib/supabase/server";
import { extractRolesFromJwt } from "@/shared/auth/roles";
import { resolveAuthRedirect } from "@/shared/auth/redirect";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const rawNext = searchParams.get("next");

  const supabase = await createSupabaseServerClient();

  let authenticated = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authenticated = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    authenticated = !error;
  }

  if (authenticated) {
    if (type === "recovery") {
      return NextResponse.redirect(`${origin}/reset-password`);
    }
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const jwtRoles = extractRolesFromJwt(session?.access_token);
    const appRoles = Array.isArray(user?.app_metadata?.roles)
      ? (user.app_metadata.roles as string[])
      : [];
    const roles = Array.from(new Set([...jwtRoles, ...appRoles]));
    const target = resolveAuthRedirect(rawNext, roles);
    return NextResponse.redirect(`${origin}${target}`);
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
