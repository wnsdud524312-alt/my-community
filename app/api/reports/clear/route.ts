// app/api/reports/clear/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  kind: "post" | "comment";
  id: number;
  note?: string;
};

function uniqNums(input: unknown): number[] {
  const arr = Array.isArray(input) ? input : [];
  const nums = arr.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(nums));
}

export async function POST(req: Request) {
  try {
    const { userId, admin } = await requireAdminRole();

    if (!admin) {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const body = (await req.json()) as Body;
    const kind = body?.kind;
    const id = Number(body?.id);
    const note = (body?.note ?? "").trim();

    if ((kind !== "post" && kind !== "comment") || !Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
    }

    // ---------------------------------------------
    // ✅ bronze 권한 체크: target noticeboard_id 계산
    // ---------------------------------------------
    let targetNoticeboardId: number | null = null;

    if (kind === "post") {
      const { data: pRow, error: pErr } = await supabaseAdmin
        .from("posts")
        .select("noticeboard_id")
        .eq("id", id)
        .maybeSingle<{ noticeboard_id: number }>();

      if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
      if (!pRow) return NextResponse.json({ error: "대상을 찾을 수 없어요." }, { status: 404 });

      targetNoticeboardId = Number(pRow.noticeboard_id);
    } else {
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
      const allowed = uniqNums((admin as any).noticeboard_ids ?? []);
      if (allowed.length === 0) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
      if (targetNoticeboardId == null || !allowed.includes(targetNoticeboardId)) {
        return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
      }
    }

    // ---------------------------------------------
    // ✅ 신고 해제 = 임시숨김 플래그만 해제 + 감사 로그
    // ---------------------------------------------
    const now = new Date().toISOString();

    if (kind === "post") {
      const { error } = await supabaseAdmin
        .from("posts")
        .update({ is_hidden_by_reports: false })
        .eq("id", id);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await supabaseAdmin.from("admin_audit_logs").insert([
        {
          actor_user_id: userId,
          actor_role: admin.role,
          action: "REPORT_CLEAR_POST",
          post_id: id,
          noticeboard_id: targetNoticeboardId,
          details: { note: note || null },
          created_at: now,
        },
      ]);

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const { error } = await supabaseAdmin
      .from("post_comments")
      .update({ is_hidden_by_reports: false })
      .eq("id", id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await supabaseAdmin.from("admin_audit_logs").insert([
      {
        actor_user_id: userId,
        actor_role: admin.role,
        action: "REPORT_CLEAR_COMMENT",
        comment_id: id,
        noticeboard_id: targetNoticeboardId,
        details: { note: note || null },
        created_at: now,
      },
    ]);

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "신고 해제 실패" }, { status: 500 });
  }
}
