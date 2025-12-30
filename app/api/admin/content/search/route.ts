// app/api/admin/content/search/route.ts
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

type AdminRoleRow = {
  role: "gold" | "silver" | "bronze";
  noticeboard_id: number | null;
  noticeboard_ids: number[] | null;
};

async function serverSupabase() {
  const cookieStore = await cookies(); // ✅ Next 최신 타입 대응 (Promise)
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // ignore
          }
        },
      },
    }
  );
}

function normalizeAllowedBoardIds(admin: AdminRoleRow): number[] {
  const raw = admin.noticeboard_ids;
  const ids =
    Array.isArray(raw) && raw.length > 0
      ? raw.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : admin.noticeboard_id != null
      ? [Number(admin.noticeboard_id)].filter((n) => Number.isFinite(n) && n > 0)
      : [];

  return Array.from(new Set(ids));
}

function snippetOf(content: string, maxLen = 140) {
  const s = String(content ?? "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  return s.length > maxLen ? s.slice(0, maxLen) + "…" : s;
}

function uniqNums(arr: any[]): number[] {
  return Array.from(new Set(arr.map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0)));
}

export async function GET(req: Request) {
  try {
    const sb = await serverSupabase();
    const { data: authData } = await sb.auth.getUser();
    if (!authData?.user) {
      return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });
    }

    const { data: adminRow, error: arErr } = await supabaseAdmin
      .from("admin_roles")
      .select("role, noticeboard_id, noticeboard_ids")
      .eq("user_id", authData.user.id)
      .maybeSingle<AdminRoleRow>();

    if (arErr || !adminRow) {
      return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });
    }

    const url = new URL(req.url);
    const kind = (url.searchParams.get("kind") ?? "all") as
      | "all"
      | "post"
      | "comment"
      | "report";
    const q = String(url.searchParams.get("q") ?? "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
    const pageSize = Math.min(50, Math.max(1, Number(url.searchParams.get("pageSize") ?? "20")));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const allowedBoardIds = adminRow.role === "bronze" ? normalizeAllowedBoardIds(adminRow) : [];

    if (adminRow.role === "bronze" && allowedBoardIds.length === 0) {
      return NextResponse.json(
        { error: "브론즈인데 noticeboard_ids/noticeboard_id가 비어 있어요. admin_roles 설정 확인 필요해요." },
        { status: 403 }
      );
    }

    // ---------------------------
    // posts
    // ---------------------------
    const fetchPosts = async () => {
      let qp = supabaseAdmin
        .from("posts")
        .select("id,created_at,author_id,noticeboard_id,title,content,is_removed_by_admin,is_hidden_by_reports", {
          count: "exact",
        })
        .order("created_at", { ascending: false });

      if (adminRow.role === "bronze") qp = qp.in("noticeboard_id", allowedBoardIds);

      if (q) qp = qp.or(`title.ilike.%${q}%,content.ilike.%${q}%`);

      if (kind === "report") qp = qp.eq("is_hidden_by_reports", true);

      const { data, error } = await qp.range(from, to);
      if (error) throw new Error(error.message);

      return (data ?? []).map((r: any) => ({
        kind: "post" as const,
        id: r.id,
        created_at: r.created_at,
        author_id: r.author_id,
        noticeboard_id: r.noticeboard_id ?? null,
        title: r.title ?? null,
        post_id: null,
        parent_post_title: null,
        snippet: snippetOf(r.content ?? ""),
        is_removed_by_admin: Boolean(r.is_removed_by_admin),
        is_hidden_by_reports: Boolean(r.is_hidden_by_reports),
        report_count: 0, // ✅ 아래에서 집계해서 덮어씀
      }));
    };

    // ---------------------------
    // comments
    // ---------------------------
    const fetchComments = async () => {
      let qc = supabaseAdmin
        .from("post_comments")
        .select("id,created_at,author_id,post_id,content,is_removed_by_admin,is_hidden_by_reports", {
          count: "exact",
        })
        .order("created_at", { ascending: false });

      if (q) qc = qc.ilike("content", `%${q}%`);
      if (kind === "report") qc = qc.eq("is_hidden_by_reports", true);

      const { data, error } = await qc.range(from, to);
      if (error) throw new Error(error.message);

      // 댓글 -> posts로 역조인해서 noticeboard_id/title 채움
      const postIds = uniqNums((data ?? []).map((c: any) => c.post_id).filter(Boolean));
      const postBoardMap = new Map<number, number>();
      const postTitleMap = new Map<number, string>();

      if (postIds.length) {
        const { data: posts, error: pErr } = await supabaseAdmin
          .from("posts")
          .select("id,noticeboard_id,title")
          .in("id", postIds);

        if (pErr) throw new Error(pErr.message);

        for (const p of posts ?? []) {
          postBoardMap.set((p as any).id, Number((p as any).noticeboard_id));
          postTitleMap.set((p as any).id, (p as any).title ?? "");
        }
      }

      // 브론즈면 댓글도 보드 필터
      const filtered =
        adminRow.role === "bronze"
          ? (data ?? []).filter((c: any) =>
              allowedBoardIds.includes(postBoardMap.get(Number(c.post_id)) ?? -1)
            )
          : (data ?? []);

      return filtered.map((r: any) => {
        const pid = Number(r.post_id);
        const nbid = postBoardMap.get(pid) ?? null;
        return {
          kind: "comment" as const,
          id: r.id,
          created_at: r.created_at,
          author_id: r.author_id,
          noticeboard_id: nbid,
          title: null,
          post_id: pid,
          parent_post_title: postTitleMap.get(pid) ?? null,
          snippet: snippetOf(r.content ?? ""),
          is_removed_by_admin: Boolean(r.is_removed_by_admin),
          is_hidden_by_reports: Boolean(r.is_hidden_by_reports),
          report_count: 0, // ✅ 아래에서 집계해서 덮어씀
        };
      });
    };

    // ---------------------------
    // kind 분기
    // ---------------------------
    let merged: any[] = [];
    if (kind === "post") merged = await fetchPosts();
    else if (kind === "comment") merged = await fetchComments();
    else {
      const [ps, cs] = await Promise.all([fetchPosts(), fetchComments()]);
      merged = [...ps, ...cs].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    }

    // ---------------------------
    // ✅ report_count 집계: 현재 페이지에 보이는 id들만 content_reports에서 가져와서 카운트
    // ---------------------------
    const postIdsForCount = uniqNums(merged.filter((r) => r.kind === "post").map((r) => r.id));
    const commentIdsForCount = uniqNums(merged.filter((r) => r.kind === "comment").map((r) => r.id));

    const postReportCountMap = new Map<number, number>();
    const commentReportCountMap = new Map<number, number>();

    if (postIdsForCount.length || commentIdsForCount.length) {
      // PostgREST OR 필터용 문자열 구성
      const orParts: string[] = [];
      if (postIdsForCount.length) orParts.push(`post_id.in.(${postIdsForCount.join(",")})`);
      if (commentIdsForCount.length) orParts.push(`comment_id.in.(${commentIdsForCount.join(",")})`);

      const { data: reps, error: repErr } = await supabaseAdmin
        .from("content_reports")
        .select("post_id,comment_id")
        .or(orParts.join(","));

      if (repErr) throw new Error(repErr.message);

      for (const r of reps ?? []) {
        const pid = (r as any).post_id;
        const cid = (r as any).comment_id;

        if (pid != null) {
          const n = Number(pid);
          if (Number.isFinite(n) && n > 0) postReportCountMap.set(n, (postReportCountMap.get(n) ?? 0) + 1);
        }
        if (cid != null) {
          const n = Number(cid);
          if (Number.isFinite(n) && n > 0) commentReportCountMap.set(n, (commentReportCountMap.get(n) ?? 0) + 1);
        }
      }
    }

    merged = merged.map((r) => {
      if (r.kind === "post") {
        return { ...r, report_count: postReportCountMap.get(Number(r.id)) ?? 0 };
      }
      return { ...r, report_count: commentReportCountMap.get(Number(r.id)) ?? 0 };
    });

    // ---------------------------
    // noticeboard join (slug/name)
    // ✅ 테이블명: noticeboard (단수)
    // ---------------------------
    const boardIds = uniqNums(merged.map((r) => r.noticeboard_id).filter((v) => v != null));
    const boardMap = new Map<number, { slug: string; name: string }>();

    if (boardIds.length) {
      const { data: boards, error: bErr } = await supabaseAdmin
        .from("noticeboard")
        .select("id,slug,name")
        .in("id", boardIds);

      if (bErr) throw new Error(bErr.message);

      for (const b of boards ?? []) {
        boardMap.set((b as any).id, { slug: (b as any).slug, name: (b as any).name });
      }
    }

    // profiles join (author nickname_full)
    const authorIds = Array.from(new Set(merged.map((r) => r.author_id).filter(Boolean))) as string[];
    const authorMap = new Map<string, string>();

    if (authorIds.length) {
      const { data: profs, error: prErr } = await supabaseAdmin
        .from("profiles")
        .select("id,nickname_full")
        .in("id", authorIds);

      if (prErr) throw new Error(prErr.message);

      for (const p of profs ?? []) authorMap.set((p as any).id, (p as any).nickname_full ?? "-");
    }

    const rows = merged.map((r) => ({
      ...r,
      author_nickname_full: authorMap.get(r.author_id) ?? "-",
      board: r.noticeboard_id != null ? boardMap.get(r.noticeboard_id) ?? null : null,
    }));

    return NextResponse.json({ rows }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "오류" }, { status: 500 });
  }
}
