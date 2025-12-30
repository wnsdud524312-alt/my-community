// app/api/admin/analytics/route.ts
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireAdminRole } from "@/lib/adminGuard";

function parseDateOnly(v: string | null) {
  if (!v) return null;
  const d = new Date(v);
  if (!Number.isFinite(d.getTime())) return null;
  // date input(YYYY-MM-DD)은 로컬 타임으로 잡힐 수 있어요.
  // 여기서는 "그 날짜 전체" 범위를 만들기 위해 UTC 기준으로 안전하게 처리해요.
  const [yyyy, mm, dd] = v.split("-").map((x) => Number(x));
  if (!yyyy || !mm || !dd) return null;
  const start = new Date(Date.UTC(yyyy, mm - 1, dd, 0, 0, 0, 0));
  const end = new Date(Date.UTC(yyyy, mm - 1, dd, 23, 59, 59, 999));
  return { start, end };
}

type PostRow = {
  id: number;
  noticeboard_id: number;
  title: string;
  created_at: string;
  is_removed_by_admin: boolean;
  is_hidden_by_reports: boolean;
};

type LikeRow = { id: number; post_id: number; created_at: string };
type CommentRow = { id: number; post_id: number; created_at: string };
type ReportRow = {
  id: number;
  target_type: "post" | "comment";
  post_id: number | null;
  comment_id: number | null;
  created_at: string;
  status: string;
};

type BoardRow = { id: number; slug: string; name: string };

type SiteAdRow = {
  id: number;
  kind: string;
  title: string;
  image_url: string | null;
  link_url: string | null;
  is_active: boolean;
  created_at: string;
};

