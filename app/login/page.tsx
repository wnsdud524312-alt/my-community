"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

function isSafeInput(v: string) {
  const trimmed = v.trim();
  if (trimmed.length < 3 || trimmed.length > 100) return false;
  const bad = /(<script|<\/script>|;|--|\b(drop|delete|insert|update|alter)\b)/i;
  return !bad.test(trimmed);
}

/**
 * ✅ [여기에 안내 텍스트를 입력하세요]
 * - 로그인 실패 사유/주의사항 등을 여기에 적어두면,
 *   로그인 입력칸 위에 안내 박스로 표시돼요.
 *
 * 예)
 * - “아이디 로그인은 가입 시 입력한 아이디를 넣어주세요.”
 * - “Gmail은 스팸함도 확인해 주세요.”
 * - “계정 정지/차단 시 로그인이 제한될 수 있어요.”
 */
const LOGIN_NOTICE_TEXT = `📌 로그인 안내 - 로그인이 안 될 경우 📌
- 회원가입 후 이메일 인증을 하셔야 로그인이 가능.
- Gmail로 가입한 경우 스팸함 확인.
- 인증 후 입력값 문제는 비밀번호 확인이 필요.`;

export default function LoginPage() {
  const [emailOrId, setEmailOrId] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const id = emailOrId.trim();
    const pw = password;

    if (!isSafeInput(id)) return setMsg("아이디(또는 이메일) 형식이 올바르지 않아요.");
    if (pw.length < 8 || pw.length > 72) return setMsg("비밀번호는 8~72자여야 해요.");

    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: id.includes("@") ? id : `${id}@id.local`,
      password: pw,
    });

    if (error) {
      setLoading(false);
      setMsg("로그인에 실패했어요. 입력값을 확인해 주세요.");
      return;
    }

    // ✅ 여기서 “차단이면 로그인 못하게” 완성
    try {
      const res = await fetch("/api/auth/block-check", { cache: "no-store" });
      const json = await res.json();

      if (res.ok && json?.blocked) {
        await supabase.auth.signOut();

        const until = json?.blocked_until;
        const reason = json?.reason;

        setLoading(false);
        setMsg(
          until === null
            ? `차단된 계정이에요.${reason ? ` (${reason})` : ""}`
            : `정지된 계정이에요. 해제 시각: ${until}${reason ? ` (${reason})` : ""}`
        );
        return;
      }
    } catch {
      // block-check 실패해도 로그인 자체는 유지(서버 이슈)
    }

    setLoading(false);
    window.location.href = "/";
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="mb-4">
          <div className="text-xl font-semibold">로그인</div>
          <div className="text-sm text-neutral-500">아이디(또는 이메일)로 로그인해요.</div>
        </div>

        {/* ✅ [추가됨] 안내 메시지 박스 (로그인 입력칸 위) */}
        {LOGIN_NOTICE_TEXT?.trim() && (
          <div className="mb-3 whitespace-pre-line rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700">
            {/* ✅ [여기에 표시되는 내용] 위의 LOGIN_NOTICE_TEXT를 수정하면 여기 내용이 바뀌어요 */}
            {LOGIN_NOTICE_TEXT}
          </div>
        )}

        {msg && (
          <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {msg}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <input
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="아이디 또는 이메일"
            value={emailOrId}
            onChange={(e) => setEmailOrId(e.target.value)}
            disabled={loading}
          />
          <input
            className="w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
            placeholder="비밀번호"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
          />

          <button
            className="w-full rounded-md border border-neutral-200 bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
            disabled={loading}
            type="submit"
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>

          {/* ✅ 비밀번호 찾기 */}
          <div className="pt-1 text-center">
            <Link href="/forgot-password" className="text-sm text-neutral-600 underline underline-offset-4">
              비밀번호를 잊으셨나요?
            </Link>
          </div>

          <div className="pt-2 text-center text-sm text-neutral-600">
            아직 계정이 없나요?{" "}
            <Link href="/signup" className="font-medium text-neutral-900 underline underline-offset-4">
              회원가입
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
