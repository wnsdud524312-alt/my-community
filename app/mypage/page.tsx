"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type ProfileRow = {
  id: string;
  nickname: string | null;
  nickname_tag: string | null;
  nickname_full: string | null;
};

type PostRow = {
  id: number;
  noticeboard_id: number | null;
  title: string;
  created_at: string;
  author_id: string | null;
};

type CommentRow = {
  id: number;
  post_id: number;
  content: string;
  created_at: string;
  author_id: string | null;
};

type BoardBanner = {
  id: number;
  board_slug: string;
  slot: number;
  image_url: string | null;
  link_url: string | null;
  updated_at: string | null;
};

const POSTS_PAGE_SIZE = 20;
const COMMENTS_PAGE_SIZE = 20;

// ✅ noticeboard_id → 라우트 매핑 (필요한 만큼 추가)
const NOTICEBOARD_ROUTE: Record<number, string> = {
  1: "/boards/jobs",
};

// ✅ noticeboard_id → 게시판 표시명(=위치)
const NOTICEBOARD_LABEL: Record<number, string> = {
  1: "구인구직",
};

// ✅ 마이페이지 배너는 board_banners에서 mypage / slot 1 사용
const MYPAGE_BANNER_BOARD_SLUG = "mypage";
const MYPAGE_BANNER_SLOT = 1;

// ✅ Storage 버킷명 (AdminAdsPage에서 쓰는 것과 동일해야 함)
const ADS_BUCKET = "ads";

function postHref(noticeboardId: number | null, postId: number) {
  const base = noticeboardId ? NOTICEBOARD_ROUTE[noticeboardId] : null;
  if (base) return `${base}/${postId}`;
  return `/boards/jobs/${postId}`;
}

function truncateText(s: string, max = 60) {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return t.slice(0, max) + "…";
}

// ✅ Promise 타임아웃 유틸
function withTimeout<T>(p: Promise<T>, ms: number) {
  return Promise.race<T>([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("TIMEOUT")), ms)),
  ]);
}

// ✅ image_url이 public URL이든(storage path든) 안전하게 표시되도록 보정
function resolveBannerSrc(imageUrl: string | null | undefined) {
  const v = (imageUrl ?? "").trim();
  if (!v) return "";

  // 이미 http(s)면 그대로 사용
  if (v.startsWith("http://") || v.startsWith("https://")) return v;

  // storage path면 publicUrl로 변환
  const { data } = supabase.storage.from(ADS_BUCKET).getPublicUrl(v);
  return data?.publicUrl ?? "";
}

