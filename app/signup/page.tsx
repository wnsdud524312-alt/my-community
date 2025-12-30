"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

type PasswordRule = {
  label: string;
  valid: boolean;
};

type TermsKey = "tos" | "privacy" | "marketing";

const SERVICE_NAME = "플레이그라운드"; // 원하면 서비스명으로 바꿔도 돼요

// =========================
// 약관 텍스트 (모달에 표시)
// =========================
const TERMS_TEXT = {
  tos: `# 이용약관 (필수)

시행일: 2025-12-29

본 약관은 김준영/플레이그라운드](이하 “운영자”)이 제공하는 ${SERVICE_NAME}(이하 “서비스”)의 이용과 관련하여 운영자와 이용자 간 권리·의무 및 책임사항, 서비스 이용조건 및 절차 등을 규정합니다.

---

## 1. 용어 정의
1) “회원”이란 본 약관에 동의하고 서비스에 가입하여 운영자가 제공하는 서비스를 이용하는 자를 말합니다.  
2) “게시물”이란 회원이 서비스에 등록한 글, 댓글, 이미지, 링크, 파일 등 일체의 콘텐츠를 말합니다.  
3) “포인트”란 서비스 내에서 운영정책에 따라 부여·차감·사용되는 혜택/지표를 말합니다.  
4) “운영자”란 서비스 운영 및 관리 권한을 가진 계정(관리자/게시판 운영자 포함)을 말합니다.

## 2. 약관의 효력 및 변경
1) 본 약관은 회원가입 화면에 게시하고 회원이 동의함으로써 효력이 발생합니다.  
2) 운영자는 관련 법령을 위배하지 않는 범위에서 약관을 변경할 수 있으며, 변경 시 서비스 내 공지 또는 별도 고지합니다.  
3) 회원이 변경 약관에 동의하지 않는 경우, 회원은 탈퇴할 수 있습니다.

## 3. 회원가입 및 계정
1) 회원가입은 회원이 약관 및 개인정보 관련 안내에 동의하고, 이메일/비밀번호 등 가입정보를 제공하여 완료됩니다.  
2) 회원은 가입정보를 정확히 제공해야 하며, 허위정보 또는 타인의 정보 사용 시 서비스 이용이 제한될 수 있습니다.  
3) 운영자는 다음 각 호에 해당하는 경우 가입 또는 이용을 제한할 수 있습니다.
- 타인의 명의를 도용하거나 허위 정보를 기재한 경우
- 서비스 운영을 방해하거나 비정상적 이용을 한 경우
- 법령/약관/운영정책 위반의 소지가 큰 경우

## 4. 서비스 이용(커뮤니티/게시판)
1) 회원은 서비스에서 게시물 작성, 댓글 작성, 신고, 좋아요, 포인트 관련 기능, 포인트 상점 신청 등 제공되는 기능을 이용할 수 있습니다.  
2) 운영자는 서비스 품질 향상 및 보안 등을 위해 기능을 추가·변경·중단할 수 있습니다.

## 5. 게시물의 관리 및 권리
1) 게시물의 저작권은 원칙적으로 게시한 회원에게 있습니다.  
2) 회원은 운영자에게 서비스 운영·노출·보관·전송(서비스 내 공유/표시 포함)에 필요한 범위에서 게시물을 이용할 수 있는 권한(비독점적, 무상)을 허락합니다.  
3) 운영자는 다음에 해당하는 게시물을 사전 통지 없이 삭제/숨김/제한할 수 있습니다.
- 법령 위반 또는 범죄와 관련된 내용
- 타인의 권리(저작권/명예/초상권 등) 침해
- 음란/혐오/차별/폭력/불법행위 조장
- 스팸/광고/도배 등 서비스 목적에 부합하지 않는 내용
- 신고 누적 또는 운영자 판단상 커뮤니티 안전을 해치는 내용  
4) 운영자에 의해 삭제/숨김 처리된 게시물은 일반 회원에게 표시되지 않을 수 있으며, 일부 관리 화면에서만 확인될 수 있습니다.

## 6. 신고 및 제재
1) 회원은 부적절한 게시물을 신고할 수 있습니다.  
2) 운영자는 신고 내용과 운영정책에 따라 경고, 게시물 제한, 일정 기간 이용정지, 영구정지 등 제재를 할 수 있습니다.

## 7. 포인트 및 포인트 상점(해당 시)
1) 포인트의 부여/차감/사용 기준은 운영정책(공지/안내)에 따릅니다.  
2) 부정한 방법으로 포인트를 취득·사용한 경우 운영자는 포인트 회수 및 이용 제한을 할 수 있습니다.  
3) 포인트 상점 신청/승인/거절/취소 및 노출 기준은 운영정책 및 운영자 심사에 따릅니다.

## 8. 면책 및 책임 제한
1) 운영자는 천재지변, 불가항력, 회원의 귀책사유로 발생한 손해에 대해 책임을 지지 않습니다.  
2) 운영자는 회원 간 또는 회원과 제3자 간 분쟁에 개입하지 않으며, 해당 분쟁은 당사자가 해결합니다.  
3) 운영자는 무료로 제공되는 서비스의 이용과 관련하여 법령에서 허용하는 범위 내에서 책임을 제한할 수 있습니다.

## 9. 분쟁 해결 및 준거법
1) 본 약관과 관련한 분쟁은 대한민국 법령을 준거법으로 합니다.  
2) 분쟁 발생 시 관할 법원을 전속 관할로 할 수 있습니다.

---

문의: 이메일 playgro1114@naver.com
`,
  privacy: `# 개인정보 처리방침 / 개인정보 수집·이용 안내 (필수)

시행일: 2025-12-29  
개인정보처리자(운영자): 김준영
문의처: playgro1114@naver.com

본 문서는 ${SERVICE_NAME} 이용 과정에서의 개인정보 처리에 관한 사항을 안내합니다.

---

## 1. 수집하는 개인정보 항목
- 필수: 이메일, 비밀번호(암호화 처리), 계정 식별정보(서비스 내부 식별자)
- 서비스 이용 과정에서 자동 생성/수집될 수 있는 항목: 접속 로그, 이용 기록, 기기/브라우저 정보, 쿠키(필요 시)
- (선택) 마케팅 수신 동의 시: 광고성 정보 수신 여부

※ 비밀번호는 서비스(인증 제공자 포함)에서 안전한 방식으로 처리되며, 운영자는 원문 비밀번호를 직접 확인하지 않습니다.

## 2. 개인정보의 수집·이용 목적
- 회원 가입 및 본인 확인, 계정 관리
- 커뮤니티 서비스 제공(게시물/댓글/신고/알림 등)
- 포인트/포인트 상점 등 서비스 기능 제공 및 부정 이용 방지
- 고객 문의 응대 및 공지 전달
- 서비스 안정성 확보, 보안, 분쟁 대응

## 3. 보유 및 이용 기간
- 원칙: 회원 탈퇴 시 지체 없이 파기  
- 단, 관련 법령에 따라 일정 기간 보관이 필요한 경우 해당 기간 보관 후 파기할 수 있습니다.

## 4. 제3자 제공
- 운영자는 원칙적으로 회원의 개인정보를 제3자에게 제공하지 않습니다.
- 다만 법령에 근거하거나 수사기관의 적법한 요청 등 예외 사유가 있는 경우 제공될 수 있습니다.

## 5. 처리 위탁
- 서비스 운영을 위해 일부 업무를 외부에 위탁할 수 있습니다.
- 위탁 시 위탁받는 자, 위탁 업무 내용, 보관기간 등을 본 방침 또는 별도 공지로 안내합니다.
- (예: 인증/DB/호스팅 제공자 등) DB : SUPABASE

## 6. 정보주체의 권리
회원은 본인 개인정보에 대해 열람, 정정·삭제, 처리정지 등을 요구할 수 있습니다.  
요청은 문의처로 접수해 주세요.

## 7. 아동(만 14세 미만) 관련 안내
만 14세 미만 아동의 개인정보 처리는 법정대리인 동의 확인 등 추가 절차가 필요합니다.  
운영정책상 만 14세 미만은 서비스 가입이 제한될 수 있습니다.

## 8. 개인정보의 파기
보유기간이 경과하거나 처리 목적 달성 시, 복구 불가능한 방법으로 지체 없이 파기합니다.

## 9. 안전성 확보 조치
접근 통제, 암호화, 접속기록 보관, 최소권한 부여 등 개인정보 보호를 위한 조치를 적용합니다.

## 10. 변경 고지
방침이 변경되는 경우 서비스 내 공지 또는 별도 고지를 통해 안내합니다.
`,
  marketing: `# 마케팅 정보 수신 동의 (선택)

시행일: 2025-12-29

## 1. 목적
- 서비스 소식, 이벤트, 혜택, 프로모션 등 광고성 정보 안내

## 2. 수신 채널
- 이메일

## 3. 보유 및 이용 기간
- 동의 철회 시까지 또는 회원 탈퇴 시까지

## 4. 동의 거부 권리
- 본 동의는 선택이며, 동의하지 않아도 회원가입 및 기본 서비스 이용은 가능합니다.
- 수신 동의 후에도 마이페이지/문의 등을 통해 언제든지 철회할 수 있습니다.
`,
} as const;

