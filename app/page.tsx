// app/page.tsx
import Link from "next/link";
import HoverVideoPreview from "@/components/HoverVideoPreview";

type EventCard = {
  title: string;
  href: string;
  image: string;
};

const videos = [
  {
    title: "윈도우 때문에 치킨 못 먹은 소년...",
    channel: "김도팔",
    thumbnail: "/images/video-1.jpg",
    youtubeId: "IU2w8In3z0Y",
  },
  {
    title: "초보를 위한 세팅 가이드",
    channel: "Creator B",
    thumbnail: "/images/video-2.jpg",
    youtubeId: "M7lc1UVf-VE",
  },
  {
    title: "편집 꿀팁 10분 요약",
    channel: "Creator C",
    thumbnail: "/images/video-3.jpg",
    youtubeId: "ysz5S6PUM-U",
  },
  {
    title: "라이브 클립 베스트",
    channel: "Creator D",
    thumbnail: "/images/video-4.jpg",
    youtubeId: "aqz-KE-bpKQ",
  },
];

const events: EventCard[] = [
  { title: "12월 챌린지", href: "#", image: "/images/event-1.jpg" },
  { title: "콜라보 모집", href: "#", image: "/images/event-2.jpg" },
  { title: "제휴/광고", href: "#", image: "/images/event-3.jpg" },
  { title: "굿즈/스토어", href: "#", image: "/images/event-4.jpg" },
];

