// app/info/page.tsx
export default function InfoPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 space-y-12">
      {/* 타이틀 */}
      <section className="text-center space-y-3">
        <h1 className="text-3xl font-bold text-neutral-900">
          플레이그라운드 소개
        </h1>
        <p className="text-neutral-600">
          크리에이터를 위한 공간, 그리고 놀이터
        </p>
      </section>

      {/* 플레이그라운드란 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-xl font-semibold text-neutral-900">
          플레이그라운드란?
        </h2>
        <p className="text-neutral-700 leading-relaxed">
          플레이그라운드는 콘텐츠를 생산하는 크리에이터 분들의 공간,
          <br />
          크리에이터의 놀이터입니다.
        </p>
        <p className="text-neutral-700 leading-relaxed">
          유튜브 채널 운영 대행, 광고 대행, 편집자 중계, 매니지먼트, 컨설팅 등
          <br />
          다양한 활동을 통해 성장을 목표로 하고 있습니다.
        </p>
      </section>

      {/* 할 수 있는 활동 */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="text-xl font-semibold text-neutral-900">
          플레이그라운드에서 할 수 있는 활동
        </h2>
        <p className="text-neutral-700 leading-relaxed">
          플레이그라운드에서는 크리에이터 분들의 생각과 활동을 공유하고
          서로 협력할 수 있는 공간을 마련하였습니다.
        </p>

        <div className="flex flex-wrap gap-2 pt-2">
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700">
            # 커뮤니티
          </span>
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700">
            # 구인구직
          </span>
          <span className="rounded-full bg-neutral-100 px-3 py-1 text-sm text-neutral-700">
            # 배너 홍보
          </span>
        </div>
      </section>

      {/* 방향성 */}
      <section className="space-y-6">
        <h2 className="text-2xl font-semibold text-neutral-900 text-center">
          플레이그라운드의 방향성
        </h2>

        <div className="grid gap-6 md:grid-cols-2">
          {/* 방향성 1 */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-3">
            <h3 className="text-lg font-semibold text-neutral-900">
              1. 공식 편집자 운영
            </h3>
            <p className="text-neutral-700 leading-relaxed">
              플레이그라운드 공식 편집자를 자체적으로 구인하여
              크리에이터분들과 공식 편집자의 구인구직을 중계합니다.
            </p>
            <p className="text-neutral-700 leading-relaxed">
              구인구직 과정에서 발생할 수 있는 문제를 플레이그라운드가
              방지하고, 퀄리티 높은 구인구직 활동을 지원할 계획입니다.
            </p>
          </div>

          {/* 방향성 2 */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm space-y-3">
            <h3 className="text-lg font-semibold text-neutral-900">
              2. 크리에이터 매니지먼트 운영
            </h3>
            <p className="text-neutral-700 leading-relaxed">
              플레이그라운드의 최종 목적지입니다.
            </p>
            <p className="text-neutral-700 leading-relaxed">
              공식 편집자, 마케팅 방식, 자본 등을 활용하여
              크리에이터에게 투자 및 매니지먼트 활동을 진행할 계획입니다.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
