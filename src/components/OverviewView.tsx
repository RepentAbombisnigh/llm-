import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, AlertCircle, SlidersHorizontal, Play } from 'lucide-react';
import type { UsageSummary } from '../types/usage';
import {
  formatCompact,
  formatCountdown,
  formatDurationMs,
  formatKstDateTime,
  formatNumber,
  getModelLabel,
  getQuotaStatus,
} from '../utils/format';

interface OverviewViewProps {
  summary: UsageSummary;
  onNavigate: (tab: 'overview' | 'logs' | 'settings' | 'playground') => void;
}

export function OverviewView({ summary, onNavigate }: OverviewViewProps) {
  const [chartRange, setChartRange] = useState<'hourly' | 'daily'>('hourly');
  const [chartMetric, setChartMetric] = useState<'requests' | 'tokens'>('requests');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const rpdStatus = getQuotaStatus(summary.today.requestUsagePct, summary.limits.warningThresholdPct);
  const tokenStatus = getQuotaStatus(summary.today.tokenUsagePct, summary.limits.warningThresholdPct);
  const rpmStatus = getQuotaStatus(summary.lastMinute.rpmUsagePct, summary.limits.warningThresholdPct);
  const monthStatus = getQuotaStatus(summary.month.usagePct, summary.limits.warningThresholdPct);

  const remainingRpdPct = Math.max(0, Math.round((100 - summary.today.requestUsagePct) * 10) / 10);

  const donutData = [
    { name: '사용한 호출', value: summary.today.requests, color: rpdStatus.hex === '#16A34A' ? '#2563EB' : rpdStatus.hex },
    { name: '남은 호출', value: Math.max(0, summary.today.remainingRequests), color: '#E2E8F0' },
  ];

  // Ensure ring renders visibly even when both are somehow 0
  const chartDonutData =
    donutData[0].value === 0 && donutData[1].value === 0
      ? [{ name: '남은 호출', value: 1, color: '#E2E8F0' }]
      : donutData;

  const seriesData = (chartRange === 'hourly' ? summary.hourly : summary.daily).map((item) => ({
    label: item.label,
    requests: item.requests,
    errors: item.errors,
    tokens: item.tokens,
  }));
  const totalSeriesSum = seriesData.reduce(
    (acc, item) => acc + (chartMetric === 'requests' ? item.requests : item.tokens),
    0,
  );

  const totalModelRequests = summary.byModel.reduce((acc, m) => acc + m.requests, 0);

  return (
    <div className="space-y-6">
      {/* Transparent measurement scope notice */}
      <div className="flex flex-col gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#475569] sm:flex-row sm:items-center sm:justify-between">
        <p className="leading-relaxed">
          이 대시보드는 현재 앱 서버를 통해 호출된 Gemini API 사용 기록을 집계하며, 남은 사용량은 설정된 할당량 한도 대비 계산됩니다.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="inline-flex shrink-0 items-center gap-1.5 self-start text-sm font-medium text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap sm:self-auto"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          할당량 기준 조정
        </button>
      </div>

      {/* Dominant Focal 2-Column Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Remaining Daily Calls Donut */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">남은 일일 호출량</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                한국 시간(KST) 자정 초기화 · 남은 시간{' '}
                <span className="font-mono tabular-nums text-[#334155]">
                  {formatCountdown(summary.nextResetAt, nowMs)}
                </span>
              </p>
            </div>
            <span className={`shrink-0 text-xs font-semibold ${rpdStatus.textClass}`}>
              상태: {rpdStatus.label}
            </span>
          </div>

          <div className="relative my-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartDonutData}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={92}
                  startAngle={90}
                  endAngle={-270}
                  dataKey="value"
                  stroke="none"
                  isAnimationActive={false}
                >
                  {chartDonutData.map((entry, idx) => (
                    <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    `${formatNumber(Number(val ?? 0))}건`,
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs font-medium text-[#64748B]">남은 비율</span>
              <span className="mt-0.5 font-mono text-3xl font-semibold tracking-tight text-[#0F172A] tabular-nums">
                {remainingRpdPct.toFixed(remainingRpdPct % 1 === 0 ? 0 : 1)}%
              </span>
              <span className="mt-1 font-mono text-xs text-[#475569] tabular-nums">
                {formatNumber(summary.today.remainingRequests)}건 남음
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-xs text-[#475569]">
            <span>
              오늘 사용{' '}
              <strong className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(summary.today.requests)}
              </strong>
              건
            </span>
            <span aria-hidden="true" className="text-[#CBD5E1]">/</span>
            <span>
              설정 한도{' '}
              <strong className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(summary.limits.dailyRequestLimit)}
              </strong>
              건
            </span>
          </div>
        </section>

        {/* Remaining Quota Progress Breakdown */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">세부 할당량 소진 현황</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                등급 기준:{' '}
                <span className="font-medium text-[#334155]">
                  {summary.limits.tierName === 'free'
                    ? '무료 등급 기본'
                    : summary.limits.tierName === 'tier1'
                      ? '유료 Tier 1'
                      : '사용자 직접 설정'}
                </span>{' '}
                · 주의 경고 임계값 {summary.limits.warningThresholdPct}%
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              API 호출 테스트
            </button>
          </div>

          <div className="mt-6 space-y-6">
            {/* RPM Meter */}
            <div>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#0F172A]">분당 호출량 (RPM)</span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span className={`text-xs font-medium ${rpmStatus.textClass}`}>
                    {rpmStatus.label}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#475569] tabular-nums">
                  {formatNumber(summary.lastMinute.requests)} / {formatNumber(summary.limits.rpmLimit)}건 (남음 {formatNumber(summary.lastMinute.remainingRpm)}건)
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${summary.lastMinute.requests > 0 ? rpmStatus.barClass : 'bg-transparent'}`}
                  style={{ width: `${Math.min(100, summary.lastMinute.rpmUsagePct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#64748B]">
                최근 60초 동안 집계된 요청 수 · 사용률{' '}
                <span className="font-mono tabular-nums">{summary.lastMinute.rpmUsagePct}%</span>
              </p>
            </div>

            {/* Daily Token Limit */}
            <div>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#0F172A]">일일 토큰 한도</span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span className={`text-xs font-medium ${tokenStatus.textClass}`}>
                    {tokenStatus.label}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#475569] tabular-nums">
                  {formatNumber(summary.today.totalTokens)} / {formatNumber(summary.limits.dailyTokenLimit)} (남음 {formatCompact(summary.today.remainingTokens)})
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${summary.today.totalTokens > 0 ? tokenStatus.barClass : 'bg-transparent'}`}
                  style={{ width: `${Math.min(100, summary.today.tokenUsagePct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#64748B]">
                입력 {formatNumber(summary.today.inputTokens)} · 출력 {formatNumber(summary.today.outputTokens)} 토큰 · 사용률{' '}
                <span className="font-mono tabular-nums">{summary.today.tokenUsagePct}%</span>
              </p>
            </div>

            {/* Monthly Request Limit */}
            <div>
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#0F172A]">월간 누적 호출 한도</span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span className={`text-xs font-medium ${monthStatus.textClass}`}>
                    {monthStatus.label}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#475569] tabular-nums">
                  {formatNumber(summary.month.requests)} / {formatNumber(summary.limits.monthlyRequestLimit)}건 (남음 {formatNumber(summary.month.remainingRequests)}건)
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${summary.month.requests > 0 ? monthStatus.barClass : 'bg-transparent'}`}
                  style={{ width: `${Math.min(100, summary.month.usagePct)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-[#64748B]">
                이번 달 누적 토큰 {formatNumber(summary.month.tokens)} · 사용률{' '}
                <span className="font-mono tabular-nums">{summary.month.usagePct}%</span>
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Full-width 4-column KPI strip separated by hairline dividers */}
      <section className="grid grid-cols-2 divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white md:grid-cols-4 md:divide-x md:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">오늘 총 호출</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {formatNumber(summary.today.requests)}
            <span className="ml-1 text-sm font-normal text-[#64748B]">건</span>
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            성공 {formatNumber(summary.today.successCount)} · 오류 {formatNumber(summary.today.errorCount)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">누적 성공률</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {summary.allTime.requests > 0 ? `${summary.allTime.successRate.toFixed(1)}%` : '-'}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            429 한도 초과 오늘 {formatNumber(summary.today.rateLimitErrors)}건
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">오늘 토큰 소비</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {formatCompact(summary.today.totalTokens)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            누적 총 {formatNumber(summary.allTime.totalTokens)} 토큰
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#64748B]">평균 응답 시간</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
            {formatDurationMs(summary.today.requests > 0 ? summary.today.avgDurationMs : summary.allTime.avgDurationMs)}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            전체 기록 {formatNumber(summary.allTime.requests)}건 기준
          </p>
        </div>
      </section>

      {/* Time-series chart + Model breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">사용량 추이</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {chartRange === 'hourly' ? '최근 24시간' : '최근 14일'} {chartMetric === 'requests' ? 'API 호출 건수' : '토큰 사용량'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setChartMetric('requests')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    chartMetric === 'requests'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  호출 수
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('tokens')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    chartMetric === 'tokens'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  토큰 수
                </button>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => setChartRange('hourly')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    chartRange === 'hourly'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  24시간
                </button>
                <button
                  type="button"
                  onClick={() => setChartRange('daily')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    chartRange === 'daily'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  14일
                </button>
              </div>
            </div>
          </div>

          <div className="relative mt-6 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={seriesData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  interval={chartRange === 'hourly' ? 3 : 1}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  tickFormatter={(v) => formatCompact(Number(v))}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  formatter={(value: unknown) => [
                    `${formatNumber(Number(value ?? 0))}${chartMetric === 'requests' ? '건' : ' 토큰'}`,
                    chartMetric === 'requests' ? '호출 수' : '토큰 수',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#0F172A',
                  }}
                />
                <Bar
                  dataKey={chartMetric}
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
            {totalSeriesSum === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <p className="rounded-lg border border-[#E2E8F0] bg-white/95 px-4 py-2 text-xs text-[#64748B]">
                  아직 이 기간에 기록된 API 호출이 없습니다.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Model Distribution */}
        <section className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-semibold text-[#0F172A]">모델별 사용 비중</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">누적 호출 건수 및 평균 응답 속도</p>

          {summary.byModel.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <p className="text-sm font-medium text-[#334155]">기록된 모델 호출이 없습니다</p>
              <p className="mt-1 max-w-xs text-xs text-[#64748B]">
                테스트 콘솔에서 게임 개발 질문을 보내면 모델별 비중이 실시간으로 표시됩니다.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('playground')}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
              >
                첫 API 호출 테스트하기
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {summary.byModel.map((m) => {
                const sharePct =
                  totalModelRequests > 0
                    ? Math.round((m.requests / totalModelRequests) * 1000) / 10
                    : 0;
                return (
                  <div key={m.model} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#0F172A]">
                        {getModelLabel(m.model)}
                      </span>
                      <span className="shrink-0 font-mono text-xs text-[#475569] tabular-nums">
                        {formatNumber(m.requests)}건 ({sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#0F172A]"
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                      <span>토큰 {formatCompact(m.totalTokens)}</span>
                      <span>평균 {formatDurationMs(m.avgDurationMs)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Logs Preview */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">최근 호출 기록</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">가장 최근에 실행된 최대 10건</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('logs')}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
          >
            전체 보기
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {summary.recentLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#334155]">아직 API 호출 기록이 없습니다</p>
            <p className="mt-1 text-xs text-[#64748B]">
              API 호출 테스트 메뉴에서 실제 Gemini 요청을 보내 호출량·토큰·남은 할당량을 바로 확인해 보세요.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              첫 API 호출 테스트하기
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 whitespace-nowrap">시각 (KST)</th>
                  <th className="px-4 py-3 whitespace-nowrap">모델</th>
                  <th className="px-4 py-3">요청 요약</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">토큰</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">응답 시간</th>
                  <th className="px-6 py-3 text-right whitespace-nowrap">결과</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {summary.recentLogs.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-[#F8FAFC]">
                    <td className="px-6 py-3 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {formatKstDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#0F172A] whitespace-nowrap">
                      {getModelLabel(log.model)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-[#334155]">
                      {log.promptPreview}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatNumber(log.totalTokens)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                      {formatDurationMs(log.durationMs)}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      {log.status === 'success' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          성공
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          오류{log.errorCode ? ` (${log.errorCode})` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