// =========================
// 모달 컴포넌트
// =========================
function TermsModal({
  openKey,
  onClose,
}: {
  openKey: TermsKey | null;
  onClose: () => void;
}) {
  if (!openKey) return null;

  const title =
    openKey === "tos"
      ? "이용약관 (필수)"
      : openKey === "privacy"
      ? "개인정보 처리방침/수집·이용 안내 (필수)"
      : "마케팅 정보 수신 동의 (선택)";

  const body = TERMS_TEXT[openKey];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
          <div className="text-sm font-semibold text-neutral-900">{title}</div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm hover:bg-neutral-50"
          >
            닫기
          </button>
        </div>

        <div className="max-h-[70vh] overflow-auto px-5 py-4">
          {/* markdown 파서 없이도 읽기 좋게: pre-wrap */}
          <pre className="whitespace-pre-wrap text-sm leading-6 text-neutral-800">
            {body}
          </pre>
        </div>

        <div className="flex justify-end gap-2 border-t border-neutral-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm text-white hover:bg-neutral-800"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [emailExists, setEmailExists] = useState<boolean | null>(null);

  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");

  const [terms, setTerms] = useState({
    tos: false,
    privacy: false,
    marketing: false,
  });

  // ✅ 만 14세 이상 확인(권장: 법정대리인 동의 절차 회피)
  const [age14, setAge14] = useState(false);

  // ✅ 약관 모달
  const [openTerms, setOpenTerms] = useState<TermsKey | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  /* ---------------- 이메일 중복 체크 ---------------- */
  useEffect(() => {
    if (!email) {
      setEmailExists(null);
      return;
    }

    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });

      // 존재하면 data 없음 + 에러 발생
      setEmailExists(!data);
    }, 600);

    return () => clearTimeout(timer);
  }, [email]);

  /* ---------------- 비밀번호 규칙 ---------------- */
  const passwordRules: PasswordRule[] = useMemo(() => {
    return [
      { label: "8글자 이상", valid: password.length >= 8 },
      { label: "대문자 포함", valid: /[A-Z]/.test(password) },
      { label: "숫자 1개 이상", valid: /\d/.test(password) },
      { label: "특수문자 1개 이상", valid: /[^A-Za-z0-9]/.test(password) },
    ];
  }, [password]);

  const passwordValid = passwordRules.every((r) => r.valid);
  const passwordMatch = password && password === passwordConfirm;

  const canSubmit =
    email &&
    emailExists === false &&
    passwordValid &&
    passwordMatch &&
    terms.tos &&
    terms.privacy &&
    age14; // ✅ 필수: 만 14세 이상 확인까지

  /* ---------------- 가입 ---------------- */
  const submit = async () => {
    if (!canSubmit) return;

    setLoading(true);
    setErrorMsg(null);

    // ✅ 이메일 인증 링크 클릭 시, "현재 도메인"으로 돌아오게 고정
    // 예: https://너의도메인/login
    const emailRedirectTo = `${window.location.origin}/login`;

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: {
          tos: terms.tos,
          privacy: terms.privacy,
          marketing: terms.marketing,
          age14,
        },
      },
    });

    if (error) {
      setErrorMsg(error.message);
    } else {
      location.href = "/login";
    }

    setLoading(false);
  };

  return (
    <>
      {/* 약관 모달 */}
      <TermsModal openKey={openTerms} onClose={() => setOpenTerms(null)} />

      <div className="min-h-screen bg-neutral-50 flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold tracking-tight">회원가입</h1>
          <p className="mt-1 text-sm text-neutral-600">
            크리에이터 커뮤니티에 오신 것을 환영해요
          </p>

          {/* 이메일 */}
          <div className="mt-6">
            <label className="text-sm font-medium">
              이메일 <span className="text-red-500">(필수)</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
            />
            {emailExists === true && (
              <div className="mt-1 text-xs text-red-500 flex items-center gap-1">
                ❌ 이미 사용 중인 이메일이에요
              </div>
            )}
            {emailExists === false && (
              <div className="mt-1 text-xs text-green-600 flex items-center gap-1">
                ⭕ 사용 가능한 이메일이에요
              </div>
            )}
          </div>

          {/* 비밀번호 */}
          <div className="mt-4">
            <label className="text-sm font-medium">
              비밀번호 <span className="text-red-500">(필수)</span>
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            />

            <div className="mt-2 space-y-1">
              {passwordRules.map((rule) => (
                <div
                  key={rule.label}
                  className={`text-xs flex items-center gap-1 ${
                    rule.valid ? "text-green-600" : "text-red-500"
                  }`}
                >
                  {rule.valid ? "⭕" : "❌"} {rule.label}
                </div>
              ))}
            </div>
          </div>

          {/* 비밀번호 확인 */}
          <div className="mt-4">
            <label className="text-sm font-medium">
              비밀번호 재확인 <span className="text-red-500">(필수)</span>
            </label>
            <input
              type="password"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
            />
            {passwordConfirm && (
              <div
                className={`mt-1 text-xs flex items-center gap-1 ${
                  passwordMatch ? "text-green-600" : "text-red-500"
                }`}
              >
                {passwordMatch ? "⭕ 비밀번호가 일치해요" : "❌ 비밀번호가 달라요"}
              </div>
            )}
          </div>

          {/* 약관 */}
          <div className="mt-6 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm space-y-2">
            {/* 만 14세 */}
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={age14}
                  onChange={() => setAge14((v) => !v)}
                />
                만 14세 이상입니다 (필수)
              </label>
              <span className="text-xs text-neutral-500">가입 요건</span>
            </div>

            <div className="h-px bg-neutral-200" />

            {[
              { key: "tos" as const, label: "이용약관 동의 (필수)" },
              { key: "privacy" as const, label: "개인정보 처리방침 동의 (필수)" },
              { key: "marketing" as const, label: "마케팅 정보 수신 동의 (선택)" },
            ].map((t) => (
              <div
                key={t.key}
                className="flex items-center justify-between gap-3"
              >
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={terms[t.key]}
                    onChange={() =>
                      setTerms({ ...terms, [t.key]: !terms[t.key] })
                    }
                  />
                  {t.label}
                </label>

                <button
                  type="button"
                  onClick={() => setOpenTerms(t.key)}
                  className="text-xs text-neutral-700 underline hover:text-neutral-900"
                >
                  약관 보기
                </button>
              </div>
            ))}
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {errorMsg}
            </div>
          )}

          <button
            disabled={!canSubmit || loading}
            onClick={submit}
            className="mt-6 w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white disabled:opacity-40"
          >
            회원가입
          </button>

          {!age14 && (
            <div className="mt-3 text-xs text-neutral-500">
              ※ 만 14세 미만은 법정대리인 동의 확인 절차가 필요해서 현재 가입을
              제한했어요.
            </div>
          )}

          <div className="mt-4 text-center text-sm text-neutral-600">
            이미 계정이 있나요?{" "}
            <Link href="/login" className="underline">
              로그인
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