export async function GET(req: Request) {
  try {
    const { admin } = await requireAdminRole();

    if (!admin || admin.role !== "gold") {
      return NextResponse.json({ error: "권한 없음" }, { status: 403 });
    }

    const url = new URL(req.url);
    const fromStr = (url.searchParams.get("from") ?? "").trim();
    const toStr = (url.searchParams.get("to") ?? "").trim();

    const fromParsed = parseDateOnly(fromStr) ?? parseDateOnly(toStr);
    const toParsed = parseDateOnly(toStr) ?? parseDateOnly(fromStr);

    if (!fromParsed || !toParsed) {
      return NextResponse.json({ error: "from/to 날짜가 필요해요. (YYYY-MM-DD)" }, { status: 400 });
    }

    const from = fromParsed.start.toISOString();
    const to = toParsed.end.toISOString();

    // 게시판 목록
    const { data: boards, error: bErr } = await supabaseAdmin
      .from("noticeboard")
      .select("id, slug, name")
      .eq("is_active", true);

    if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });

    const boardMap = new Map<number, BoardRow>();
    (boards ?? []).forEach((b: any) => boardMap.set(b.id, b));

    // 기간 내 게시글
    const { data: posts, error: pErr } = await supabaseAdmin
      .from("posts")
      .select("id, noticeboard_id, title, created_at, is_removed_by_admin, is_hidden_by_reports")
      .gte("created_at", from)
      .lte("created_at", to);

    if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

    const postRows = (posts ?? []) as PostRow[];

    // 기간 내 좋아요 / 댓글 / 신고
    const { data: likes, error: lErr } = await supabaseAdmin
      .from("post_likes")
      .select("id, post_id, created_at")
      .gte("created_at", from)
      .lte("created_at", to);

    if (lErr) return NextResponse.json({ error: lErr.message }, { status: 500 });

    const { data: comments, error: cErr } = await supabaseAdmin
      .from("post_comments")
      .select("id, post_id, created_at")
      .gte("created_at", from)
      .lte("created_at", to);

    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

    const { data: reports, error: rErr } = await supabaseAdmin
      .from("content_reports")
      .select("id, target_type, post_id, comment_id, created_at, status")
      .gte("created_at", from)
      .lte("created_at", to);

    if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

    const likeRows = (likes ?? []) as LikeRow[];
    const commentRows = (comments ?? []) as CommentRow[];
    const reportRows = (reports ?? []) as ReportRow[];

    // 가입 수 (profiles)
    // 덤프에 profiles RLS/policy가 존재하고, 공개 select도 존재해요:contentReference[oaicite:7]{index=7}
    // 여기서는 supabaseAdmin이므로 count만 안전하게 가져와요.
    const { count: signupCount, error: sErr } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gte("created_at", from)
      .lte("created_at", to);

    if (sErr) {
      return NextResponse.json({ error: sErr.message }, { status: 500 });
    }

    // 광고(배너) 기간 내 생성된 것 (클릭수 집계는 덤프에 없음)
    const { data: ads, error: aErr } = await supabaseAdmin
      .from("site_ads")
      .select("id, kind, title, image_url, link_url, is_active, created_at")
      .gte("created_at", from)
      .lte("created_at", to)
      .order("created_at", { ascending: false });

    if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500 });

    const adRows = (ads ?? []) as SiteAdRow[];

    // ---------- 집계 ----------
    const likesByPost = new Map<number, number>();
    for (const l of likeRows) likesByPost.set(l.post_id, (likesByPost.get(l.post_id) ?? 0) + 1);

    const commentsByPost = new Map<number, number>();
    for (const c of commentRows) commentsByPost.set(c.post_id, (commentsByPost.get(c.post_id) ?? 0) + 1);

    const reportsByPost = new Map<number, number>();
    for (const r of reportRows) {
      if (r.target_type === "post" && r.post_id) {
        reportsByPost.set(r.post_id, (reportsByPost.get(r.post_id) ?? 0) + 1);
      }
      // comment 신고는 post_id가 없을 수 있어서(덤프 코드상 comment_id 기반):contentReference[oaicite:8]{index=8}
      // 여기서는 “댓글 신고 → 해당 댓글의 post_id” 역추적을 하지 않아요 (추가 쿼리 필요).
    }

    const visiblePosts = postRows.filter((p) => !p.is_removed_by_admin);

    const popularPosts = visiblePosts
      .map((p) => {
        const b = boardMap.get(p.noticeboard_id);
        const likes = likesByPost.get(p.id) ?? 0;
        const comments = commentsByPost.get(p.id) ?? 0;
        const reports = reportsByPost.get(p.id) ?? 0;
        const score = likes * 3 + comments * 2 + reports * 1;
        return {
          post_id: p.id,
          title: p.title,
          board_id: p.noticeboard_id,
          board_name: b?.name ?? `board#${p.noticeboard_id}`,
          board_slug: b?.slug ?? "community",
          created_at: p.created_at,
          likes,
          comments,
          reports,
          score,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);

    // 게시판별 집계
    const boardAgg = new Map<number, { posts: number; likes: number; comments: number; reports: number }>();
    for (const p of visiblePosts) {
      const cur = boardAgg.get(p.noticeboard_id) ?? { posts: 0, likes: 0, comments: 0, reports: 0 };
      cur.posts += 1;
      cur.likes += likesByPost.get(p.id) ?? 0;
      cur.comments += commentsByPost.get(p.id) ?? 0;
      cur.reports += reportsByPost.get(p.id) ?? 0;
      boardAgg.set(p.noticeboard_id, cur);
    }

    const boardRanks = Array.from(boardAgg.entries())
      .map(([board_id, v]) => {
        const b = boardMap.get(board_id);
        const score = v.posts * 1 + v.likes * 3 + v.comments * 2 + v.reports * 1;
        return {
          board_id,
          board_name: b?.name ?? `board#${board_id}`,
          board_slug: b?.slug ?? "community",
          posts: v.posts,
          likes: v.likes,
          comments: v.comments,
          reports: v.reports,
          score,
        };
      })
      .sort((a, b) => b.score - a.score);

    const topReportedBoards = [...boardRanks].sort((a, b) => b.reports - a.reports).slice(0, 10);

    const notes: string[] = [];
    notes.push("조회수 기반 인기글은 현재 스키마에 조회수 컬럼이 없어 제외했어요.");
    notes.push("배너 링크 진입 수는 클릭 집계용 테이블/컬럼이 덤프에 없어 계산할 수 없어요.");
    notes.push("탈퇴 인원 수는 별도 기록 테이블/컬럼을 덤프에서 찾지 못해서 계산할 수 없어요.");

    return NextResponse.json(
      {
        summary: {
          range: { from: fromStr, to: toStr },
          signups: signupCount ?? 0,
          posts: visiblePosts.length,
          likes: likeRows.length,
          comments: commentRows.length,
          reports: reportRows.length,
        },
        popularPosts,
        boardRanks,
        topReportedBoards,
        adsInRange: adRows,
        notes,
      },
      { status: 200 }
    );
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "failed" }, { status: 500 });
  }
}
