import { useState } from 'react';
import { Send, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import {
  SUPPORTED_MODELS,
  type ApiCallLog,
  type SupportedModel,
  type UsageSummary,
} from '../types/usage';
import { formatDurationMs, formatNumber, getModelLabel } from '../utils/format';

interface PlaygroundViewProps {
  summary: UsageSummary;
  onSummaryUpdated: (next: UsageSummary) => void;
  onNavigateOverview: () => void;
}

const SAMPLE_PROMPTS = [
  {
    purpose: '게임 밸런스 점검',
    text: '로그라이크 덱빌딩 게임에서 초반 3개 층의 적 체력과 플레이어 딜량 비율을 어떻게 잡아야 지루하지 않고 긴장감이 유지될까요? 핵심 원칙 3가지만 간결하게 알려주세요.',
  },
  {
    purpose: '게임 코드 구조',
    text: '2D 액션 게임에서 플레이어 상태(대기, 이동, 점프, 공격, 피격)가 늘어날 때 if문 지옥을 피할 수 있는 간단한 상태 머신 구조를 설명해 주세요.',
  },
  {
    purpose: '최적화 조언',
    text: '웹 브라우저 캔버스(Canvas 2D) 기반 탄막 게임에서 총알이 300개 이상일 때 프레임 드롭을 줄이는 실전 최적화 체크리스트 4가지를 알려주세요.',
  },
];

export function PlaygroundView({
  summary,
  onSummaryUpdated,
  onNavigateOverview,
}: PlaygroundViewProps) {
  const [model, setModel] = useState<SupportedModel>('gemini-4-hydrogen');
  const [purpose, setPurpose] = useState('게임 개발 조언');
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [responseText, setResponseText] = useState<string | null>(null);
  const [lastLog, setLastLog] = useState<ApiCallLog | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setResponseText(null);
    setLastLog(null);

    try {
      const res = await fetch('/api/gemini/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          model,
          purpose: purpose.trim() || '게임 개발 조언',
        }),
      });
      const data = (await res.json()) as {
        outputText?: string;
        log?: ApiCallLog;
        summary?: UsageSummary;
        error?: string;
      };

      if (data.summary) {
        onSummaryUpdated(data.summary);
      }
      if (data.log) {
        setLastLog(data.log);
      }
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Gemini API 호출 중 오류가 발생했습니다.');
        return;
      }
      setResponseText(data.outputText ?? '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '네트워크 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Prompt composer */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">실제 Gemini API 호출 테스트</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              게임 개발 질문이나 코드 구조 고민을 입력해 호출하면 실제 사용량과 토큰 소모량이 대시보드에 바로 집계됩니다.
            </p>
          </div>
          <span className="shrink-0 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
            남음 {formatNumber(summary.today.remainingRequests)}건
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample.purpose}
              type="button"
              onClick={() => {
                setPurpose(sample.purpose);
                setPrompt(sample.text);
              }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:border-[#CBD5E1] hover:bg-white whitespace-nowrap"
            >
              {sample.purpose} 예시
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#334155]">호출 모델</span>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as SupportedModel)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              >
                {SUPPORTED_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#334155]">호출 용도 라벨</span>
              <input
                type="text"
                maxLength={60}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="예: 게임 개발 조언"
                className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#334155]">질문 또는 게임 코드 설명</span>
            <textarea
              rows={7}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="만들고 있는 게임의 장르, 엔진, 현재 막힌 부분이나 코드 구조를 자유롭게 적어 주세요."
              className="w-full resize-y rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-between gap-4 pt-1">
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {formatNumber(prompt.length)} / 8,000자
            </span>
            <button
              type="submit"
              disabled={submitting || !prompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {submitting ? '호출 중...' : 'Gemini 호출 실행'}
            </button>
          </div>
        </form>
      </section>

      {/* Response & Measured Usage Result */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 lg:col-span-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#0F172A]">응답 및 측정 결과</h2>
          <button
            type="button"
            onClick={onNavigateOverview}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
          >
            개요에서 보기
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {!lastLog && !submitting && !errorMsg && (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-[#334155]">호출 결과가 여기에 표시됩니다</p>
            <p className="mt-1 text-xs text-[#64748B]">
              실행 직후 입력·출력 토큰 수, 응답 시간, 모델 응답 전문이 기록됩니다.
            </p>
          </div>
        )}

        {submitting && (
          <div className="py-12 text-center text-xs text-[#64748B]">
            서버에서 {getModelLabel(model)} 모델을 호출하고 토큰 사용량을 집계하는 중입니다...
          </div>
        )}

        {lastLog && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 text-xs">
              {lastLog.status === 'success' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#16A34A]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  호출 성공 및 기록 완료
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626]">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  호출 오류 ({lastLog.errorCode ?? 'ERROR'})
                </span>
              )}
              <span className="font-mono text-[#475569] tabular-nums">
                {formatDurationMs(lastLog.durationMs)}
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-3 text-center">
              <div>
                <p className="text-[11px] text-[#64748B]">입력 토큰</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatNumber(lastLog.inputTokens)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">출력 토큰</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {formatNumber(lastLog.outputTokens)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#64748B]">총 토큰</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#2563EB] tabular-nums">
                  {formatNumber(lastLog.totalTokens)}
                </p>
              </div>
            </div>

            {errorMsg ? (
              <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs leading-relaxed text-[#B91C1C]">
                {errorMsg}
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed whitespace-pre-wrap text-[#1E293B]">
                {responseText}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
