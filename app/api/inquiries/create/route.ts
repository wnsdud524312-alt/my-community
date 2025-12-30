// app/api/inquiries/create/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { getSessionUserOrThrow } from "@/lib/supabaseRouteClient";

type Body = {
  title: string;
  body: string;
  image_urls?: string[] | null;
};

export async function POST(req: Request) {
  try {
    const { user } = await getSessionUserOrThrow();

    const body = (await req.json()) as Body;
    const title = (body?.title ?? "").trim();
    const msg = (body?.body ?? "").trim();
    const image_urls = Array.isArray(body?.image_urls) ? body.image_urls.filter(Boolean) : [];

    if (!title) return NextResponse.json({ error: "제목이 필요해요." }, { status: 400 });
    if (!msg) return NextResponse.json({ error: "내용이 필요해요." }, { status: 400 });

    // 1) inquiries 생성
    const { data: ins, error: insErr } = await supabaseAdmin
      .from("inquiries")
      .insert({
        user_id: user.id,
        title,
        status: "pending",
      })
      .select("id")
      .single();

    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });

    // 2) 첫 메시지 생성
    const { error: msgErr } = await supabaseAdmin.from("inquiry_messages").insert({
      inquiry_id: ins.id,
      actor_user_id: user.id,
      actor_role: "user",
      body: msg,
      image_urls: image_urls.length ? image_urls : null,
    });

    if (msgErr) return NextResponse.json({ error: msgErr.message }, { status: 400 });

    return NextResponse.json({ ok: true, inquiry_id: ins.id }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "문의 생성 실패" }, { status: 500 });
  }
}
