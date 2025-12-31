// app/portfolio/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";

type SiteAdRow = {
  id: number;
  kind: "banner" | "copy" | "youtube" | "event";
  title: string | null;
  body: string | null;

  // ✅ DB 원본(스토리지 path)
  image_url: string | null;

  // ✅ API에서 내려주는 렌더용 signed url
  image_render_url?: string | null;

  video_url: string | null;
  link_url: string | null;
  is_active: boolean;
  sort_order: number;
  placement_slug: string | null;
  placement_slot: number | null;
  created_at: string;
  updated_at: string;
};

const PLACEMENT_SLUG = "portfolio";

// ✅ 슬롯 규칙(관리 페이지와 동일하게)
const SLOT_TOP_BANNER = 0;
const SLOT_BOTTOM_BANNER = 7;
const YT_SLOTS = [1, 2, 3, 4, 5, 6];

// ✅ 이메일을 DB로 관리하고 싶으면 kind="copy", placement_slot=8 사용
const SLOT_CONTACT_EMAIL = 8;
const DEFAULT_CONTACT_EMAIL = "playedit1114@naver.com";

// ✅ “주제(제목/설명)”을 카드 안 텍스트 시작점(초록바+간격)과 맞추기 위한 오프셋
const SECTION_TITLE_OFFSET = "pl-[16px]"; // 필요하면 12px/20px로만 조절

function parseYoutubeId(url: string) {
  const v = (url ?? "").trim();
  if (!v) return null;

  const short = v.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
  if (short?.[1]) return short[1];

  const watch = v.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
  if (watch?.[1]) return watch[1];

  const embed = v.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{6,})/);
  if (embed?.[1]) return embed[1];

  return null;
}

type OembedInfo = { title?: string; thumbnail_url?: string };

async function fetchYoutubeOembed(url: string): Promise<OembedInfo | null> {
  try {
    const u = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(u);
    const json = (await res.json().catch(() => null)) as any;
    if (!json) return null;
    return { title: json?.title, thumbnail_url: json?.thumbnail_url };
  } catch {
    return null;
  }
}

