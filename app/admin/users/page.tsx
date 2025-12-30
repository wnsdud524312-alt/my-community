// app/admin/users/page.tsx
"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Adminpager from "@/components/Adminpager";

type AdminMe =
  | { role: "gold" | "silver" | "bronze"; noticeboard_ids: number[] | null }
  | null;
type AdminRole = "gold" | "silver" | "bronze" | "none";

type Board = { id: number; slug: string; name: string };

type UserRow = {
  id: string;
  nickname_full: string | null;
  nickname?: string | null;
  nickname_tag?: string | null;
  title_prefix?: string | null;
  created_at?: string | null;

  points: number;

  admin?:
    | {
        role?: AdminRole;
        // ✅ 단일/복수 모두 수용 (서버가 둘 다 내려줄 수 있게)
        noticeboard_id?: number | null;
        noticeboard_ids?: number[] | null;
      }
    | null;

  block?:
    | {
        blocked_until?: string | null;
        reason?: string | null;
      }
    | null;
};

type TxRow = {
  id: number;
  user_id: string;
  amount: number;
  action: string;
  ref_post_id: number | null;
  ref_comment_id: number | null;
  ref_like_id: number | null;
  from_user_id: string | null;
  created_at: string;
};

function fmtDate(iso?: string | null) {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return String(iso);
  }
}

