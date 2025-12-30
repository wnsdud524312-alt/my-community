// app/api/admin/content/remove/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  kind: "post" | "comment";
  id: number;
  reason?: string;
};

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();
    const body = (await req.json()) as Body;

    const kind = body?.kind;
    const id = Number(body?.id);
    const reason = (body?.reason ?? "").trim();

    if ((kind !== "post" && kind !== "comment") || !Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
    }
    if (!admin) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

    const now = new Date().toISOString();

    // ---------------------------------------------
    // ✅ bronze 권한 체크: target noticeboard_id 계산
    // ---------------------------------------------
    let targetNoticeboardId: number | null = null;

    if (kind === "post") {
      const { data: row, error } = await supabaseAdmin
        .from("posts")
        .select("noticeboard_id")
        .eq("id", id)
        .maybeSingle<{ noticeboard_id: number }>();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      if (!row) return NextResponse.json({ error: "대상을 찾을 수 없어요." }, { status: 404 });

      targetNoticeboardId = Number(row.noticeboard_id);
    } else {
      // comment → post_id → posts.noticeboard_id
      const { data: cRow, error: cErr } = await supabaseAdmin
        .from("post_comments")
        .select("post_id")
        .eq("id", id)
        .maybeSingle<{ post_id: number }>();

      if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });
      if (!cRow?.post_id) return NextResponse.json({ error: "대상을 찾을 수 없어요." }, { status: 404 });

      const { data: pRow, error: pErr } = await supabaseAdmin
        .from("posts")
        .select("noticeboard_id")
        .eq("id", cRow.post_id)
        .maybeSingle<{ noticeboard_id: number }>();

      if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
      if (!pRow) return NextResponse.json({ error: "대상을 찾을 수 없어요." }, { status: 404 });

      targetNoticeboardId = Number(pRow.noticeboard_id);
    }

    if (admin.role === "bronze") {
      const allowed = admin.noticeboard_ids ?? [];
      if (allowed.length === 0) {
        return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
      }

      if (targetNoticeboardId == null || !allowed.includes(targetNoticeboardId)) {
        return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
      }
    }

    // ---------------------------------------------
    // 실제 삭제 처리 (soft remove)
    // ---------------------------------------------
    if (kind === "post") {
      const { error } = await supabaseAdmin
        .from("posts")
        .update({
          is_removed_by_admin: true,
          removed_at: now,
          removed_by: userId,
          removed_reason: reason || null,
        })
        .eq("id", id);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await supabaseAdmin.from("admin_audit_logs").insert([
        {
          actor_user_id: userId,
          actor_role: admin.role,
          action: "POST_REMOVE",
          post_id: id,
          noticeboard_id: targetNoticeboardId,
          details: { reason: reason || null },
        },
      ]);

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    // comment
    const { error } = await supabaseAdmin
      .from("post_comments")
      .update({
        is_removed_by_admin: true,
        removed_at: now,
        removed_by: userId,
        removed_reason: reason || null,
      })
      .eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await supabaseAdmin.from("admin_audit_logs").insert([
      {
        actor_user_id: userId,
        actor_role: admin.role,
        action: "COMMENT_REMOVE",
        comment_id: id,
        noticeboard_id: targetNoticeboardId,
        details: { reason: reason || null },
      },
    ]);

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "삭제 실패" }, { status: 500 });
  }
}