export default function MyPage() {
  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"info" | "posts" | "comments">("info");

  // 닉네임 수정
  const [editingNick, setEditingNick] = useState(false);
  const [newNickname, setNewNickname] = useState("");
  const [savingNick, setSavingNick] = useState(false);
  const [nickMsg, setNickMsg] = useState<string | null>(null);

  // 비밀번호 변경
  const [pwOpen, setPwOpen] = useState(false);
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwSaving, setPwSaving] = useState(false);

  // ✅ 비번 결과 메시지를 "페이지 상단"에 고정 표시
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwMsgType, setPwMsgType] = useState<"info" | "success" | "error">("info");

  // 내가 쓴 글
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const [myPosts, setMyPosts] = useState<PostRow[]>([]);
  const [postsPage, setPostsPage] = useState(1);
  const [postsTotal, setPostsTotal] = useState(0);

  // 내가 쓴 댓글
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [myComments, setMyComments] = useState<CommentRow[]>([]);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsTotal, setCommentsTotal] = useState(0);

  // 댓글의 post 정보 보강 (제목/게시판)
  const [postMetaMap, setPostMetaMap] = useState<Record<number, { title: string; noticeboard_id: number | null }>>(
    {}
  );

  // ✅ 마이페이지 배너(1개)
  const [banners, setBanners] = useState<BoardBanner[]>([]);
  const banner1 = useMemo(() => banners.find((b) => Number(b.slot) === MYPAGE_BANNER_SLOT) ?? null, [banners]);
  const bannerSrc = useMemo(() => resolveBannerSrc(banner1?.image_url), [banner1?.image_url]);

  // =========================
  // ✅ 탈퇴(오버레이) 상태
  // =========================
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);

  const [withdrawSummaryLoading, setWithdrawSummaryLoading] = useState(false);
  const [withdrawPostsCount, setWithdrawPostsCount] = useState<number>(0);
  const [withdrawCommentsCount, setWithdrawCommentsCount] = useState<number>(0);
  const [withdrawPoints, setWithdrawPoints] = useState<number>(0);

  const loadWithdrawSummary = async () => {
    if (!userId) return;
    setWithdrawSummaryLoading(true);

    try {
      // ✅ posts(author_id 기준) / post_comments(author_id 기준) / user_points(balance)
      const postsP = supabase
        .from("posts")
        .select("id", { count: "exact", head: true })
        .eq("author_id", userId);

      const commentsP = supabase
        .from("post_comments")
        .select("id", { count: "exact", head: true })
        .eq("author_id", userId);

      const pointsP = supabase.from("user_points").select("balance").eq("user_id", userId).maybeSingle();

      const [postsRes, commentsRes, pointsRes] = await Promise.all([postsP, commentsP, pointsP]);

      setWithdrawPostsCount(postsRes.count ?? 0);
      setWithdrawCommentsCount(commentsRes.count ?? 0);

      const bal = (pointsRes.data as any)?.balance;
      setWithdrawPoints(typeof bal === "number" ? bal : 0);
    } catch {
      // 실패 시 0으로만 표시
      setWithdrawPostsCount(0);
      setWithdrawCommentsCount(0);
      setWithdrawPoints(0);
    } finally {
      setWithdrawSummaryLoading(false);
    }
  };

  const openWithdraw = async () => {
    setWithdrawMsg(null);
    setWithdrawOpen(true);
    await loadWithdrawSummary();
  };

  const closeWithdraw = () => {
    setWithdrawOpen(false);
    setWithdrawMsg(null);
  };

  const doWithdraw = async () => {
    setWithdrawMsg(null);
    setWithdrawLoading(true);

    try {
      const res = await fetch("/api/auth/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ confirm: true }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWithdrawMsg(json?.error ?? "탈퇴 처리에 실패했어요.");
        setWithdrawLoading(false);
        return;
      }

      // ✅ 세션 정리 후 로그인으로
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    } catch (e: any) {
      setWithdrawMsg(e?.message ?? "탈퇴 처리 중 오류가 발생했어요.");
      setWithdrawLoading(false);
      return;
    } finally {
      setWithdrawLoading(false);
    }
  };

  // ✅ 로그인 체크 + 세션 변경 감지
  // ✅ SIGNED_OUT이 아닐 때 session이 null로 와도 userId/email을 지우지 않음 (깜빡임/초기화 방지)
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      const session = data.session;
      setIsLoggedIn(!!session);
      setCheckingAuth(false);

      if (session?.user?.id) {
        setUserId(session.user.id);
        setUserEmail(session.user.email ?? "");
      } else {
        setUserId(null);
        setUserEmail("");
      }

      const { data: sub } = supabase.auth.onAuthStateChange((event, session2) => {
        if (!mounted) return;

        // ✅ SIGNED_OUT일 때만 초기화
        if (event === "SIGNED_OUT") {
          setIsLoggedIn(false);
          setUserId(null);
          setUserEmail("");
          setCheckingAuth(false);
          return;
        }

        // ✅ 나머지 이벤트에서는 session이 잠깐 null로 와도 기존 값 유지
        if (session2?.user?.id) {
          setIsLoggedIn(true);
          setUserId(session2.user.id);
          setUserEmail(session2.user.email ?? "");
          setCheckingAuth(false);
          return;
        }

        // session2가 없으면 아무 것도 안 함 (기존 상태 유지)
        setCheckingAuth(false);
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

  // ✅ 프로필 로드
  useEffect(() => {
    if (!userId) {
      setProfile(null);
      return;
    }

    let mounted = true;

    (async () => {
      setLoadingProfile(true);
      setProfileError(null);

      const { data, error } = await supabase
        .from("profiles")
        .select("id, nickname, nickname_tag, nickname_full")
        .eq("id", userId)
        .maybeSingle();

      if (!mounted) return;

      if (error) {
        console.error("profiles fetch error:", error);
        setProfile(null);
        setProfileError("내 정보를 불러오지 못했어요.");
        setLoadingProfile(false);
        return;
      }

      const row = (data ?? null) as ProfileRow | null;
      setProfile(row);
      setNewNickname(row?.nickname ?? "");
      setLoadingProfile(false);
    })();

    return () => {
      mounted = false;
    };
  }, [userId]);

  // ✅ 마이페이지 배너 로드 (mypage / slot 1)
  useEffect(() => {
    let mounted = true;

    (async () => {
      const { data, error } = await supabase
        .from("board_banners")
        .select("id, board_slug, slot, image_url, link_url, updated_at")
        .eq("board_slug", MYPAGE_BANNER_BOARD_SLUG)
        .eq("slot", MYPAGE_BANNER_SLOT)
        .maybeSingle();

      if (!mounted) return;

      if (error) {
        console.error("mypage banner fetch error:", error);
        setBanners([]);
        return;
      }

      setBanners(data ? ([data] as BoardBanner[]) : []);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // 탭 바뀌면 페이지 초기화
  useEffect(() => {
    if (activeTab === "posts") setPostsPage(1);
    if (activeTab === "comments") setCommentsPage(1);
  }, [activeTab]);

  // ✅ 내가 쓴 글 로드
  useEffect(() => {
    if (!userId) return;
    if (activeTab !== "posts") return;

    let mounted = true;

    (async () => {
      setPostsLoading(true);
      setPostsError(null);

      try {
        const from = (postsPage - 1) * POSTS_PAGE_SIZE;
        const to = from + POSTS_PAGE_SIZE - 1;

        const { data, error, count } = await supabase
          .from("posts")
          .select("id, noticeboard_id, title, created_at, author_id", { count: "exact" })
          .eq("author_id", userId)
          .order("id", { ascending: false })
          .range(from, to);

        if (!mounted) return;

        if (error) {
          console.error("my posts fetch error:", error);
          setMyPosts([]);
          setPostsTotal(0);
          setPostsError("내 게시글을 불러오지 못했어요.");
          setPostsLoading(false);
          return;
        }

        setMyPosts((data ?? []) as PostRow[]);
        setPostsTotal(count ?? 0);
        setPostsLoading(false);
      } catch (e) {
        if (!mounted) return;
        console.error(e);
        setMyPosts([]);
        setPostsTotal(0);
        setPostsError("내 게시글을 불러오지 못했어요.");
        setPostsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [userId, activeTab, postsPage]);

  // ✅ 내가 쓴 댓글 로드 (+ 댓글의 post_id로 posts 메타 가져오기)
  useEffect(() => {
    if (!userId) return;
    if (activeTab !== "comments") return;

    let mounted = true;

    (async () => {
      setCommentsLoading(true);
      setCommentsError(null);

      try {
        const from = (commentsPage - 1) * COMMENTS_PAGE_SIZE;
        const to = from + COMMENTS_PAGE_SIZE - 1;

        const { data, error, count } = await supabase
          .from("post_comments")
          .select("id, post_id, content, created_at, author_id", { count: "exact" })
          .eq("author_id", userId)
          .order("id", { ascending: false })
          .range(from, to);

        if (!mounted) return;

        if (error) {
          console.error("my comments fetch error:", error);
          setMyComments([]);
          setCommentsTotal(0);
          setCommentsError("내 댓글을 불러오지 못했어요.");
          setCommentsLoading(false);
          return;
        }

        const list = (data ?? []) as CommentRow[];
        setMyComments(list);
        setCommentsTotal(count ?? 0);

        const postIds = Array.from(new Set(list.map((c) => c.post_id))).filter(Boolean);
        if (postIds.length > 0) {
          const { data: posts2, error: postsErr2 } = await supabase
            .from("posts")
            .select("id, title, noticeboard_id")
            .in("id", postIds);

          if (!mounted) return;

          if (!postsErr2 && posts2) {
            const m: Record<number, { title: string; noticeboard_id: number | null }> = {};
            (posts2 as any[]).forEach((p) => {
              m[Number(p.id)] = { title: p.title ?? "(제목 없음)", noticeboard_id: p.noticeboard_id ?? null };
            });
            setPostMetaMap(m);
          }
        }

        setCommentsLoading(false);
      } catch (e) {
        if (!mounted) return;
        console.error(e);
        setMyComments([]);
        setCommentsTotal(0);
        setCommentsError("내 댓글을 불러오지 못했어요.");
        setCommentsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [userId, activeTab, commentsPage]);

  const postsTotalPages = useMemo(() => Math.max(1, Math.ceil(postsTotal / POSTS_PAGE_SIZE)), [postsTotal]);
  const commentsTotalPages = useMemo(
    () => Math.max(1, Math.ceil(commentsTotal / COMMENTS_PAGE_SIZE)),
    [commentsTotal]
  );

  // ✅ 닉네임 저장: nickname만 변경 (nickname_full은 DB 생성 컬럼/DEFAULT 제약 때문에 직접 업데이트 금지)
  const saveNickname = async () => {
    if (!userId) return;

    setNickMsg(null);

    const nick = newNickname.trim();
    if (!nick) {
      setNickMsg("닉네임을 입력해 주세요.");
      return;
    }
    if (nick.includes("#")) {
      setNickMsg("닉네임에는 #을 넣을 수 없어요. (코드는 자동으로 붙어요)");
      return;
    }
    if (nick.length > 9) {
      setNickMsg("닉네임은 9자 이내로 해주세요.");
      return;
    }

    const tag = profile?.nickname_tag ?? null;
    if (!tag) {
      setNickMsg("닉네임 코드를 찾지 못했어요. (nickname_tag 누락)");
      return;
    }

    const hasEmoji = /\p{Extended_Pictographic}/u.test(nick);
    if (hasEmoji) {
      setNickMsg("닉네임에는 이모티콘(emoji)을 사용할 수 없어요.");
      return;
    }

    // 한글/영문/숫자만 허용
    const ok = /^[0-9A-Za-z가-힣]+$/u.test(nick);
    if (!ok) {
      setNickMsg("닉네임은 한글/영문/숫자만 사용할 수 있어요. (특수문자/공백/이모지 불가)");
      return;
    }

    setSavingNick(true);

    try {
      const { error } = await supabase.from("profiles").update({ nickname: nick }).eq("id", userId);

      if (error) {
        console.error("nickname update error:", error);
        setNickMsg((error as any)?.message ?? "닉네임 변경에 실패했어요.");
        setSavingNick(false);
        return;
      }

      const { data: refreshed, error: refErr } = await supabase
        .from("profiles")
        .select("id, nickname, nickname_tag, nickname_full")
        .eq("id", userId)
        .maybeSingle();

      if (!refErr && refreshed) {
        setProfile(refreshed as any);
      } else {
        setProfile((prev) => (prev ? { ...prev, nickname: nick, nickname_full: `${nick}#${tag}` } : prev));
      }

      setEditingNick(false);
      setNickMsg("닉네임이 변경됐어요.");
      setSavingNick(false);

      router.refresh();
    } catch (e) {
      console.error(e);
      setNickMsg("닉네임 변경에 실패했어요.");
      setSavingNick(false);
    }
  };

  // ✅ 비밀번호 변경
  const changePassword = async () => {
    setPwMsgType("info");
    setPwMsg("비밀번호 변경 중이에요…");

    const a = pw1.trim();
    const b = pw2.trim();

    if (!a || !b) {
      setPwMsgType("error");
      setPwMsg("새 비밀번호를 입력해 주세요.");
      return;
    }
    if (a !== b) {
      setPwMsgType("error");
      setPwMsg("비밀번호 확인이 일치하지 않아요.");
      return;
    }
    if (a.length < 8) {
      setPwMsgType("error");
      setPwMsg("비밀번호는 8자 이상으로 해주세요.");
      return;
    }

    setPwSaving(true);

    try {
      // ✅ 4초 타임아웃
      const { data, error } = await withTimeout(supabase.auth.updateUser({ password: a }), 4000);

      console.log("updateUser result:", { error, user: (data as any)?.user });

      if (error) {
        const msg = error.message ?? "";

        if (msg.includes("different from the old password")) {
          setPwMsgType("error");
          setPwMsg("새 비밀번호는 기존 비밀번호와 달라야 해요.");
        } else if (msg.toLowerCase().includes("reauth") || msg.toLowerCase().includes("refresh")) {
          setPwMsgType("error");
          setPwMsg("보안을 위해 다시 로그인한 후 시도해 주세요.");
        } else {
          setPwMsgType("error");
          setPwMsg(msg || "비밀번호 변경에 실패했어요.");
        }

        return;
      }

      // ✅ 성공(응답이 왔을 때)
      setPwMsgType("success");
      setPwMsg("비밀번호가 변경됐어요.");

      // 창 닫기 + 입력 초기화
      setPw1("");
      setPw2("");
      setPwOpen(false);
    } catch (e: any) {
      // ✅ TIMEOUT
      if (e?.message === "TIMEOUT") {
        setPwMsgType("success");
        setPwMsg("정상 처리를 위해 새로고침 한번 부탁드립니다.");

        setPw1("");
        setPw2("");
        setPwOpen(false);
        return;
      }

      console.error("updateUser exception:", e);
      setPwMsgType("error");
      setPwMsg("비밀번호 변경 중 오류가 발생했어요.");
    } finally {
      setPwSaving(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  if (checkingAuth) {
    return <div className="text-sm text-neutral-600">불러오는 중…</div>;
  }

  if (!isLoggedIn) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="text-sm font-semibold">마이페이지</div>
        <div className="mt-2 text-sm text-neutral-600">로그인이 필요해요.</div>
        <Link
          href="/login"
          className="mt-4 inline-flex rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
        >
          로그인 하러가기
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
      <div className="md:col-span-8 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold">마이페이지</div>
            <div className="mt-1 text-sm text-neutral-600">내 정보와 활동 내역을 확인할 수 있어요</div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            로그아웃
          </button>
        </div>

        {/* ✅ 비번 변경 메시지: 페이지 상단 고정 */}
        {pwMsg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              pwMsgType === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : pwMsgType === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-neutral-200 bg-neutral-50 text-neutral-700"
            }`}
          >
            {pwMsg}
          </div>
        )}

        {/* 탭 */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-2 shadow-sm flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`flex-1 rounded-xl px-3 py-2 text-sm ${
              activeTab === "info" ? "bg-neutral-900 text-white" : "hover:bg-neutral-50"
            }`}
          >
            내 정보
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("posts")}
            className={`flex-1 rounded-xl px-3 py-2 text-sm ${
              activeTab === "posts" ? "bg-neutral-900 text-white" : "hover:bg-neutral-50"
            }`}
          >
            내가 쓴 글
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("comments")}
            className={`flex-1 rounded-xl px-3 py-2 text-sm ${
              activeTab === "comments" ? "bg-neutral-900 text-white" : "hover:bg-neutral-50"
            }`}
          >
            내가 쓴 댓글
          </button>
        </div>

        {/* 내 정보 */}
        {activeTab === "info" && (
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm space-y-5">
            <div>
              <div className="text-sm font-semibold">가입 정보</div>

              {loadingProfile ? (
                <div className="mt-2 text-sm text-neutral-600">내 정보를 불러오는 중…</div>
              ) : profileError ? (
                <div className="mt-2 text-sm text-red-600">{profileError}</div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-12 gap-2 text-sm">
                    <div className="col-span-3 text-neutral-500">이메일</div>
                    <div className="col-span-9 text-neutral-900">{userEmail || "-"}</div>
                  </div>

                  <div className="grid grid-cols-12 gap-2 text-sm items-start">
                    <div className="col-span-3 text-neutral-500">닉네임</div>
                    <div className="col-span-9">
                      {!editingNick ? (
                        <div className="flex items-center gap-2">
                          <div className="font-medium text-neutral-900">{profile?.nickname_full ?? "-"}</div>
                          <button
                            type="button"
                            onClick={() => {
                              setNickMsg(null);
                              setEditingNick(true);
                              setNewNickname(profile?.nickname ?? "");
                            }}
                            className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs hover:bg-neutral-50"
                          >
                            닉네임 수정
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              value={newNickname}
                              onChange={(e) => setNewNickname(e.target.value)}
                              placeholder="새 닉네임"
                              className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                            />
                            <button
                              type="button"
                              onClick={saveNickname}
                              disabled={savingNick}
                              className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-60"
                            >
                              저장
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNick(false);
                                setNickMsg(null);
                                setNewNickname(profile?.nickname ?? "");
                              }}
                              className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
                            >
                              취소
                            </button>
                          </div>

                          <div className="text-xs text-neutral-500">
                            코드는 유지되고, 닉네임만 바뀌어요:{" "}
                            <span className="font-medium">#{profile?.nickname_tag ?? "-"}</span>
                          </div>

                          {nickMsg && (
                            <div className={`text-xs ${nickMsg.includes("실패") ? "text-red-600" : "text-neutral-700"}`}>
                              {nickMsg}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 비밀번호 변경 */}
            <div className="border-t border-neutral-100 pt-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">비밀번호 변경</div>
                  <div className="mt-1 text-xs text-neutral-500">
                    이메일/비밀번호 로그인 계정에서 사용 가능해요. (소셜 로그인 계정은 제한될 수 있어요)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPwOpen((v) => !v)}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
                >
                  {pwOpen ? "닫기" : "비밀번호 변경"}
                </button>
              </div>

              {pwOpen && (
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="password"
                      value={pw1}
                      onChange={(e) => setPw1(e.target.value)}
                      placeholder="새 비밀번호 (8자 이상)"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="password"
                      value={pw2}
                      onChange={(e) => setPw2(e.target.value)}
                      placeholder="새 비밀번호 확인"
                      className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={changePassword}
                      disabled={pwSaving}
                      className="rounded-md bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800 disabled:opacity-60"
                    >
                      변경하기
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwOpen(false);
                        setPw1("");
                        setPw2("");
                      }}
                      className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
                    >
                      취소
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 내가 쓴 글 */}
        {activeTab === "posts" && (
          <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-4 py-3">
              <div className="text-sm font-semibold">내가 작성한 게시글</div>
              <div className="text-xs text-neutral-500">{postsLoading ? "불러오는 중…" : `${postsTotal}개`}</div>
            </div>

            <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 px-4 py-3 text-xs text-neutral-600">
              <div className="col-span-2">게시판</div>
              <div className="col-span-7">제목</div>
              <div className="col-span-3">등록일</div>
            </div>

            {postsLoading ? (
              <div className="p-5 text-sm text-neutral-600">게시글 불러오는 중…</div>
            ) : postsError ? (
              <div className="p-5 text-sm text-red-600">{postsError}</div>
            ) : myPosts.length === 0 ? (
              <div className="p-5 text-sm text-neutral-600">작성한 게시글이 없어요.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {myPosts.map((p) => (
                  <Link
                    key={p.id}
                    href={postHref(p.noticeboard_id, p.id)}
                    className="grid grid-cols-12 gap-2 px-4 py-3 text-sm hover:bg-neutral-50"
                  >
                    <div className="col-span-2 truncate text-xs text-neutral-700">
                      {p.noticeboard_id ? NOTICEBOARD_LABEL[p.noticeboard_id] ?? `#${p.noticeboard_id}` : "-"}
                    </div>
                    <div className="col-span-7 truncate font-medium text-neutral-900">{p.title}</div>
                    <div className="col-span-3 text-xs text-neutral-500">
                      {new Date(p.created_at).toLocaleDateString("ko-KR")}
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {postsTotalPages > 1 && (
              <div className="flex items-center justify-center gap-2 p-4">
                <button
                  type="button"
                  disabled={postsPage <= 1}
                  onClick={() => setPostsPage((v) => Math.max(1, v - 1))}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                >
                  이전
                </button>
                <div className="text-sm text-neutral-700">
                  {postsPage} / {postsTotalPages}
                </div>
                <button
                  type="button"
                  disabled={postsPage >= postsTotalPages}
                  onClick={() => setPostsPage((v) => Math.min(postsTotalPages, v + 1))}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                >
                  다음
                </button>
              </div>
            )}
          </div>
        )}

        {/* 내가 쓴 댓글 */}
        {activeTab === "comments" && (
          <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-4 py-3">
              <div className="text-sm font-semibold">내가 작성한 댓글</div>
              <div className="text-xs text-neutral-500">{commentsLoading ? "불러오는 중…" : `${commentsTotal}개`}</div>
            </div>

            <div className="grid grid-cols-12 gap-2 border-b border-neutral-100 px-4 py-3 text-xs text-neutral-600">
              <div className="col-span-7">댓글</div>
              <div className="col-span-3">게시글</div>
              <div className="col-span-2">등록일</div>
            </div>

            {commentsLoading ? (
              <div className="p-5 text-sm text-neutral-600">댓글 불러오는 중…</div>
            ) : commentsError ? (
              <div className="p-5 text-sm text-red-600">{commentsError}</div>
            ) : myComments.length === 0 ? (
              <div className="p-5 text-sm text-neutral-600">작성한 댓글이 없어요.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {myComments.map((c) => {
                  const meta = postMetaMap[c.post_id];
                  const href = meta ? postHref(meta.noticeboard_id, c.post_id) : `/boards/jobs/${c.post_id}`;

                  return (
                    <Link
                      key={c.id}
                      href={href}
                      className="grid grid-cols-12 gap-2 px-4 py-3 text-sm hover:bg-neutral-50"
                      title="클릭하면 게시글로 이동"
                    >
                      <div className="col-span-7 truncate text-neutral-900">{truncateText(c.content, 80)}</div>
                      <div className="col-span-3 truncate text-xs text-neutral-700">
                        {meta?.title ? truncateText(meta.title, 30) : `게시글 #${c.post_id}`}
                      </div>
                      <div className="col-span-2 text-xs text-neutral-500">
                        {new Date(c.created_at).toLocaleDateString("ko-KR")}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {commentsTotalPages > 1 && (
              <div className="flex items-center justify-center gap-2 p-4">
                <button
                  type="button"
                  disabled={commentsPage <= 1}
                  onClick={() => setCommentsPage((v) => Math.max(1, v - 1))}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                >
                  이전
                </button>
                <div className="text-sm text-neutral-700">
                  {commentsPage} / {commentsTotalPages}
                </div>
                <button
                  type="button"
                  disabled={commentsPage >= commentsTotalPages}
                  onClick={() => setCommentsPage((v) => Math.min(commentsTotalPages, v + 1))}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                >
                  다음
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="md:col-span-4">
        <div className="sticky top-6 space-y-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">안내</div>
            <div className="mt-2 text-sm text-neutral-600">
              닉네임은 중복 가능하고, <span className="font-medium">#코드</span>는 유지돼요.
            </div>
            <div className="mt-2 text-xs text-neutral-500">댓글/게시글 클릭 시 해당 게시글로 이동해요.</div>

            {/* ✅ 오른쪽 아래: 탈퇴하기 */}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={openWithdraw}
                className="text-xs text-red-600 underline underline-offset-4 hover:text-red-700"
              >
                탈퇴하기
              </button>
            </div>
          </div>

          {/* ✅ 배너 광고 (board_banners: mypage / slot 1) */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold">배너 광고</div>

            {bannerSrc ? (
              banner1?.link_url ? (
                <Link
                  href={banner1.link_url}
                  className="mt-3 block overflow-hidden rounded-xl border border-neutral-200 bg-white hover:opacity-95"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc} alt="mypage-banner" className="h-[220px] w-full object-cover" />
                </Link>
              ) : (
                <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bannerSrc} alt="mypage-banner" className="h-[220px] w-full object-cover" />
                </div>
              )
            ) : (
              <div className="mt-3 h-[220px] rounded-xl bg-neutral-100 flex items-center justify-center text-xs text-neutral-500">
                등록된 배너가 없어요. (mypage / slot 1)
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* =========================
          ✅ 탈퇴 오버레이(모달)
         ========================= */}
      {withdrawOpen && (
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center px-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-lg border border-neutral-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-neutral-900">정말 탈퇴하시겠어요?</div>
                <div className="mt-1 text-xs text-neutral-500">
                  탈퇴 시 계정 및 관련 데이터가 삭제될 수 있어요.
                </div>
              </div>
              <button
                type="button"
                onClick={closeWithdraw}
                className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs hover:bg-neutral-50"
                disabled={withdrawLoading}
              >
                닫기
              </button>
            </div>

            <div className="px-5 py-4 space-y-4">
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                탈퇴하면 작성한 게시글/댓글, 포인트 등 계정과 관련된 정보가 <span className="font-semibold">사라질 수 있어요</span>.
                <div className="mt-1 text-xs text-red-600">※ 삭제 후 복구는 어려워요.</div>
              </div>

              <div className="rounded-xl border border-neutral-200 bg-white p-4">
                <div className="text-sm font-semibold text-neutral-900">내 활동 요약</div>

                {withdrawSummaryLoading ? (
                  <div className="mt-2 text-sm text-neutral-600">불러오는 중…</div>
                ) : (
                  <div className="mt-3 grid grid-cols-12 gap-2 text-sm">
                    <div className="col-span-5 text-neutral-500">작성 게시글</div>
                    <div className="col-span-7 text-neutral-900 font-medium">{withdrawPostsCount}개</div>

                    <div className="col-span-5 text-neutral-500">작성 댓글</div>
                    <div className="col-span-7 text-neutral-900 font-medium">{withdrawCommentsCount}개</div>

                    <div className="col-span-5 text-neutral-500">보유 포인트</div>
                    <div className="col-span-7 text-neutral-900 font-medium">{withdrawPoints}P</div>
                  </div>
                )}
              </div>

              {withdrawMsg && (
                <div className="text-sm text-red-600">{withdrawMsg}</div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-neutral-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeWithdraw}
                className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
                disabled={withdrawLoading}
              >
                취소
              </button>
              <button
                type="button"
                onClick={doWithdraw}
                disabled={withdrawLoading}
                className="rounded-md bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-60"
              >
                {withdrawLoading ? "탈퇴 처리 중..." : "그럼에도 탈퇴하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
