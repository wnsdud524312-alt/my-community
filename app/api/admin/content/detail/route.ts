// app/api/admin/content/detail/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type AdminRoleRow = {
  role: "gold" | "silver" | "bronze";
  noticeboard_id: number | null;
  noticeboard_ids: number[] | null;
};

async function serverSupabase() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        },
      },
    }
  );
}

function normalizeAllowedBoardIds(admin: AdminRoleRow): number[] {
  const raw = admin.noticeboard_ids;
  const ids =
    Array.isArray(raw) && raw.length > 0
      ? raw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : admin.noticeboard_id != null
      ? [Number(admin.noticeboard_id)].filter((n) => Number.isFinite(n) && n > 0)
      : [];
  return Array.from(new Set(ids));
}

export async function GET(req: Request) {
  try {
    const sb = await serverSupabase();
    const { data: authData } = await sb.auth.getUser();
    if (!authData?.user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

    const { data: admin, error: arErr } = await supabaseAdmin
      .from("admin_roles")
      .select("role, noticeboard_id, noticeboard_ids")
      .eq("user_id", authData.user.id)
      .maybeSingle<AdminRoleRow>();

    if (arErr || !admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const allowed = admin.role === "bronze" ? normalizeAllowedBoardIds(admin) : [];

    const url = new URL(req.url);
    const kind = (url.searchParams.get("kind") ?? "post") as "post" | "comment";
    const id = Number(url.searchParams.get("id"));

    if ((kind !== "post" && kind !== "comment") || !Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "파라미터 오류" }, { status: 400 });
    }

    // ---------------------------------------------
    // post
    // ---------------------------------------------
    if (kind === "post") {
      const { data: row } = await supabaseAdmin
        .from("posts")
        .select(
          "id,noticeboard_id,title,content,author_id,created_at,is_removed_by_admin,is_hidden_by_reports,removed_reason,removed_at,removed_by"
        )
        .eq("id", id)
        .maybeSingle();

      if (!row) return NextResponse.json({ error: "게시글이 없어요." }, { status: 404 });

      if (admin.role === "bronze") {
        const nbid = Number((row as any).noticeboard_id);
        if (!allowed.includes(nbid)) return NextResponse.json({ error: "권한 범위 밖이에요." }, { status: 403 });
      }

      const { data: reports } = await supabaseAdmin
        .from("content_reports")
        .select("id,reporter_user_id,reason,created_at")
        .eq("post_id", id)
        .order("created_at", { ascending: false });

      const reporterIds = Array.from(new Set((reports ?? []).map((r: any) => r.reporter_user_id).filter(Boolean))) as string[];
      const reporterMap = new Map<string, string>();
      if (reporterIds.length) {
        const { data: profs } = await supabaseAdmin.from("profiles").select("id,nickname_full").in("id", reporterIds);
        (profs ?? []).forEach((p: any) => reporterMap.set(p.id, p.nickname_full ?? "크리에이터#(알수없음)"));
      }

      const reportsOut = (reports ?? []).map((r: any) => ({
        id: r.id,
        reporter_user_id: r.reporter_user_id,
        reporter_nickname_full: reporterMap.get(r.reporter_user_id) ?? "크리에이터#(알수없음)",
        reason: r.reason,
        created_at: r.created_at,
      }));

      return NextResponse.json({ row: { ...row, reports: reportsOut, report_count: reportsOut.length } }, { status: 200 });
    }

    // ---------------------------------------------
    // comment (post_comments)
    // ---------------------------------------------
    const { data: row } = await supabaseAdmin
      .from("post_comments")
      .select("id,post_id,content,author_id,created_at,is_removed_by_admin,is_hidden_by_reports,removed_reason,removed_at,removed_by")
      .eq("id", id)
      .maybeSingle();

    if (!row) return NextResponse.json({ error: "댓글이 없어요." }, { status: 404 });

    if (admin.role === "bronze") {
      const postId = Number((row as any).post_id);
      const { data: p } = await supabaseAdmin.from("posts").select("noticeboard_id").eq("id", postId).maybeSingle();
      const nbid = p ? Number((p as any).noticeboard_id) : null;
      if (!nbid || !allowed.includes(nbid)) return NextResponse.json({ error: "권한 범위 밖이에요." }, { status: 403 });
    }

    const { data: reports } = await supabaseAdmin
      .from("content_reports")
      .select("id,reporter_user_id,reason,created_at")
      .eq("comment_id", id)
      .order("created_at", { ascending: false });

    const reporterIds = Array.from(new Set((reports ?? []).map((r: any) => r.reporter_user_id).filter(Boolean))) as string[];
    const reporterMap = new Map<string, string>();
    if (reporterIds.length) {
      const { data: profs } = await supabaseAdmin.from("profiles").select("id,nickname_full").in("id", reporterIds);
      (profs ?? []).forEach((p: any) => reporterMap.set(p.id, p.nickname_full ?? "크리에이터#(알수없음)"));
    }

    const reportsOut = (reports ?? []).map((r: any) => ({
      id: r.id,
      reporter_user_id: r.reporter_user_id,
      reporter_nickname_full: reporterMap.get(r.reporter_user_id) ?? "크리에이터#(알수없음)",
      reason: r.reason,
      created_at: r.created_at,
    }));

    return NextResponse.json({ row: { ...row, reports: reportsOut, report_count: reportsOut.length } }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
