// app/api/admin/logs/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();

    // 운영 로그는 gold/silver만
    if (!admin || (admin.role !== "gold" && admin.role !== "silver")) {
      return NextResponse.json({ error: "권한 없음" }, { status: 403 });
    }

    const url = new URL(req.url);

    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));

    const action = (url.searchParams.get("action") ?? "").trim();
    const actor_role = (url.searchParams.get("actor_role") ?? "").trim();
    const actor_user_id = (url.searchParams.get("actor_user_id") ?? "").trim();
    const target_user_id = (url.searchParams.get("target_user_id") ?? "").trim();

    let q = supabaseAdmin.from("admin_audit_logs").select("*", { count: "exact" });

    if (action) q = q.eq("action", action);
    if (actor_role) q = q.eq("actor_role", actor_role);
    if (actor_user_id) q = q.eq("actor_user_id", actor_user_id);
    if (target_user_id) q = q.eq("target_user_id", target_user_id);

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data: logs, error, count } = await q
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // actor/target 닉네임 맵
    const userIds = Array.from(
      new Set(
        (logs ?? [])
          .flatMap((r: any) => [r.actor_user_id, r.target_user_id])
          .filter(Boolean)
      )
    ) as string[];

    const userMap: Record<string, string> = {};

    if (userIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("id,nickname_full")
        .in("id", userIds);

      for (const p of profiles ?? []) {
        userMap[(p as any).id] = (p as any).nickname_full ?? (p as any).id;
      }
    }

    return NextResponse.json({
      logs: logs ?? [],
      userMap,
      page,
      pageSize,
      total: count ?? 0,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
