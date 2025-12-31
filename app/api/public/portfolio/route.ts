// app/api/public/portfolio/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const ADS_BUCKET = "ads";
const SIGN_EXPIRES_SEC = 60 * 30; // 30분

type Row = {
  id: number;
  kind: "banner" | "copy" | "youtube" | "event";
  title: string | null;
  body: string | null;
  image_url: string | null; // ✅ storage path
  video_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  placement_slug: string | null;
  placement_slot: number | null;
  created_at: string;
  updated_at: string;
};

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("site_ads")
      .select(
        "id,kind,title,body,image_url,video_url,link_url,is_active,sort_order,placement_slug,placement_slot,created_at,updated_at"
      )
      .eq("placement_slug", "portfolio")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("placement_slot", { ascending: true })
      .order("id", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const items = ((data ?? []) as Row[]).slice();

    // ✅ image_url(path) -> signed url 변환 맵
    const signedMap = new Map<string, string>();

    for (const it of items) {
      const raw = (it.image_url ?? "").trim();
      if (!raw) continue;

      // 혹시 과거 데이터가 URL이면 그대로 사용
      if (/^https?:\/\//i.test(raw)) {
        signedMap.set(raw, raw);
        continue;
      }

      if (signedMap.has(raw)) continue;

      const { data: s, error: se } = await supabaseAdmin.storage
        .from(ADS_BUCKET)
        .createSignedUrl(raw, SIGN_EXPIRES_SEC);

      if (!se && s?.signedUrl) signedMap.set(raw, s.signedUrl);
    }

    const out = items.map((it) => {
      const raw = (it.image_url ?? "").trim();
      const image_render_url = raw ? signedMap.get(raw) ?? null : null;
      return { ...it, image_render_url };
    });

    return NextResponse.json({ items: out }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
