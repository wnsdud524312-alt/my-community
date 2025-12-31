// app/admin/page.tsx
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type AdminRole = { role: "gold" | "silver" | "bronze"; noticeboard_id: number | null };

export default function AdminPage() {
  const [loadingAdmin, setLoadingAdmin] = useState(true);
  const [admin, setAdmin] = useState<AdminRole | null>(null);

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

  if (loadingAdmin) return <div className="p-6 text-sm">권한 확인 중…</div>;
  if (!admin) return <div className="p-6 text-sm">권한이 없어요.</div>;

  const canUsers = admin.role === "gold" || admin.role === "silver";
  const canLogs = admin.role === "gold" || admin.role === "silver";
  const canCommunity = admin.role === "gold";
  const canAds = admin.role === "gold"; // ✅ 광고 관리는 골드만
  const canEvents = admin.role === "gold";
  const canPoint: boolean = admin?.role === "silver" || admin?.role === "gold";
  const canInquiries = admin.role === "gold" || admin.role === "silver";
  const canPortfolio = admin.role === "gold";

  // ✅ 데이터 관리는 골드만
  const canData = admin.role === "gold";

  const roleBadge =
    admin.role === "gold"
      ? "bg-yellow-100 border-yellow-300 text-yellow-900"
      : admin.role === "silver"
      ? "bg-neutral-100 border-neutral-300 text-neutral-800"
      : "bg-amber-100 border-amber-300 text-amber-900";

  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">운영자 페이지</h1>
          <div className="mt-1 text-sm text-neutral-600">권한에 따라 메뉴가 표시돼요.</div>
        </div>

        <div className={`shrink-0 rounded-full border px-3 py-1 text-xs ${roleBadge}`}>
          {admin.role.toUpperCase()}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {canUsers && (
          <Link href="/admin/users" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">유저 관리</div>
            <div className="text-xs text-neutral-500">권한 / 차단 / 칭호</div>
          </Link>
        )}

        <Link href="/admin/content" className="rounded-lg border p-4 hover:bg-neutral-50">
          <div className="font-medium">콘텐츠 관리</div>
          <div className="text-xs text-neutral-500">게시글 / 댓글</div>
        </Link>

        {canLogs && (
          <Link href="/admin/logs" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">운영 로그</div>
            <div className="text-xs text-neutral-500">관리 기록</div>
          </Link>
        )}

        {canCommunity && (
          <Link href="/admin/community" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">커뮤니티 설정</div>
            <div className="text-xs text-neutral-500">게시판 관리</div>
          </Link>
        )}

        {canAds && (
          <Link href="/admin/ads" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">광고 관리</div>
            <div className="text-xs text-neutral-500">배너 / 문구 / 이미지 / 유튜브 / 링크</div>
          </Link>
        )}

        {canEvents && (
          <Link href="/admin/events" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">이벤트 관리</div>
            <div className="text-xs text-neutral-500">진행중/완료 + 내용/삭제</div>
          </Link>
        )}

        {canEvents && (
          <Link href="/admin/point-shop" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">포인트 상점 신청 관리</div>
            <div className="text-xs text-neutral-500">신청 확인 및 관리</div>
          </Link>
        )}

        {canInquiries && (
          <Link href="/admin/inquiries" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">문의 관리</div>
            <div className="text-xs text-neutral-500">답변 대기 / 답변 완료</div>
          </Link>
        )}

        {/* ✅ 데이터 관리 (골드만) */}
        {canData && (
          <Link href="/admin/data" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">데이터 관리</div>
            <div className="text-xs text-neutral-500">기간별 인기글/게시판/신고/가입 등</div>
          </Link>
        )}

        {/* ✅ 포트폴리오 관리 (골드만) */}
        {canPortfolio && (
          <Link href="/admin/portfolio" className="rounded-lg border p-4 hover:bg-neutral-50">
            <div className="font-medium">포트폴리오 관리</div>
            <div className="text-xs text-neutral-500">상단/하단 이미지 + 유튜브 6개</div>
          </Link>
        )}
      </div>
    </div>
  );
}