function addDaysIso(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function actionLabel(action: string) {
  switch (action) {
    case "post_create":
      return "글 작성";
    case "comment_create":
      return "댓글 작성";
    case "like_received":
      return "좋아요 받음";
    case "admin_grant":
      return "운영자 지급";
    case "admin_deduct":
      return "운영자 회수";
    case "point_shop_apply":
      return "포인트 상점 신청";
    case "shop_refund_reject":
      return "포인트 상점 거절 환불";
    case "shop_refund_cancel":
      return "포인트 상점 취소 환불";
    default:
      return action;
  }
}

export default function AdminUsersPage() {
  const [me, setMe] = useState<AdminMe>(null);
  const [loadingMe, setLoadingMe] = useState(true);

  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [openId, setOpenId] = useState<string | null>(null);

  const [boards, setBoards] = useState<Board[]>([]);
  const boardMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const b of boards) m.set(b.id, `${b.name} (${b.slug})`);
    return m;
  }, [boards]);

  const [titleDraft, setTitleDraft] = useState<Record<string, string>>({});
  const [savingTitle, setSavingTitle] = useState<Record<string, boolean>>({});
  const [savingRole, setSavingRole] = useState<Record<string, boolean>>({});
  const [savingBlock, setSavingBlock] = useState<Record<string, boolean>>({});

  // ✅ 포인트 관리
  const [ptAmount, setPtAmount] = useState<Record<string, string>>({});
  const [savingPoints, setSavingPoints] = useState<Record<string, boolean>>({});
  const [ptErr, setPtErr] = useState<Record<string, string | null>>({});
  const [txMap, setTxMap] = useState<Record<string, TxRow[]>>({});
  const [loadingTx, setLoadingTx] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const init = async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        setMe(json?.admin ?? null);
      } finally {
        setLoadingMe(false);
      }
    };
    init();
  }, []);

  useEffect(() => {
    const loadBoards = async () => {
      const res = await fetch("/api/admin/community/boards", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) setBoards(json?.items ?? []);
    };
    loadBoards();
  }, []);

  async function loadUsers(nextPage: number) {
    setLoading(true);
    setErr(null);

    try {
      const sp = new URLSearchParams();
      sp.set("page", String(nextPage));
      sp.set("pageSize", String(pageSize));
      if (q.trim()) sp.set("q", q.trim());

      const res = await fetch(`/api/admin/users?${sp.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "유저 조회 실패");

      const list = (json?.rows ?? json?.items ?? []) as UserRow[];
      setRows(list);
      setTotal(Number(json?.total ?? 0));
    } catch (e: any) {
      setErr(e?.message ?? "유저 조회 실패");
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!loadingMe) loadUsers(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingMe, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  if (loadingMe) return <div className="p-6 text-sm text-neutral-600">권한 확인 중…</div>;
  if (!me) return <div className="p-6 text-sm">권한이 없어요.</div>;
  if (me.role === "bronze") return <div className="p-6 text-sm">권한이 없어요.</div>;

  const canSetRole = me.role === "gold";
  const canSetTitle = me.role === "gold";

  async function saveTitlePrefix(target_user_id: string) {
    if (!canSetTitle) return;

    setSavingTitle((p) => ({ ...p, [target_user_id]: true }));
    try {
      const title_prefix = (titleDraft[target_user_id] ?? "").trim();

      const res = await fetch("/api/admin/users/title", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_user_id, title_prefix }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "칭호 변경 실패");

      setRows((prev) => prev.map((u) => (u.id === target_user_id ? { ...u, title_prefix } : u)));
    } catch (e) {
      console.error(e);
      alert("칭호 변경 실패");
    } finally {
      setSavingTitle((p) => ({ ...p, [target_user_id]: false }));
    }
  }

  // ✅ 변경: bronze는 noticeboard_ids 배열로 저장
  async function saveRole(target_user_id: string, role: AdminRole, noticeboard_ids: number[] | null) {
    if (!canSetRole) return;

    setSavingRole((p) => ({ ...p, [target_user_id]: true }));
    try {
      const res = await fetch("/api/admin/roles/set", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          target_user_id,
          role,
          noticeboard_ids: role === "bronze" ? noticeboard_ids ?? [] : null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "권한 변경 실패");

      await loadUsers(page);
    } catch (e) {
      console.error(e);
      alert("권한 변경 실패");
    } finally {
      setSavingRole((p) => ({ ...p, [target_user_id]: false }));
    }
  }

  async function blockOrUnblock(
    user_id: string,
    mode: "block" | "unblock",
    blocked_until?: string | null,
    reason?: string
  ) {
    setSavingBlock((p) => ({ ...p, [user_id]: true }));
    try {
      const res = await fetch("/api/admin/users/block", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user_id, mode, blocked_until, reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "처리 실패");

      await loadUsers(page);
    } catch (e) {
      console.error(e);
      alert("처리 실패");
    } finally {
      setSavingBlock((p) => ({ ...p, [user_id]: false }));
    }
  }

  async function loadUserTx(userId: string) {
    setLoadingTx((p) => ({ ...p, [userId]: true }));
    try {
      const sp = new URLSearchParams();
      sp.set("user_id", userId);
      const res = await fetch(`/api/admin/users/points?${sp.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "포인트 내역 조회 실패");
      setTxMap((p) => ({ ...p, [userId]: (json?.items ?? []) as TxRow[] }));
    } catch (e: any) {
      setTxMap((p) => ({ ...p, [userId]: [] }));
      setPtErr((p) => ({ ...p, [userId]: e?.message ?? "포인트 내역 조회 실패" }));
    } finally {
      setLoadingTx((p) => ({ ...p, [userId]: false }));
    }
  }

  async function adjustPoints(target_user_id: string, signedAmount: number) {
    setSavingPoints((p) => ({ ...p, [target_user_id]: true }));
    setPtErr((p) => ({ ...p, [target_user_id]: null }));
    try {
      const res = await fetch("/api/admin/users/points", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_user_id, amount: signedAmount }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? "포인트 처리 실패");

      await loadUsers(page);
      await loadUserTx(target_user_id);
      setPtAmount((p) => ({ ...p, [target_user_id]: "" }));
    } catch (e: any) {
      console.error(e);
      setPtErr((p) => ({ ...p, [target_user_id]: e?.message ?? "포인트 처리 실패" }));
      alert("포인트 처리 실패");
    } finally {
      setSavingPoints((p) => ({ ...p, [target_user_id]: false }));
    }
  }

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="text-xl font-semibold">유저 관리</div>
          <div className="text-xs text-neutral-500">내 권한: {me.role}</div>
        </div>

        <div className="flex gap-2">
          <input
            className="w-72 rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            placeholder="검색 (nickname_full)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            disabled={loading}
            onClick={() => {
              setOpenId(null);
              setPage(1);
              loadUsers(1);
            }}
          >
            검색
          </button>
        </div>
      </div>

      {err ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</div>
      ) : null}

      <div className="rounded-2xl border border-neutral-200 bg-white shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-neutral-50 text-neutral-700">
            <tr>
              <th className="px-3 py-2 text-left">닉네임</th>
              <th className="px-3 py-2 text-left">권한</th>
              <th className="px-3 py-2 text-left">포인트</th>
              <th className="px-3 py-2 text-left">가입일</th>
              <th className="px-3 py-2 text-right">상세</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="px-3 py-6 text-center text-neutral-600" colSpan={5}>
                  불러오는 중…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-neutral-600" colSpan={5}>
                  유저가 없어요
                </td>
              </tr>
            ) : (
              rows.map((u) => {
                const opened = openId === u.id;

                const role = (u.admin?.role ?? "none") as AdminRole;

                // ✅ 단일/복수 병행 수용
                const nbIds = (u.admin?.noticeboard_ids ??
                  (u.admin?.noticeboard_id != null ? [u.admin.noticeboard_id] : null)) as
                  | number[]
                  | null;

                const boardsLabel =
                  role === "bronze"
                    ? (nbIds ?? [])
                        .map((id) => boardMap.get(id) ?? `board:${id}`)
                        .join(", ") || "(board 없음)"
                    : "";

                const blockedUntil = u.block?.blocked_until;
                const blockLabel =
                  blockedUntil === undefined ? "정상" : blockedUntil === null ? "영구 차단" : `정지 ~ ${String(blockedUntil)}`;

                return (
                  <Fragment key={u.id}>
                    <tr className="border-b hover:bg-neutral-50">
                      <td className="px-3 py-3">
                        <div className="font-medium text-neutral-900">{u.nickname_full ?? "-"}</div>
                        <div className="font-mono text-xs text-neutral-500">{u.id}</div>
                        <div className="mt-1 text-xs text-neutral-500">상태: {blockLabel}</div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border px-2 py-0.5 text-xs">{role}</span>
                          {role === "bronze" ? (
                            <span className="text-xs text-neutral-500">{boardsLabel}</span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-3 py-3">{u.points ?? 0}P</td>
                      <td className="px-3 py-3">{fmtDate(u.created_at)}</td>

                      <td className="px-3 py-3 text-right">
                        <button
                          className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-xs hover:bg-neutral-50"
                          onClick={async () => {
                            const next = opened ? null : u.id;
                            setOpenId(next);
                            if (!opened) await loadUserTx(u.id);
                          }}
                        >
                          {opened ? "닫기" : "열기"}
                        </button>
                      </td>
                    </tr>

                    {opened && (
                      <tr className="border-b bg-neutral-50/60">
                        <td className="px-3 py-4" colSpan={5}>
                          <div className="grid gap-3 md:grid-cols-2">
                            {/* 칭호 */}
                            <div className="rounded-xl border border-neutral-200 bg-white p-3">
                              <div className="text-sm font-semibold">칭호(title_prefix)</div>
                              <div className="mt-2 flex gap-2">
                                <input
                                  className="w-full rounded-md border border-neutral-200 px-3 py-2 text-sm"
                                  value={titleDraft[u.id] ?? u.title_prefix ?? ""}
                                  onChange={(e) =>
                                    setTitleDraft((p) => ({
                                      ...p,
                                      [u.id]: e.target.value,
                                    }))
                                  }
                                  disabled={!canSetTitle || Boolean(savingTitle[u.id])}
                                />
                                <button
                                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                                  disabled={!canSetTitle || Boolean(savingTitle[u.id])}
                                  onClick={() => saveTitlePrefix(u.id)}
                                >
                                  {savingTitle[u.id] ? "저장중…" : "저장"}
                                </button>
                              </div>
                              {!canSetTitle ? (
                                <div className="mt-2 text-xs text-neutral-500">칭호 변경은 gold만 가능해요.</div>
                              ) : null}
                            </div>

                            {/* 권한 */}
                            <div className="rounded-xl border border-neutral-200 bg-white p-3">
                              <div className="text-sm font-semibold">운영자 권한</div>

                              {!canSetRole ? (
                                <div className="mt-2 text-xs text-neutral-500">권한 변경은 gold만 가능해요.</div>
                              ) : (
                                <RoleEditor
                                  userId={u.id}
                                  boards={boards}
                                  saving={Boolean(savingRole[u.id])}
                                  initialRole={role}
                                  initialBoardIds={nbIds ?? []}
                                  onSave={saveRole}
                                />
                              )}
                            </div>

                            {/* ✅ 포인트 관리 */}
                            <div className="rounded-xl border border-neutral-200 bg-white p-3">
                              <div className="text-sm font-semibold">포인트 관리</div>
                              <div className="mt-1 text-xs text-neutral-500">
                                현재: <span className="font-semibold text-neutral-900">{u.points ?? 0}P</span>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                  className="w-40 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
                                  placeholder="금액(숫자)"
                                  value={ptAmount[u.id] ?? ""}
                                  onChange={(e) => setPtAmount((p) => ({ ...p, [u.id]: e.target.value }))}
                                  disabled={Boolean(savingPoints[u.id])}
                                />

                                <button
                                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                                  disabled={Boolean(savingPoints[u.id])}
                                  onClick={async () => {
                                    const v = Number((ptAmount[u.id] ?? "").trim());
                                    if (!Number.isFinite(v) || v <= 0) {
                                      alert("지급할 금액은 1 이상 숫자여야 해요.");
                                      return;
                                    }
                                    await adjustPoints(u.id, Math.trunc(v));
                                  }}
                                >
                                  {savingPoints[u.id] ? "처리중…" : "지급(+)"}
                                </button>

                                <button
                                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                                  disabled={Boolean(savingPoints[u.id])}
                                  onClick={async () => {
                                    const v = Number((ptAmount[u.id] ?? "").trim());
                                    if (!Number.isFinite(v) || v <= 0) {
                                      alert("회수할 금액은 1 이상 숫자여야 해요.");
                                      return;
                                    }
                                    await adjustPoints(u.id, -Math.trunc(v));
                                  }}
                                >
                                  {savingPoints[u.id] ? "처리중…" : "회수(-)"}
                                </button>

                                <button
                                  className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
                                  disabled={Boolean(loadingTx[u.id])}
                                  onClick={() => loadUserTx(u.id)}
                                >
                                  {loadingTx[u.id] ? "불러오는 중…" : "내역 새로고침"}
                                </button>
                              </div>

                              {ptErr[u.id] ? (
                                <div className="mt-2 text-xs text-red-600">{ptErr[u.id]}</div>
                              ) : (
                                <div className="mt-2 text-xs text-neutral-500">
                                  지급/회수 시 포인트 내역에 기록되고, 헤더 알림에도 표시돼요.
                                </div>
                              )}
                            </div>

                            {/* ✅ 포인트 최근 내역 */}
                            <div className="rounded-xl border border-neutral-200 bg-white p-3">
                              <div className="text-sm font-semibold">포인트 최근 내역</div>
                              <div className="mt-2">
                                {loadingTx[u.id] ? (
                                  <div className="text-sm text-neutral-600">불러오는 중…</div>
                                ) : (txMap[u.id] ?? []).length === 0 ? (
                                  <div className="text-sm text-neutral-600">내역이 없어요.</div>
                                ) : (
                                  <div className="space-y-2">
                                    {(txMap[u.id] ?? []).slice(0, 20).map((t) => (
                                      <div key={t.id} className="flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                          <div className="text-xs text-neutral-700 truncate">{actionLabel(t.action)}</div>
                                          <div className="text-[11px] text-neutral-500">
                                            {new Date(t.created_at).toLocaleString("ko-KR")}
                                          </div>
                                        </div>
                                        <div
                                          className={`shrink-0 text-xs font-semibold ${
                                            t.amount > 0 ? "text-emerald-700" : "text-red-600"
                                          }`}
                                        >
                                          {t.amount > 0 ? `+${t.amount}P` : `${t.amount}P`}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="mt-3 text-xs text-neutral-500">
                                * 전체 내역은 유저가 <span className="font-medium text-neutral-800">/points</span>에서 확인해요.
                              </div>
                            </div>

                            {/* 차단 */}
                            <div className="rounded-xl border border-neutral-200 bg-white p-3 md:col-span-2">
                              <div className="text-sm font-semibold">차단/정지</div>
                              <div className="mt-1 text-xs text-neutral-500">
                                현재 상태: <span className="font-medium text-neutral-900">{blockLabel}</span>
                              </div>

                              <BlockEditor
                                userId={u.id}
                                saving={Boolean(savingBlock[u.id])}
                                onBlock={async (days, reason) => {
                                  const trimmed = days.trim();
                                  const blocked_until = trimmed === "" ? null : addDaysIso(Math.max(0, Number(trimmed)));
                                  await blockOrUnblock(u.id, "block", blocked_until, reason);
                                }}
                                onUnblock={async () => {
                                  await blockOrUnblock(u.id, "unblock", undefined, undefined);
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm">
        <Adminpager
          page={page}
          pageCount={totalPages}
          disabled={loading}
          onChange={(nextPage) => {
            const next = Math.max(1, Math.min(totalPages, nextPage));
            if (next === page) return;
            setOpenId(null);
            setPage(next);
            loadUsers(next);
          }}
        />
      </div>
    </div>
  );
}

function RoleEditor({
  userId,
  boards,
  saving,
  initialRole,
  initialBoardIds,
  onSave,
}: {
  userId: string;
  boards: Board[];
  saving: boolean;
  initialRole: AdminRole;
  initialBoardIds: number[];
  onSave: (target_user_id: string, role: AdminRole, noticeboard_ids: number[] | null) => Promise<void>;
}) {
  const [role, setRole] = useState<AdminRole>(initialRole);
  const [boardIds, setBoardIds] = useState<number[]>(initialBoardIds);

  useEffect(() => {
    setRole(initialRole);
    setBoardIds(initialBoardIds);
  }, [initialRole, initialBoardIds]);

  const disableBoards = saving || role !== "bronze";

  return (
    <div className="mt-2 grid gap-2">
      <div className="flex flex-wrap gap-2 items-start">
        <select
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          value={role}
          onChange={(e) => setRole(e.target.value as AdminRole)}
          disabled={saving}
        >
          <option value="none">none</option>
          <option value="bronze">bronze</option>
          <option value="silver">silver</option>
          <option value="gold">gold</option>
        </select>

        {/* ✅ bronze일 때만 복수 선택 */}
        <div className="min-w-[260px]">
          <div className={`rounded-md border border-neutral-200 bg-white p-2 ${disableBoards ? "opacity-50" : ""}`}>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-xs font-medium text-neutral-700">게시판 선택(복수)</div>
              <button
                type="button"
                className="text-[11px] text-neutral-600 underline hover:text-neutral-900 disabled:opacity-50"
                disabled={disableBoards}
                onClick={() => setBoardIds([])}
              >
                전체 해제
              </button>
            </div>

            <div className="max-h-40 overflow-auto space-y-1 pr-1">
              {boards.map((b) => {
                const checked = boardIds.includes(b.id);
                return (
                  <label key={b.id} className="flex items-center gap-2 text-xs text-neutral-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disableBoards}
                      onChange={() => {
                        setBoardIds((prev) => {
                          const s = new Set(prev);
                          if (s.has(b.id)) s.delete(b.id);
                          else s.add(b.id);
                          return Array.from(s);
                        });
                      }}
                    />
                    <span>
                      {b.name} ({b.slug})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="mt-1 text-[11px] text-neutral-500">
            {role === "bronze" ? `선택됨: ${boardIds.length}개` : "bronze일 때만 게시판 지정이 적용돼요."}
          </div>
        </div>

        <button
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          disabled={saving}
          onClick={() => onSave(userId, role, role === "bronze" ? boardIds : null)}
        >
          {saving ? "저장중…" : "권한 저장"}
        </button>
      </div>

      <div className="text-xs text-neutral-500">* bronze는 게시판을 여러 개 지정할 수 있어요.</div>
    </div>
  );
}

function BlockEditor({
  userId,
  saving,
  onBlock,
  onUnblock,
}: {
  userId: string;
  saving: boolean;
  onBlock: (days: string, reason: string) => Promise<void>;
  onUnblock: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"block" | "unblock">("block");
  const [days, setDays] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <select
        className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
        value={mode}
        onChange={(e) => setMode(e.target.value as any)}
        disabled={saving}
      >
        <option value="block">정지/차단</option>
        <option value="unblock">해제</option>
      </select>

      {mode === "block" ? (
        <>
          <input
            className="w-40 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="정지(일) / 비우면 영구"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            disabled={saving}
          />
          <input
            className="flex-1 min-w-[220px] rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="사유(선택)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={saving}
          />
          <button
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
            disabled={saving}
            onClick={async () => {
              await onBlock(days, reason);
              setDays("");
              setReason("");
            }}
          >
            {saving ? "적용중…" : "적용"}
          </button>
        </>
      ) : (
        <button
          className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50 disabled:opacity-50"
          disabled={saving}
          onClick={onUnblock}
        >
          {saving ? "처리중…" : "해제"}
        </button>
      )}
    </div>
  );
}
