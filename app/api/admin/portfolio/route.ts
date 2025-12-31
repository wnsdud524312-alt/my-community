// app/api/portfolio/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type Row = {
  id: number;
  kind: string;
  image_url: string | null;
  video_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  placement_slug: string | null;
  placement_slot: number | null;
};

const PLACEMENT_SLUG = "portfolio";

function toWatchUrl(url: string) {
  // oEmbed는 watch URL이 제일 안정적이라 통일
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace("/", "");
      return `https://www.youtube.com/watch?v=${id}`;
    }
    if (u.searchParams.get("v")) {
      return `https://www.youtube.com/watch?v=${u.searchParams.get("v")}`;
    }
  } catch {}
  return url;
}

async function fetchOEmbed(url: string) {
  try {
    const watchUrl = toWatchUrl(url);
    const o = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`;
    const res = await fetch(o, { cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return json;
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("site_ads")
      .select("id,kind,image_url,video_url,link_url,is_active,sort_order,placement_slug,placement_slot")
      .eq("placement_slug", PLACEMENT_SLUG)
      .eq("is_active", true)
      .order("placement_slot", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const rows: Row[] = (data as any) ?? [];

    const top = rows.find((r) => r.kind === "banner" && r.placement_slot === 0)?.image_url ?? null;
    const bottom = rows.find((r) => r.kind === "banner" && r.placement_slot === 7)?.image_url ?? null;

    const videos = rows
      .filter((r) => r.kind === "youtube" && r.placement_slot != null && r.placement_slot >= 1 && r.placement_slot <= 6)
      .sort((a, b) => (a.placement_slot ?? 0) - (b.placement_slot ?? 0));

    const videosWithMeta = await Promise.all(
      videos.map(async (v) => {
        const meta = v.video_url ? await fetchOEmbed(v.video_url) : null;
        return {
          slot: v.placement_slot,
          video_url: v.video_url,
          link_url: v.link_url,
          title: meta?.title ?? null,
          thumbnail_url: meta?.thumbnail_url ?? null,
        };
      })
    );

    return NextResponse.json(
      {
        top_image_url: top,
        bottom_image_url: bottom,
        videos: videosWithMeta,
      },
      { status: 200 }
    );
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "포트폴리오 로드 실패" }, { status: 500 });
  }
}
