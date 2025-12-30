// app/api/reports/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

const HIDE_THRESHOLD = 3; // 원하면 숫자 바꿔도 됨

type Body = {
  kind: "post" | "comment";
  id: number;
  reason: string;
};

export async function POST(req: Request) {
  try {
    const { user } = await getSessionUserOrThrow();
    const body = (await req.json()) as Body;

    const kind = body?.kind;
    const id = Number(body?.id);
    const reason = (body?.reason ?? "").trim();

    if ((kind !== "post" && kind !== "comment") || !Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
    }
    if (!reason) {
      return NextResponse.json({ error: "신고 사유를 입력해 주세요." }, { status: 400 });
    }

    // 1) 중복 신고 체크 (open 기준)
    let dupQuery = supabaseAdmin
      .from("content_reports")
      .select("id")
      .eq("reporter_user_id", user.id)
      .eq("target_type", kind)
      .eq("status", "open")
      .limit(1);

    dupQuery = kind === "post" ? dupQuery.eq("post_id", id) : dupQuery.eq("comment_id", id);

    const { data: dup, error: dupErr } = await dupQuery;
    if (dupErr) {
      return NextResponse.json({ error: "중복 신고 확인 실패" }, { status: 500 });
    }
    if (dup && dup.length > 0) {
      return NextResponse.json({ error: "이미 신고한 대상이에요." }, { status: 409 });
    }

    // 2) 신고 insert (content_reports 스키마 그대로)
    const insertRow =
      kind === "post"
        ? { target_type: "post", post_id: id, comment_id: null, reporter_user_id: user.id, reason, status: "open" }
        : { target_type: "comment", post_id: null, comment_id: id, reporter_user_id: user.id, reason, status: "open" };

    const { error: insErr } = await supabaseAdmin.from("content_reports").insert([insertRow]);
    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    // 3) 누적 신고 수 계산 (open만)
    let countQuery = supabaseAdmin
      .from("content_reports")
      .select("id", { count: "exact", head: true })
      .eq("target_type", kind)
      .eq("status", "open");

    countQuery = kind === "post" ? countQuery.eq("post_id", id) : countQuery.eq("comment_id", id);

    const { count, error: cErr } = await countQuery;
    if (cErr) {
      // 신고는 들어갔으니 여기서 실패해도 신고 자체는 성공 처리
      return NextResponse.json({ ok: true, hiddenApplied: false }, { status: 200 });
    }

    const openCount = count ?? 0;

    // 4) 임시 숨김 적용
    if (openCount >= HIDE_THRESHOLD) {
      if (kind === "post") {
        await supabaseAdmin.from("posts").update({ is_hidden_by_reports: true }).eq("id", id);
      } else {
        await supabaseAdmin.from("post_comments").update({ is_hidden_by_reports: true }).eq("id", id);
      }
      return NextResponse.json({ ok: true, hiddenApplied: true, openCount }, { status: 200 });
    }

    return NextResponse.json({ ok: true, hiddenApplied: false, openCount }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "신고 실패" }, { status: 500 });
  }
}