export default function PortfolioPage() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<SiteAdRow[]>([]);
  const [ytMeta, setYtMeta] = useState<Record<string, OembedInfo>>({});

  // ✅ 디자인 토큰(테두리 조금 더 선명하게)
  const border = "border border-white/20";
  const card = `rounded-3xl ${border} bg-white/[0.06]`;
  const inner = `rounded-2xl ${border} bg-black/30`;

  // ✅ 1) 서버 API에서 portfolio 로딩 (signed url 포함)
  useEffect(() => {
    let mounted = true;

    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/public/portfolio", { cache: "no-store" });
        const json = await res.json().catch(() => ({}));
        if (!mounted) return;

        if (!res.ok) {
          console.error("portfolio load error:", json?.error ?? "load failed");
          setRows([]);
          setLoading(false);
          return;
        }

        const items: SiteAdRow[] = json?.items ?? [];
        setRows(items);
        setLoading(false);
      } catch (e) {
        console.error("portfolio load error:", e);
        if (!mounted) return;
        setRows([]);
        setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const bySlot = useMemo(() => {
    const m: Record<number, SiteAdRow[]> = {};
    for (const r of rows) {
      const s = r.placement_slot ?? -1;
      if (s < 0) continue;
      m[s] = m[s] ?? [];
      m[s].push(r);
    }
    return m;
  }, [rows]);

  const topBannerRow = useMemo(() => {
    const list = bySlot[SLOT_TOP_BANNER] ?? [];
    return list.find((r) => r.kind === "banner") ?? null;
  }, [bySlot]);

  const bottomBannerRow = useMemo(() => {
    const list = bySlot[SLOT_BOTTOM_BANNER] ?? [];
    return list.find((r) => r.kind === "banner") ?? null;
  }, [bySlot]);

  const contactEmail = useMemo(() => {
    const list = bySlot[SLOT_CONTACT_EMAIL] ?? [];
    const copy = list.find((r) => r.kind === "copy") ?? null;
    const email = (copy?.body ?? "").trim();
    return email || DEFAULT_CONTACT_EMAIL;
  }, [bySlot]);

  const ytRows = useMemo(() => {
    const out: SiteAdRow[] = [];
    for (const s of YT_SLOTS) {
      const list = bySlot[s] ?? [];
      const item = list.find((r) => r.kind === "youtube") ?? null;
      if (item) out.push(item);
    }
    return out;
  }, [bySlot]);

  // 2) 유튜브 제목/썸네일 자동 (oEmbed)
  useEffect(() => {
    let mounted = true;

    (async () => {
      const targets = ytRows
        .map((r) => (r.video_url ?? "").trim())
        .filter(Boolean)
        .filter((u) => !ytMeta[u]);

      if (targets.length === 0) return;

      const next: Record<string, OembedInfo> = {};
      for (const u of targets) {
        const info = await fetchYoutubeOembed(u);
        if (info) next[u] = info;
      }

      if (!mounted) return;
      if (Object.keys(next).length) setYtMeta((prev) => ({ ...prev, ...next }));
    })();

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytRows.map((r) => r.video_url).join("|")]);

  // ✅ 여기서부터가 핵심: signed url 우선 사용
  const topBannerUrl = (topBannerRow?.image_render_url ?? "").trim();
  const bottomBannerUrl = (bottomBannerRow?.image_render_url ?? "").trim();

  // 메일 자동 작성
  const subject = "[플레이그라운드 편집 신청] ";
  const mailBody = [
    "닉네임: ",
    "연락처(디코 환영): ",
    "연락 받을 수 있는 시간: ",
    "간단한 신청 내용(원하는 편집 스타일/영상 길이/주기 등): ",
    "문의 사항(있으면): ",
  ].join("\n");

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-50">
      {/* ✅ 상단 “고정 헤더” 없음 */}
      <section className="mx-auto max-w-6xl px-4 pt-6">
        <div className={`relative overflow-hidden ${card}`}>
          {topBannerUrl ? (
            <img
              src={topBannerUrl}
              alt={topBannerRow?.title ?? "상단 배너"}
              className="h-[240px] w-full object-cover sm:h-[320px] md:h-[380px]"
            />
          ) : (
            <div className="h-[240px] w-full bg-white/5 sm:h-[320px] md:h-[380px]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/85 via-neutral-950/35 to-transparent" />

          {/* ✅ 브랜드 텍스트는 배너 위에만(스크롤 고정 없음) */}
          <div className="absolute left-6 top-6 sm:left-8 sm:top-8">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/10" />
              <div className="leading-tight">
                <div className="text-xs tracking-wide text-neutral-200/80">PLAYGROUND</div>
                <div className="text-sm font-semibold text-white">영상편집팀</div>
              </div>
            </div>
          </div>

          <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs text-white/85">
              안정적이고 전문적으로 맡기는 영상편집
            </div>

            <h1 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl md:text-4xl">
              편집은 맡기고, 콘텐츠에만 집중하세요
            </h1>

            <p className="mt-2 max-w-3xl text-sm text-neutral-200 sm:text-base">
              다양한 편집자 풀 + 영상 스타일 매칭 + 담당자 1차 검수 + 안전 정산/세금처리까지.
              <br />
              맡겼다가 “불편해지는 포인트”가 생기지 않도록 구조부터 정리해두었어요.
            </p>
          </div>

          {topBannerRow?.link_url ? (
            <a href={topBannerRow.link_url} className="absolute inset-0" aria-label="상단 배너 링크" />
          ) : null}
        </div>
      </section>

      {/* INTRO */}
      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className={`${card} p-6 sm:p-8`}>
          <div className="grid gap-6 md:grid-cols-2 md:items-start">
            <div>
              <h2 className="text-xl font-semibold sm:text-2xl">안녕하세요, 플레이그라운드입니다.</h2>
              <p className="mt-3 text-sm leading-relaxed text-neutral-200 sm:text-base">
                저희는 다양한 편집자와 계약하여 많은 영상을 제작하고 있어요.
                <br />
                적정 편집자 배정과 담당자 검수로, 퀄리티와 안정성을 같이 잡아요.
              </p>

              {/* ✅ “정렬 맞춘” 핵심 포인트 칩 */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {["편집자 공백 걱정 ↓", "영상 퀄리티 매칭", "1차 검수 포함", "안전 정산/세금처리"].map((t) => (
                  <div key={t} className={`flex items-center justify-center px-3 py-2 text-sm ${inner}`}>
                    {t}
                  </div>
                ))}
              </div>
            </div>

            <div className={`${inner} p-6`}>
              <div className="text-xs text-neutral-300/80">운영 방식</div>
              <div className="mt-2 text-base font-semibold">
                “담당자가 흐름을 잡고, 편집자는 작업에 집중합니다.”
              </div>

              <div className="mt-4 space-y-2 text-sm text-neutral-200">
                <div className="flex gap-2">
                  <span className="text-neutral-300/80">•</span>
                  <span>개인정보는 담당자가 관리해서 편집자에게 직접 공유되지 않게 해요.</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-neutral-300/80">•</span>
                  <span>단건/정기/변동 주기 모두 가능해서 필요한 만큼만 맡길 수 있어요.</span>
                </div>
                <div className="flex gap-2">
                  <span className="text-neutral-300/80">•</span>
                  <span>퀄리티 이슈는 담당자 1차 검수로 먼저 걸러요.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PORTFOLIO */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className={`${card} p-6 sm:p-8`}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold sm:text-2xl">플레이그라운드 편집자 포트폴리오</h2>
              <p className="mt-2 text-sm text-neutral-300">샘플 영상 6개를 확인해보세요.</p>
            </div>
          </div>

          {loading ? (
            <div className="mt-6 text-sm text-neutral-300">불러오는 중…</div>
          ) : ytRows.length === 0 ? (
            <div className="mt-6 text-sm text-neutral-300">등록된 영상이 없어요.</div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ytRows.map((r) => {
                const url = (r.video_url ?? "").trim();
                const videoId = parseYoutubeId(url);
                const meta = ytMeta[url];
                const title = meta?.title || r.title || "포트폴리오 영상";

                return (
                  <div key={r.id} className={`overflow-hidden rounded-2xl ${border} bg-black/30`}>
                    <div className="aspect-video w-full bg-black">
                      {videoId ? (
                        <iframe
                          className="h-full w-full"
                          src={`https://www.youtube.com/embed/${videoId}`}
                          title={title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-neutral-300">
                          유튜브 링크를 확인해 주세요.
                        </div>
                      )}
                    </div>

                    <div className="p-4">
                      <div className="text-sm font-semibold leading-snug">{title}</div>
                      <div className="mt-1 text-xs text-neutral-300/80">YouTube</div>

                      {r.link_url ? (
                        <a
                          href={r.link_url}
                          className="mt-3 inline-flex text-xs text-neutral-200/80 underline underline-offset-4 hover:text-white"
                        >
                          관련 링크
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ✅ BENEFITS */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className={`${card} p-6 sm:p-8`}>
          <div className={SECTION_TITLE_OFFSET}>
            <h2 className="text-xl font-semibold sm:text-2xl">플레이그라운드를 이용하면 좋은 점</h2>
            <p className="mt-2 text-sm text-neutral-300">
              직접 편집자를 구하거나 외주를 맡기는 것과 다른 차별점
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {[
              {
                q: "편집자 공백이 생길까 걱정되나요?",
                a: "여러 편집자가 계약되어, 갑작스러운 공백 없이 안정적으로 진행돼요.",
              },
              {
                q: "영상 종류/톤이 계속 바뀌나요?",
                a: "각 영상 성격에 맞는 편집자를 배정해서 톤이 흔들리지 않게 맞춰요.",
              },
              {
                q: "영상 주기가 정해져있지 않으신가요?",
                a: "정기 계약이 아니므로 원할때만 요청 가능해요.",
              },
              {
                q: "개인정보를 알려주고 싶지 않으신가요?",
                a: "편집자에게 개인정보가 직접 넘어가지 않도록 담당자가 안전하게 관리해요.",
              },
              {
                q: "작업물 검수가 어려우신가요?",
                a: "담당자가 1차로 논란 포인트, 맞춤법, 기본 완성도를 체크하고 전달해요.",
              },
              {
                q: "세금 처리 및 먹튀가 걱정 되시나요?",
                a: "편집자에게는 완료 후 페이 전달 / 세금 처리까지 안정적으로 진행해요.",
              },
            ].map((b, i) => (
              <div key={i} className={`${inner} p-6`}>
                <div className="flex items-start gap-2">
                  <div className="mt-1 h-5 w-1 shrink-0 rounded-full bg-emerald-400" />
                  <div>
                    <div className="text-sm font-semibold text-emerald-200">{b.q}</div>
                    <div className="mt-2 text-sm leading-relaxed text-neutral-200">{b.a}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ✅ FLOW */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className={`${card} p-6 sm:p-8`}>
          <div className={SECTION_TITLE_OFFSET}>
            <h2 className="text-xl font-semibold sm:text-2xl">작업 진행 방식</h2>
            <p className="mt-2 text-sm text-neutral-300">
              담당자가 방향을 잡아주고, 수정은 두 번에 걸쳐 깔끔하게 마무리해요.
            </p>
          </div>

          <ol className="mt-6 grid gap-4 md:grid-cols-2">
            {[
              { t: "담당자 통해서 안내 받기", d: "상담/이용 방법/요청사항/참고자료 확인" },
              { t: "편집자 배정 및 작업 시작", d: "콘텐츠 및 요청사항에 맞는 편집자 매칭 후 작업 진행" },
              { t: "1차 담당자 검수 → 수정", d: "논란 포인트, 맞춤법, 기본 완성도 체크 후 수정" },
              { t: "2차 크리에이터 확인 → 수정", d: "요청사항 반영 확인 및 최종 조율" },
              { t: "최종 완료", d: "완성본 전달" },
            ].map((s, idx) => (
              <li key={idx} className={`${inner} p-5`}>
                <div className="text-xs text-neutral-300/80">STEP {idx + 1}</div>

                <div className="mt-2 flex items-start gap-2">
                  <div className="mt-1 h-5 w-1 shrink-0 rounded-full bg-emerald-400" />
                  <div>
                    <div className="text-sm font-semibold text-emerald-200">{s.t}</div>
                    <div className="mt-1 text-sm text-neutral-200">{s.d}</div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* BOTTOM BANNER */}
      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className={`relative overflow-hidden ${card}`}>
          {bottomBannerUrl ? (
            <img
              src={bottomBannerUrl}
              alt={bottomBannerRow?.title ?? "하단 배너"}
              className="h-[180px] w-full object-cover sm:h-[220px]"
            />
          ) : (
            <div className="h-[180px] w-full bg-white/5 sm:h-[220px]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/70 via-transparent to-transparent" />

          {bottomBannerRow?.link_url ? (
            <a href={bottomBannerRow.link_url} className="absolute inset-0" aria-label="하단 배너 링크" />
          ) : null}
        </div>
      </section>

      {/* APPLY */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className={`rounded-3xl ${border} bg-gradient-to-b from-white/[0.06] to-black/40 p-6 sm:p-8`}>
          <h2 className="text-xl font-semibold sm:text-2xl">신청 방법</h2>
          <p className="mt-2 text-sm text-neutral-200">
            아래 이메일로 양식에 맞춰 연락 주시면, 빠른 시일 내로 담당자가 연락드릴 예정이에요.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className={`${inner} p-5`}>
              <div className="text-xs text-neutral-300/80">이메일</div>
              <div className="mt-1 text-lg font-semibold">{contactEmail}</div>

              <div className="mt-4">
                <a
                  className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2 text-sm font-semibold text-neutral-900 hover:opacity-90"
                  href={`mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
                    mailBody
                  )}`}
                >
                  양식 자동 채워서 메일 열기
                </a>
              </div>

              <div className="mt-3 text-xs text-neutral-300/80">
                * 제목에 <span className="text-white">[플레이그라운드 편집 신청]</span> 포함해 주세요.
              </div>
            </div>

            <div className={`${inner} p-5`}>
              <div className="text-xs text-neutral-300/80">메일 작성 양식</div>

              <div className="mt-3 text-sm text-neutral-200">
                <div className="font-semibold">제목</div>
                <div className={`mt-1 rounded-xl ${border} bg-black/30 p-3 text-sm`}>
                  {subject}(닉네임/채널명)
                </div>

                <div className="mt-4 font-semibold">내용</div>
                <pre className={`mt-1 whitespace-pre-wrap rounded-xl ${border} bg-black/30 p-3 text-sm text-neutral-100`}>
{`닉네임:
연락처(디코 환영):
연락 받을 수 있는 시간:
간단한 신청 내용 및 문의 사항:
기타:`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
