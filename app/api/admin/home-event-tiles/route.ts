// app/api/admin/home-event-tiles/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

type TileRow = {
  id: number;
  slot: number;
  title: string;
  image_url: string;
  link_url: string | null;
  is_active: boolean;
  updated_at: string;
  created_at: string;
};

export async function GET() {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from("home_event_tiles")
    .select("id,slot,title,image_url,link_url,is_active,updated_at,created_at")
    .order("slot", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: (data ?? []) as TileRow[] });
}

export async function PUT(req: Request) {
  const { admin } = await requireAdminRole();
  if (!admin || admin.role !== "gold") {
    return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));

  const slot = Number(body?.slot);
  const title = body?.title != null ? String(body.title).trim() : "";
  const imageUrl = body?.image_url != null ? String(body.image_url).trim() : "";
  const linkUrl = body?.link_url != null ? String(body.link_url).trim() : null;
  const isActive = body?.is_active != null ? Boolean(body.is_active) : true;

  if (!Number.isFinite(slot) || slot < 1 || slot > 4) {
    return NextResponse.json({ error: "slot(1~4)이 필요해요." }, { status: 400 });
  }
  if (!title) return NextResponse.json({ error: "title이 필요해요." }, { status: 400 });
  if (!imageUrl) return NextResponse.json({ error: "image_url이 필요해요." }, { status: 400 });

  // 링크는 선택, 빈 문자열이면 null 처리
  const normalizedLink = linkUrl && linkUrl.length ? linkUrl : null;

  const { error } = await supabaseAdmin
    .from("home_event_tiles")
    .upsert(
      {
        slot,
        title,
        image_url: imageUrl,
        link_url: normalizedLink,
        is_active: isActive,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "slot" }
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
