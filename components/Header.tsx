// components/Header.tsx
"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Board = {
  id: number;
  slug: string;
  name: string;
};

type UserBadge = {
  nickname_full: string;
};

type UserPointsRow = {
  balance: number | null;
};

type NotiRow = {
  id: number;
  user_id: string;
  actor_id: string;
  type: "comment" | "reply" | "like" | "point_shop_approved" | "point_shop_rejected";
  board_slug: string;
  post_id: number | null;
  comment_id: number | null;
  is_read: boolean;
  created_at: string;
};

type ActorProfile = {
  id?: string | null;
  user_id?: string | null;
  nickname_full?: string | null;
  nickname?: string | null;
  nickname_tag?: string | null;
};

type AdminRole = {
  role: "gold" | "silver" | "bronze";
  noticeboard_id: number | null;
};

function formatActor(p: ActorProfile | null) {
  if (!p) return "누군가";
  if (p.nickname_full) return p.nickname_full;
  const nick = (p.nickname ?? "").trim();
  const tag = (p.nickname_tag ?? "").trim();
  if (nick && tag) return `${nick} ${tag}`;
  if (nick) return nick;
  if (tag) return tag;
  return "누군가";
}

function parsePointsSlug(boardSlug: string) {
  // 허용: "points", "points:+10", "points:-50"
  if (boardSlug === "points") return { isPoints: true, amount: null as number | null };

  if (boardSlug.startsWith("points:")) {
    const raw = boardSlug.slice("points:".length).trim();
    const n = Number(raw);
    if (Number.isFinite(n) && n !== 0) return { isPoints: true, amount: Math.trunc(n) };
    return { isPoints: true, amount: null as number | null };
  }

  return { isPoints: false, amount: null as number | null };
}

function notiText(n: NotiRow, actorName: string) {
  const p = parsePointsSlug(n.board_slug);

  // ✅ 포인트 알림
  if (p.isPoints) {
    if (p.amount == null) return `${actorName}님이 포인트를 조정했어요`;
    const sign = p.amount >= 0 ? "+" : "-";
    const amt = Math.abs(p.amount);
    const action = p.amount >= 0 ? "포인트를 지급했어요" : "포인트를 회수했어요";
    return `${actorName}님이 ${action} (${sign}${amt}P)`;
  }

  // ✅ 포인트 상점 신청 결과 알림
  if (n.type === "point_shop_approved") return `포인트 상점 신청이 승인되었어요 (처리자: ${actorName})`;
  if (n.type === "point_shop_rejected") return `포인트 상점 신청이 거절되었어요 (처리자: ${actorName})`;

  const boardName = n.board_slug === "jobs" ? "구인구직" : n.board_slug;
  const action =
    n.type === "like"
      ? "좋아요를 눌렀어요"
      : n.type === "reply"
      ? "답글을 달았어요"
      : "댓글을 달았어요";
  return `${boardName}에서 ${actorName}님이 ${action}`;
}

