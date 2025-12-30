// app/api/admin/users/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    if (admin.role === "bronze") return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const url = new URL(req.url);
    const q = String(url.searchParams.get("q") ?? "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // profiles
    let prof = supabaseAdmin
      .from("profiles")
      .select("id,nickname,nickname_tag,nickname_full,title_prefix,created_at", { count: "exact" })
      .order("created_at", { ascending: false });

    if (q) {
      // 단순 검색: nickname_full ilike
      prof = prof.ilike("nickname_full", `%${q}%`);
    }

    const { data: profiles, count, error: pErr } = await prof.range(from, to);
    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

    const userIds = (profiles ?? []).map((r: any) => r.id);

    // admin roles
    const { data: roles } = await supabaseAdmin
      .from("admin_roles")
      // ✅ 변경: noticeboard_ids 추가
      .select("user_id,role,noticeboard_id,noticeboard_ids")
      .in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]);

    const roleMap = new Map<string, any>();
    for (const r of roles ?? []) roleMap.set((r as any).user_id, r);

    // points
    const { data: points } = await supabaseAdmin
      .from("user_points")
      .select("user_id,balance")
      .in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]);

    const pointMap = new Map<string, number>();
    for (const p of points ?? []) pointMap.set((p as any).user_id, Number((p as any).balance ?? 0));

    // blocks
    const { data: blocks } = await supabaseAdmin
      .from("user_blocks")
      .select("user_id,blocked_until,reason")
      .in("user_id", userIds.length ? userIds : ["00000000-0000-0000-0000-000000000000"]);

    const blockMap = new Map<string, any>();
    for (const b of blocks ?? []) blockMap.set((b as any).user_id, b);

    const rows = (profiles ?? []).map((u: any) => {
      const r = roleMap.get(u.id);
      const role = r?.role ?? "none";
      const nbId = r?.noticeboard_id ?? null;

      // ✅ 추가: 복수 게시판(배열)
      const nbIds = (r?.noticeboard_ids ?? null) as number[] | null;

      return {
        id: u.id,
        nickname: u.nickname,
        nickname_tag: u.nickname_tag,
        nickname_full: u.nickname_full,
        title_prefix: u.title_prefix,
        created_at: u.created_at,
        points: pointMap.get(u.id) ?? 0,
        // ✅ 변경: noticeboard_ids도 내려줌
        admin: { role, noticeboard_id: nbId, noticeboard_ids: nbIds },
        block: blockMap.get(u.id) ?? null,
      };
    });

    return NextResponse.json({ rows, total: count ?? 0 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "오류" }, { status: 500 });
  }
}
