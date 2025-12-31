// app/api/admin/ads/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type AdKind = "banner" | "copy" | "youtube" | "event";

type CreateBody = {
  kind: AdKind;
  title?: string | null;
  body?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  link_url?: string | null;
  is_active?: boolean;
  sort_order?: number;

  // ✅ 추가
  placement_slug?: string | null;
  placement_slot?: number | null;
};

export async function GET() {
  try {
    const { admin } = await requireAdminRole();
    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const { data, error } = await supabaseAdmin
      .from("site_ads")
      .select(
        "id,kind,title,body,image_url,video_url,link_url,is_active,sort_order,placement_slug,placement_slot,created_at,updated_at"
      )
      .order("sort_order", { ascending: true })
      .order("id", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ads: data ?? [] }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const body = (await req.json()) as CreateBody;
    if (!body?.kind) return NextResponse.json({ error: "kind가 필요해요." }, { status: 400 });

    const placement_slug = (body.placement_slug ?? "").trim() || null;
    const placement_slot =
      Number.isFinite(body.placement_slot as any) && Number(body.placement_slot) >= 0
        ? Math.floor(Number(body.placement_slot))
        : null;

    const payload = {
      kind: body.kind,
      title: body.title ?? null,
      body: body.body ?? null,
      image_url: body.image_url ?? null,
      video_url: body.video_url ?? null,
      link_url: body.link_url ?? null,
      is_active: typeof body.is_active === "boolean" ? body.is_active : true,
      sort_order: Number.isFinite(body.sort_order as any) ? Number(body.sort_order) : 0,

      // ✅ 추가
      placement_slug,
      placement_slot,
    };

    const { data, error } = await supabaseAdmin
      .from("site_ads")
      .insert([payload])
      .select(
        "id,kind,title,body,image_url,video_url,link_url,is_active,sort_order,placement_slug,placement_slot,created_at,updated_at"
      )
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ad: data }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "생성 실패" }, { status: 500 });
  }
}
