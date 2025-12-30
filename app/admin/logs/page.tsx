// app/admin/logs/page.tsx
"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Adminpager from "@/components/Adminpager";

type AdminRole = { role: "gold" | "silver" | "bronze"; noticeboard_id: number | null };

type LogRow = {
  id: number;
  created_at: string;
  actor_user_id: string | null;
  actor_role: string;
  action: string;
  target_user_id: string | null;
  noticeboard_id: number | null;
  post_id: number | null;
  comment_id: number | null;
  details: any;
};

function fmtTime(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function safeJson(v: any) {
  try {
    return JSON.stringify(v ?? null, null, 2);
  } catch {
    return String(v ?? "");
  }
}

function UserCell({ userId, userMap }: { userId: string | null; userMap: Record<string, string> }) {
  if (!userId) return <span className="text-neutral-500">-</span>;
  return (
    <div className="space-y-0.5">
      <div className="text-sm font-medium">{userMap[userId] ?? "알 수 없음"}</div>
      <div className="font-mono text-xs text-neutral-500">{userId}</div>
    </div>
  );
}

function RefChips({
  noticeboard_id,
  post_id,
  comment_id,
}: {
  noticeboard_id: number | null;
  post_id: number | null;
  comment_id: number | null;
}) {
  const Chip = ({ label, value }: { label: string; value: any }) => (
    <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-xs text-neutral-700">
      <span className="text-neutral-500">{label}</span>
      <span className="font-medium">{value ?? "-"}</span>
    </span>
  );

  return (
    <div className="flex flex-wrap gap-2">
      <Chip label="board" value={noticeboard_id} />
      <Chip label="post" value={post_id} />
      <Chip label="comment" value={comment_id} />
    </div>
  );
}

export default function AdminLogsPage() {
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [admin, setAdmin] = useState<AdminRole | null>(null);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [logs, setLogs] = useState<LogRow[]>([]);
  const [userMap, setUserMap] = useState<Record<string, string>>({});
  const [total, setTotal] = useState(0);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [filterAction, setFilterAction] = useState("");
  const [filterActorRole, setFilterActorRole] = useState("");
  const [filterActorUserId, setFilterActorUserId] = useState("");
  const [filterTargetUserId, setFilterTargetUserId] = useState("");

  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("/api/admin/me", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        setAdmin(json.admin ?? null);
      } finally {
        setLoadingAdmin(false);
      }
    };
    run();
  }, []);

  async function fetchLogs(nextPage: number) {
    setLoading(true);
    setErr(null);

    try {
      const sp = new URLSearchParams();
      sp.set("page", String(nextPage));
      sp.set("pageSize", String(pageSize));

      if (filterAction.trim()) sp.set("action", filterAction.trim());
      if (filterActorRole.trim()) sp.set("actor_role", filterActorRole.trim());
      if (filterActorUserId.trim()) sp.set("actor_user_id", filterActorUserId.trim());
      if (filterTargetUserId.trim()) sp.set("target_user_id", filterTargetUserId.trim());

      const res = await fetch(`/api/admin/logs?${sp.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error ?? `로그 조회 실패 (HTTP ${res.status})`);

      setLogs((json.logs ?? []) as LogRow[]);
      setUserMap((json.userMap ?? {}) as Record<string, string>);
      setTotal(Number(json.total ?? 0));
      setPage(Number(json.page ?? nextPage));
    } catch (e: any) {
      setErr(e?.message ?? "로그 조회 실패");
      setLogs([]);
      setUserMap({});
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!loadingAdmin && admin) {
      setOpenId(null);
      fetchLogs(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingAdmin, admin, pageSize, filterAction, filterActorRole, filterActorUserId, filterTargetUserId]);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return logs;

    return logs.filter((r) => {
      const s = [
        r.action,
        r.actor_role,
        r.actor_user_id ?? "",
        userMap[r.actor_user_id ?? ""] ?? "",
        r.target_user_id ?? "",
        userMap[r.target_user_id ?? ""] ?? "",
        String(r.noticeboard_id ?? ""),
        String(r.post_id ?? ""),
        String(r.comment_id ?? ""),
        safeJson(r.details),
        r.created_at,
      ]
        .join(" ")
        .toLowerCase();
      return s.includes(qq);
    });
  }, [logs, q, userMap]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  if (loadingAdmin) return <div className="p-6 text-sm text-neutral-600">불러오는 중…</div>;
  if (!admin) return <div className="p-6 text-sm">권한이 없어요.</div>;
  if (admin.role !== "gold" && admin.role !== "silver") return <div className="p-6 text-sm">권한이 없어요.</div>;

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xl font-semibold">운영 로그</div>
          <div className="mt-1 text-sm text-neutral-600">행 클릭 → 아래로 상세 펼쳐짐</div>
        </div>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm space-y-3">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            placeholder="action (서버필터)"
          />
          <input
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            value={filterActorRole}
            onChange={(e) => setFilterActorRole(e.target.value)}
            placeholder="actor_role (서버필터)"
          />
          <input
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            value={filterActorUserId}
            onChange={(e) => setFilterActorUserId(e.target.value)}
            placeholder="actor_user_id (서버필터)"
          />
          <input
            className="rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
            value={filterTargetUserId}
            onChange={(e) => setFilterTargetUserId(e.target.value)}
            placeholder="target_user_id (서버필터)"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              className="w-72 rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="페이지 내 검색 (클라)"
            />
            <select
              className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="text-sm text-neutral-600">
            총 <span className="font-semibold text-neutral-900">{total}</span>건 / {page} / {pageCount}
          </div>
        </div>

        {err ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{err}</div>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b bg-neutral-50 text-neutral-700">
            <tr>
              <th className="px-3 py-2 text-left">시간</th>
              <th className="px-3 py-2 text-left">action</th>
              <th className="px-3 py-2 text-left">actor</th>
              <th className="px-3 py-2 text-left">target</th>
              <th className="px-3 py-2 text-left">ref</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="px-3 py-6 text-center text-neutral-600" colSpan={5}>
                  불러오는 중…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-neutral-600" colSpan={5}>
                  로그가 없어요
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const opened = openId === r.id;

                return (
                  <Fragment key={r.id}>
                    <tr
                      className={`border-b ${opened ? "bg-neutral-50/70" : "hover:bg-neutral-50"} cursor-pointer`}
                      onClick={() => setOpenId(opened ? null : r.id)}
                    >
                      <td className="px-3 py-3 whitespace-nowrap">{fmtTime(r.created_at)}</td>
                      <td className="px-3 py-3 font-mono text-xs">{r.action}</td>
                      <td className="px-3 py-3">
                        <UserCell userId={r.actor_user_id} userMap={userMap} />
                        <div className="mt-1 text-xs text-neutral-500">role: {r.actor_role}</div>
                      </td>
                      <td className="px-3 py-3">
                        <UserCell userId={r.target_user_id} userMap={userMap} />
                      </td>
                      <td className="px-3 py-3">
                        <RefChips noticeboard_id={r.noticeboard_id} post_id={r.post_id} comment_id={r.comment_id} />
                      </td>
                    </tr>

                    {opened && (
                      <tr className="border-b bg-neutral-50">
                        <td className="px-3 py-3" colSpan={5}>
                          <div className="mb-2 text-xs text-neutral-500">details</div>
                          <pre className="max-h-[360px] overflow-auto whitespace-pre-wrap rounded-lg border border-neutral-200 bg-white p-3 text-[12px] text-neutral-800">
                            {safeJson(r.details)}
                          </pre>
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

      {/* ✅ pager: Adminpager로 교체 */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-3 shadow-sm">
        <Adminpager
          page={page}
          pageCount={pageCount}
          disabled={loading}
          onChange={(nextPage) => {
            const next = Math.max(1, Math.min(pageCount, nextPage));
            setOpenId(null);
            setPage(next);
            fetchLogs(next);
          }}
        />
      </div>
    </div>
  );
}
