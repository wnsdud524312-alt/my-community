// app/api/admin/ads/[id]/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type PatchBody = {
  kind?: "banner" | "copy" | "youtube" | "event";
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

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { admin } = await requireAdminRole();
    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const p = await params;
    const id = Number(p.id);
    if (!Number.isFinite(id) || id <= 0) {
      return NextResponse.json({ error: "id가 올바르지 않아요." }, { status: 400 });
    }

    const body = (await req.json()) as PatchBody;

    const patch: any = {};
    if (body.kind) patch.kind = body.kind;
    if ("title" in body) patch.title = body.title ?? null;
    if ("body" in body) patch.body = body.body ?? null;
    if ("image_url" in body) patch.image_url = body.image_url ?? null;
    if ("video_url" in body) patch.video_url = body.video_url ?? null;
    if ("link_url" in body) patch.link_url = body.link_url ?? null;
    if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
    if (Number.isFinite(body.sort_order as any)) patch.sort_order = Number(body.sort_order);

    // ✅ 추가
    if ("placement_slug" in body) patch.placement_slug = (body.placement_slug ?? "").trim() || null;
    if ("placement_slot" in body) {
      const s = Number(body.placement_slot);
      patch.placement_slot = Number.isFinite(s) && s >= 0 ? Math.floor(s) : null;
    }

    const { data, error } = await supabaseAdmin
      .from("site_ads")
      .update(patch)
      .eq("id", id)
      .select(
        "id,kind,title,body,image_url,video_url,link_url,is_active,sort_order,placement_slug,placement_slot,created_at,updated_at"
      )
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ad: data }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "수정 실패" }, { status: 500 });
  }
}
