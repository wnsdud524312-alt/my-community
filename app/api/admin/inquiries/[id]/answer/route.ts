// app/api/admin/inquiries/[id]/answer/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type Body = {
  body: string;
  image_urls?: string[] | null;
};

// ✅ params가 깨져도 무조건 동작하게, URL에서 id를 직접 추출
function extractInquiryIdFromUrl(reqUrl: string): number | null {
  try {
    const u = new URL(reqUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    // 예: /api/admin/inquiries/123/answer
    const idx = parts.findIndex((p) => p === "inquiries");
    if (idx < 0) return null;
    const candidate = parts[idx + 1] ?? "";
    const m = String(candidate).match(/\d+/);
    if (!m) return null;
    const n = Number(m[0]);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  } catch {
    return null;
  }
}

export async function POST(
  req: NextRequest,
  _context: { params: Promise<{ id: string }> } // ✅ Next 16 타입 요구사항 충족(우린 안 씀)
) {
  try {
    const { userId, admin } = await requireAdminRole();
    if (!admin) {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }
    if (admin.role !== "gold" && admin.role !== "silver") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const inquiryId = extractInquiryIdFromUrl(req.url);
    if (!inquiryId) {
      return NextResponse.json(
        { error: "잘못된 id", debug: { url: req.url } },
        { status: 400 }
      );
    }

    const body = (await req.json()) as Body;
    const msg = (body?.body ?? "").trim();
    const image_urls = Array.isArray(body?.image_urls)
      ? body.image_urls.filter(Boolean)
      : [];

    if (!msg) {
      return NextResponse.json({ error: "답변 내용이 필요해요." }, { status: 400 });
    }

    // ✅ 문의 존재 확인
    const { data: exists, error: exErr } = await supabaseAdmin
      .from("inquiries")
      .select("id,status")
      .eq("id", inquiryId)
      .maybeSingle();

    if (exErr) return NextResponse.json({ error: exErr.message }, { status: 400 });
    if (!exists) return NextResponse.json({ error: "해당 문의가 없어요." }, { status: 404 });

    // 1) 답변 메시지 추가
    const { error: insErr } = await supabaseAdmin.from("inquiry_messages").insert({
      inquiry_id: inquiryId,
      actor_user_id: userId,
      actor_role: "admin",
      body: msg,
      image_urls: image_urls.length ? image_urls : null,
    });

    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });

    // 2) inquiries 상태 업데이트
    const { error: upErr } = await supabaseAdmin
      .from("inquiries")
      .update({
        status: "answered",
        answered_at: new Date().toISOString(),
        answered_by: userId,
      })
      .eq("id", inquiryId);

    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

    // 3) 운영 로그 (덤프 기준 noticeboard_id nullable)
    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_user_id: userId,
      actor_role: admin.role,
      action: "INQUIRY_ANSWER",
      target_user_id: null,
      noticeboard_id: null,
      details: { inquiry_id: inquiryId },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "답변 실패" },
      { status: 500 }
    );
  }
}
