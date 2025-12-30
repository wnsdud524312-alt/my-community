// lib/adminGuard.ts
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export type AdminRole = "gold" | "silver" | "bronze";
export type AdminInfo = { role: AdminRole; noticeboard_ids: number[] | null };

export async function requireAdminRole() {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // route handler/edge 환경에 따라 set 불가할 수 있음
          }
        },
      },
    }
  );

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) throw new Error("로그인이 필요해요.");

  const userId = userData.user.id;

  const { data: ar, error: arErr } = await supabaseAdmin
    .from("admin_roles")
    .select("role, noticeboard_ids")
    .eq("user_id", userId)
    .maybeSingle();

  if (arErr) throw new Error(arErr.message);

  const admin: AdminInfo | null = ar?.role
    ? {
        role: ar.role as AdminRole,
        noticeboard_ids: (ar.noticeboard_ids ?? null) as number[] | null,
      }
    : null;

  return { userId, admin };
}

/**
 * ✅ API Route 전용: Authorization Bearer 토큰이 있으면 그걸로 유저 검증
 * (쿠키 세션이 없는 클라이언트 fetch에서도 관리자 인증 가능)
 */
export async function requireAdminRoleFromRequest(req: Request) {
  const auth = req.headers.get("authorization") ?? req.headers.get("Authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : null;

  // 1) Bearer 토큰이 있으면 우선 토큰 기반 인증
  if (bearer) {
    const { data, error } = await supabaseAdmin.auth.getUser(bearer);
    if (error || !data?.user) throw new Error("로그인이 필요해요.");

    const userId = data.user.id;

    const { data: ar, error: arErr } = await supabaseAdmin
      .from("admin_roles")
      .select("role, noticeboard_ids")
      .eq("user_id", userId)
      .maybeSingle();

    if (arErr) throw new Error(arErr.message);

    const admin: AdminInfo | null = ar?.role
      ? {
          role: ar.role as AdminRole,
          noticeboard_ids: (ar.noticeboard_ids ?? null) as number[] | null,
        }
      : null;

    return { userId, admin };
  }

  // 2) 없으면 기존 쿠키 기반
  return requireAdminRole();
}

export function canManageBoard(admin: AdminInfo | null, noticeboardId: number) {
  if (!admin) return false;
  if (admin.role === "gold" || admin.role === "silver") return true;
  const ids = admin.noticeboard_ids ?? [];
  return ids.includes(noticeboardId);
}