export default function Header() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(true);

  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [userBadge, setUserBadge] = useState<UserBadge | null>(null);

  // ✅ 포인트
  const [myPoints, setMyPoints] = useState(0);

  // ✅ 알림
  const [notiOpen, setNotiOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notis, setNotis] = useState<NotiRow[]>([]);
  const [actorMap, setActorMap] = useState<Map<string, ActorProfile>>(new Map());

  // ✅ 운영자 권한(왕관)
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);

  const dropdownRef = useRef<HTMLDivElement | null>(null);

  /* ------------------------------------------------------------------ */
  /* ✅ 포인트 로드 */
  const fetchPoints = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("user_points")
        .select("balance")
        .eq("user_id", userId)
        .maybeSingle<UserPointsRow>();

      if (error) {
        console.error("user_points fetch error:", error);
        setMyPoints(0);
        return;
      }

      const bal = Number((data as any)?.balance ?? 0);
      setMyPoints(Number.isFinite(bal) ? bal : 0);
    } catch (e) {
      console.error("user_points fetch fatal:", e);
      setMyPoints(0);
    }
  };

  /* ------------------------------------------------------------------ */
  /* ✅ 운영자 권한 로드 (/api/admin/me) */
  const fetchAdminRole = async () => {
    try {
      const res = await fetch("/api/admin/me", { cache: "no-store" });
      if (!res.ok) {
        setAdminRole(null);
        return;
      }
      const json = (await res.json()) as { admin: AdminRole | null };
      setAdminRole(json.admin ?? null);
    } catch (e) {
      console.error("admin role fetch error:", e);
      setAdminRole(null);
    }
  };

  /* ------------------------------------------------------------------ */
  /* ✅ 로그인 + 닉네임/포인트/왕관 초기화 */
  useEffect(() => {
    let mounted = true;

    const fetchBadge = async (userId: string) => {
      try {
        const { data: byId, error: errId } = await supabase
          .from("profiles")
          .select("nickname_full,nickname,nickname_tag")
          .eq("id", userId)
          .maybeSingle();

        if (!mounted) return;

        if (errId) console.error("profile badge fetch error (by id):", errId);

        if (byId) {
          const full = (byId as any)?.nickname_full;
          if (full) {
            setUserBadge({ nickname_full: full });
            return;
          }
          const nick = ((byId as any)?.nickname ?? "크리에이터").trim();
          const tag = ((byId as any)?.nickname_tag ?? "#(알수없음)").trim();
          setUserBadge({ nickname_full: `${nick} ${tag}` });
          return;
        }

        const { data: byUserId, error: errUserId } = await supabase
          .from("profiles")
          .select("nickname_full,nickname,nickname_tag")
          .eq("user_id", userId)
          .maybeSingle();

        if (!mounted) return;

        if (errUserId) console.warn("profile badge fetch warn (by user_id):", errUserId);

        if (byUserId) {
          const full = (byUserId as any)?.nickname_full;
          if (full) {
            setUserBadge({ nickname_full: full });
            return;
          }
          const nick = ((byUserId as any)?.nickname ?? "크리에이터").trim();
          const tag = ((byUserId as any)?.nickname_tag ?? "#(알수없음)").trim();
          setUserBadge({ nickname_full: `${nick} ${tag}` });
          return;
        }

        setUserBadge({ nickname_full: "크리에이터#(알수없음)" });
      } catch (e) {
        console.error("profile badge fetch fatal:", e);
        setUserBadge({ nickname_full: "크리에이터#(알수없음)" });
      }
    };

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;

      if (mounted) {
        setIsLoggedIn(!!session);
        setMyUserId(session?.user?.id ?? null);
        setUserBadge(null);
        setMyPoints(0);
        setAdminRole(null);
      }

      if (session?.user?.id) {
        await Promise.all([fetchBadge(session.user.id), fetchPoints(session.user.id)]);
        await fetchAdminRole();
      }

      const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session2) => {
        if (!mounted) return;

        setIsLoggedIn(!!session2);
        setMyUserId(session2?.user?.id ?? null);
        setUserBadge(null);
        setMyPoints(0);
        setAdminRole(null);

        if (session2?.user?.id) {
          await Promise.all([fetchBadge(session2.user.id), fetchPoints(session2.user.id)]);
          await fetchAdminRole();
        } else {
          setUnreadCount(0);
          setNotis([]);
          setActorMap(new Map());
          setNotiOpen(false);
        }
      });

      return () => sub.subscription.unsubscribe();
    };

    let cleanup: undefined | (() => void);
    init().then((fn) => (cleanup = fn));

    return () => {
      mounted = false;
      cleanup?.();
    };
  }, []);

  /* ------------------------------------------------------------------ */
  /* ✅ 게시판 목록 */
  useEffect(() => {
    const fetchBoards = async () => {
      setLoadingBoards(true);

      const { data, error } = await supabase
        .from("boards")
        .select("id, slug, name")
        .order("id", { ascending: true });

      if (error) {
        console.error("boards fetch error:", error);
        setBoards([]);
      } else {
        setBoards((data ?? []) as Board[]);
      }

      setLoadingBoards(false);
    };

    fetchBoards();
  }, []);

  /* ------------------------------------------------------------------ */
  /* ✅ 알림 로드 */
  const loadNotis = async (uid: string) => {
    const { count, error: countErr } = await supabase
      .from("notifications")
      .select("id", { count: "exact" })
      .eq("user_id", uid)
      .eq("is_read", false);

    if (countErr) console.error("notifications unread fetch error:", countErr);
    setUnreadCount(count ?? 0);

    const { data, error: listErr } = await supabase
      .from("notifications")
      .select("id,user_id,actor_id,type,board_slug,post_id,comment_id,is_read,created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(20);

    if (listErr) console.error("notifications list fetch error:", listErr);

    const rows = (data ?? []) as NotiRow[];
    setNotis(rows);

    const actorIds = Array.from(new Set(rows.map((r) => r.actor_id))).filter(Boolean);

    if (!actorIds.length) {
      setActorMap(new Map());
      return;
    }

    const m = new Map<string, ActorProfile>();

    const { data: profById, error: profIdErr } = await supabase
      .from("profiles")
      .select("id,nickname_full,nickname,nickname_tag")
      .in("id", actorIds);

    if (profIdErr) console.error("actor profiles fetch error (by id):", profIdErr);

    (profById as any[] | null)?.forEach((p) => {
      if (p?.id) m.set(p.id, p);
    });

    try {
      const { data: profByUserId, error: profUserErr } = await supabase
        .from("profiles")
        .select("user_id,nickname_full,nickname,nickname_tag")
        .in("user_id", actorIds as any);

      if (profUserErr) console.warn("actor profiles fetch warn (by user_id):", profUserErr);

      (profByUserId as any[] | null)?.forEach((p) => {
        if (p?.user_id) m.set(p.user_id, p);
      });
    } catch {
      // ignore
    }

    setActorMap(m);
  };

  /* ------------------------------------------------------------------ */
  /* ✅ 폴링 + realtime (알림/포인트 갱신) */
  useEffect(() => {
    if (!myUserId) return;

    let mounted = true;

    const tick = async () => {
      if (!mounted || !myUserId) return;
      await loadNotis(myUserId);
      await fetchPoints(myUserId);
    };

    tick();
    const timer = setInterval(tick, 15000);

    const ch = supabase
      .channel(`noti-${myUserId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${myUserId}` },
        () => tick()
      )
      .subscribe();

    return () => {
      mounted = false;
      clearInterval(timer);
      supabase.removeChannel(ch);
    };
  }, [myUserId]);

  /* ------------------------------------------------------------------ */
  /* ✅ 알림 열면: 최신 로드 → 읽음 처리 */
  const openNoti = async () => {
    if (!myUserId) return;

    const next = !notiOpen;
    setNotiOpen(next);

    if (!next) return;

    await loadNotis(myUserId);

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", myUserId)
      .eq("is_read", false);

    if (error) console.error("notifications mark read error:", error);

    setUnreadCount(0);
    setNotis((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  /* ------------------------------------------------------------------ */
  /* ✅ 드롭다운 밖 클릭 닫기 */
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!notiOpen) return;
      const el = dropdownRef.current;
      if (el && !el.contains(e.target as Node)) setNotiOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [notiOpen]);

  const notiItems = useMemo(() => {
    return notis.map((n) => {
      const actor = actorMap.get(n.actor_id) ?? null;
      const text = notiText(n, formatActor(actor));

      // ✅ 포인트 알림은 /points로 이동
      const p = parsePointsSlug(n.board_slug);

      // ✅ 포인트상점 승인/거절 알림은 내 신청내역으로 이동
      const isPointShopResult = n.type === "point_shop_approved" || n.type === "point_shop_rejected";

      const href = isPointShopResult
        ? "/points/shop/my"
        : p.isPoints
        ? "/points"
        : n.post_id == null
        ? "/"
        : `/boards/${n.board_slug}/${n.post_id}`;

      return { ...n, text, href };
    });
  }, [notis, actorMap]);

  const crownBtnClass =
    adminRole?.role === "gold"
      ? "bg-yellow-100 border-yellow-400 text-yellow-800"
      : adminRole?.role === "silver"
      ? "bg-neutral-100 border-neutral-400 text-neutral-700"
      : "bg-amber-100 border-amber-400 text-amber-800";

  const crownTitle =
    adminRole?.role === "gold"
      ? "총괄 관리자"
      : adminRole?.role === "silver"
      ? "보조 관리자"
      : "게시판 관리자";

  return (
    // ✅ sticky 헤더: 스크롤 내려도 상단에 고정
    <header className="sticky top-0 z-50 w-full border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-semibold tracking-tight" style={{ fontFamily: "var(--font-brand)" }}>
            playground
          </span>
        </Link>

        <div className="flex items-center gap-2">
          {isLoggedIn && (
            <>
              {adminRole && (
                <Link
                  href="/admin"
                  className={`flex items-center justify-center rounded-md border px-2 py-2 text-sm shadow-sm hover:brightness-95 ${crownBtnClass}`}
                  aria-label="admin"
                  title={crownTitle}
                >
                  👑
                </Link>
              )}

              <div className="flex items-center justify-center gap-2 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-800 shadow-sm">
                <div className="font-medium text-neutral-800">{userBadge?.nickname_full ?? "불러오는 중…"}</div>
                <div className="h-4 w-px bg-neutral-200" />

                <Link
                  href="/points"
                  className="rounded-md px-2 py-1 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900"
                  aria-label="points"
                  title="포인트 내역 보기"
                >
                  보유 포인트 <span className="font-semibold text-neutral-900">{myPoints}P</span>
                </Link>
              </div>
            </>
          )}

          {isLoggedIn ? (
            <>
              <Link href="/mypage" className="rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100">
                마이페이지
              </Link>

              <div className="relative z-[9999]" ref={dropdownRef}>
                {notiOpen && (
                  <button
                    aria-label="close overlay"
                    onClick={() => setNotiOpen(false)}
                    className="fixed inset-0 z-[9998] cursor-default"
                  />
                )}

                <button
                  onClick={openNoti}
                  className="relative rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100 z-[9999]"
                  aria-label="notifications"
                >
                  🔔
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold text-white">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>

                {notiOpen && (
                  <div className="absolute right-0 mt-2 w-[340px] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-lg z-[10000]">
                    <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
                      <div className="text-sm font-semibold">알림</div>
                      <button
                        onClick={() => setNotiOpen(false)}
                        className="rounded-md px-2 py-1 text-xs text-neutral-600 hover:bg-neutral-50"
                      >
                        닫기
                      </button>
                    </div>

                    {notiItems.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-neutral-500">알림이 없어요.</div>
                    ) : (
                      <div className="max-h-[360px] overflow-auto">
                        {notiItems.map((n) => (
                          <Link
                            key={n.id}
                            href={n.href}
                            onClick={() => setNotiOpen(false)}
                            className="block px-4 py-3 hover:bg-neutral-50"
                          >
                            <div className="text-sm text-neutral-800">{n.text}</div>
                            <div className="mt-1 text-xs text-neutral-500">
                              {new Date(n.created_at).toLocaleString("ko-KR")}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link href="/login" className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800">
              로그인
            </Link>
          )}
        </div>
      </div>

      <nav className="w-full bg-black">
        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2 overflow-x-auto px-4 py-2">
          {loadingBoards ? (
            <span className="text-sm text-white/70">게시판 불러오는 중…</span>
          ) : boards.length === 0 ? (
            <span className="text-sm text-white/70">게시판이 없습니다</span>
          ) : (
            boards.map((b) => (
              <Link
                key={b.id}
                href={
                  b.slug === "main"
                    ? "/"
                    : b.slug === "community"
                    ? "/community"
                    : b.slug === "event"
                    ? "/events"
                    : b.slug === "inquiry"
                    ? "/inquiries"
                    : b.slug === "noti"
                    ? "/notices"
                    : `/boards/${b.slug}`
                }
                className="shrink-0 rounded-md px-3 py-2 text-sm text-white transition-colors hover:bg-white hover:text-black"
              >
                {b.name}
              </Link>
            ))
          )}
        </div>
      </nav>
    </header>
  );
}