export default function Home() {
  return (
    <div className="space-y-10">
      {/* 1) Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <div
          className="h-[220px] w-full bg-neutral-200 md:h-[200px]"
          style={{
            backgroundImage: `url(/images/www.png)`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        />
        {/* 감성 그라데이션 오버레이 */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        <div className="absolute bottom-0 left-0 right-0 p-5 md:p-7">
          <div className="ml-auto max-w-2xl text-right">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs text-white backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              크리에이터 커뮤니티
            </div>

            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white md:text-4xl">
              playground
            </h1>

            <p className="mt-2 text-sm text-white/85 md:text-base">
              함께 만들고, 함께 성장하는 크리에이터들의 놀이터
            </p>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Link
                href="/boards/free"
                className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black hover:bg-white/90"
              >
                커뮤니티 둘러보기
              </Link>
              <Link
                href="/boards/jobs"
                className="rounded-lg bg-black/35 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/25 backdrop-blur hover:bg-black/45"
              >
                구인구직 바로가기
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2) Featured Videos (hover 2초 후 중앙 재생) */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-lg font-semibold">크리에이터 영상</div>
            <div className="mt-1 text-sm text-neutral-600">
              마우스를 올리면 2초 후 중앙에서 미리보기로 재생돼요
            </div>
          </div>
          <Link href="/creators" className="text-sm text-neutral-700 hover:underline">
            더 보기
          </Link>
        </div>

        <HoverVideoPreview items={videos} />
      </section>

      {/* 3) Event shortcuts (4 tiles) */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-lg font-semibold">이벤트 바로가기</div>
            <div className="mt-1 text-sm text-neutral-600">
              배너 이미지로 바로가기 영역을 만들 수 있어요
            </div>
          </div>
          <Link href="/events" className="text-sm text-neutral-700 hover:underline">
            전체 이벤트
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {events.map((e, idx) => (
            <Link
              key={idx}
              href={e.href}
              className="group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm"
            >
              <div
                className="h-[120px] w-full bg-neutral-200 md:h-[140px]"
                style={{
                  backgroundImage: `url(${e.image})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent opacity-90" />
              <div className="absolute bottom-0 left-0 right-0 p-3">
                <div className="text-sm font-semibold text-white group-hover:underline">
                  {e.title}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4) Jobs + quick access */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Jobs */}
        <div className="md:col-span-7">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-lg font-semibold">구인구직</div>
                <div className="mt-1 text-sm text-neutral-600">
                  편집자/썸네일러/PD/매니저 등 팀원을 찾아보세요
                </div>
              </div>
              <Link
                href="/boards/jobs"
                className="shrink-0 rounded-lg bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-800"
              >
                바로가기
              </Link>
            </div>

            {/* 최근 구인구직 목록(나중에 Supabase로 교체) */}
            <div className="mt-4 divide-y divide-neutral-100">
              {[
                "영상 편집자 구합니다 (단기)",
                "썸네일 디자이너 찾습니다",
                "스트리밍 매니저 모집",
              ].map((t, i) => (
                <Link
                  key={i}
                  href="/boards/jobs"
                  className="block rounded-lg px-2 py-3 -mx-2 hover:bg-neutral-50"
                >
                  <div className="truncate text-sm font-medium">{t}</div>
                  <div className="mt-1 text-xs text-neutral-500">
                    지역/원격 · 급여 협의 · 방금 전
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Quick shortcuts */}
        <div className="md:col-span-5">
          <div className="relative rounded-2xl border border-neutral-200 bg-white p-8.5 shadow-sm">
            <div className="absolute top-5 left-6 text-lg font-semibold">바로가기</div>
            <div className="absolute top-12 left-6 text-sm text-neutral-600">
              자주 쓰는 메뉴를 모아두면 좋아요
            </div>

            <div className="mt-13 grid grid-cols-[1fr_1.02fr] gap-3"> {/* 바로가기 사이즈변경 */}
              <Link
                href="/boards/notice"
                className="flex min-h-[20px] flex-col justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-4 hover:bg-neutral-100"
              >
                <div className="text-sm font-semibold">공지</div>
                <div className="mt-1 text-xs text-neutral-600">업데이트/안내</div>
              </Link>

              <Link
                href="/boards/free"
                className="flex min-h-[20px] flex-col justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-4 hover:bg-neutral-100"
              >
                <div className="text-sm font-semibold">자유게시판</div>
                <div className="mt-1 text-xs text-neutral-600">잡담/소통</div>
              </Link>

              <Link
                href="/boards/collab"
                className="flex min-h-[20px] flex-col justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-4 hover:bg-neutral-100"
              >
                <div className="text-sm font-semibold">콜라보</div>
                <div className="mt-1 text-xs text-neutral-600">함께 작업</div>
              </Link>

              <Link
                href="/boards/qna"
                className="flex min-h-[20px] flex-col justify-center rounded-xl border border-neutral-200 bg-neutral-50 p-4 hover:bg-neutral-100"
              >
                <div className="text-sm font-semibold">질문/답변</div>
                <div className="mt-1 text-xs text-neutral-600">장비/편집/세팅</div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5) Latest posts + boards shortcut */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Latest posts */}
        <div className="md:col-span-8">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-lg font-semibold">전체글 목록</div>
                <div className="mt-1 text-sm text-neutral-600">
                  전체 게시판의 최신 글을 모아서 보여줘요
                </div>
              </div>
              <Link href="/posts" className="text-sm text-neutral-700 hover:underline">
                더 보기
              </Link>
            </div>

            <div className="mt-4 divide-y divide-neutral-100">
              {[
                { board: "자유", title: "오늘 촬영 장비 뭐 쓰세요?", meta: "댓글 8 · 1시간 전" },
                { board: "질문", title: "프리미어 색보정 추천 LUT?", meta: "댓글 3 · 2시간 전" },
                { board: "콜라보", title: "GTA5 같이 하실 분!", meta: "댓글 12 · 3시간 전" },
                { board: "구인", title: "썸네일 외주 구해요", meta: "댓글 1 · 5시간 전" },
              ].map((p, i) => (
                <Link
                  key={i}
                  href="/posts"
                  className="block rounded-lg px-2 py-3 -mx-2 hover:bg-neutral-50"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-neutral-100 px-2 py-1 text-[11px] text-neutral-700">
                      {p.board}
                    </span>
                    <div className="min-w-0 truncate text-sm font-medium">{p.title}</div>
                  </div>
                  <div className="mt-1 text-xs text-neutral-500">{p.meta}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Boards list shortcut box */}
        <div className="md:col-span-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-7 shadow-sm">
            <div className="text-lg font-semibold">게시판 바로가기</div>
            <div className="mt-1 text-sm text-neutral-600">
              자주 가는 게시판을 빠르게 이동해요
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {[
                { label: "공지", href: "/boards/notice" },
                { label: "자유게시판", href: "/boards/free" },
                { label: "구인구직", href: "/boards/jobs" },
                { label: "콜라보", href: "/boards/collab" },
                { label: "질문/답변", href: "/boards/qna" },
              ].map((b, i) => (
                <Link
                  key={i}
                  href={b.href}
                  className="rounded-xl border border-neutral-200 px-4 py-3 text-sm hover:bg-neutral-50"
                >
                  {b.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="h-4" />
    </div>
  );
}
