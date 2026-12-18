import { useState } from 'react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { TIER_PRESETS, type QuotaLimits, type UsageSummary } from '../types/usage';
import { formatNumber } from '../utils/format';

interface SettingsViewProps {
  summary: UsageSummary;
  onSummaryUpdated: (next: UsageSummary) => void;
}

export function SettingsView({ summary, onSummaryUpdated }: SettingsViewProps) {
  const [form, setForm] = useState<QuotaLimits>(() => ({ ...summary.limits }));
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);

  const applyPreset = (tierKey: 'free' | 'tier1') => {
    setForm({ ...TIER_PRESETS[tierKey].limits });
    setSavedNotice(false);
    setError(null);
  };

  const updateField = (key: keyof QuotaLimits, raw: string) => {
    const parsed = Number(raw);
    setForm((prev) => ({
      ...prev,
      tierName: 'custom',
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
    setSavedNotice(false);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch('/api/usage/limits', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('설정을 저장하지 못했습니다.');
      const next = (await res.json()) as UsageSummary;
      onSummaryUpdated(next);
      setForm({ ...next.limits });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearLogs = async () => {
    setClearing(true);
    setError(null);
    setClearedNotice(false);
    try {
      const res = await fetch('/api/usage/logs', { method: 'DELETE' });
      if (!res.ok) throw new Error('호출 기록을 초기화하지 못했습니다.');
      const next = (await res.json()) as UsageSummary;
      onSummaryUpdated(next);
      setConfirmClear(false);
      setClearedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '초기화 중 오류가 발생했습니다.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Tier Preset Section */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#0F172A]">기준 할당량 프리셋</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          본인 계정의 Gemini API 등급에 맞춰 기준 한도를 선택하세요. 선택한 값은 아래 세부 항목에 바로 반영됩니다.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(['free', 'tier1'] as const).map((tierKey) => {
            const preset = TIER_PRESETS[tierKey];
            const isSelected = form.tierName === tierKey;
            return (
              <button
                key={tierKey}
                type="button"
                onClick={() => applyPreset(tierKey)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  isSelected
                    ? 'border-[#2563EB] bg-[#EFF6FF]'
                    : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0F172A]">{preset.label}</span>
                  {isSelected && <Check className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">{preset.description}</p>
                <p className="mt-3 font-mono text-xs text-[#334155] tabular-nums">
                  일 {formatNumber(preset.limits.dailyRequestLimit)}건 · 분당 {formatNumber(preset.limits.rpmLimit)}건 · 일 {formatNumber(preset.limits.dailyTokenLimit)} 토큰
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Detailed Limit Form */}
      <form onSubmit={handleSave} className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h2 className="text-base font-semibold text-[#0F172A]">세부 한도 및 알림 기준</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          남은 사용량 퍼센트와 상태 표시(여유 · 주의 · 임박)는 아래 기준값을 바탕으로 계산됩니다.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#334155]">일일 호출 한도 (RPD)</span>
            <input
              type="number"
              min={1}
              max={10000000}
              value={form.dailyRequestLimit}
              onChange={(e) => updateField('dailyRequestLimit', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#334155]">분당 호출 한도 (RPM)</span>
            <input
              type="number"
              min={1}
              max={100000}
              value={form.rpmLimit}
              onChange={(e) => updateField('rpmLimit', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#334155]">일일 토큰 한도 (입력 + 출력)</span>
            <input
              type="number"
              min={1000}
              max={1000000000}
              step={1000}
              value={form.dailyTokenLimit}
              onChange={(e) => updateField('dailyTokenLimit', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#334155]">월간 호출 한도</span>
            <input
              type="number"
              min={1}
              max={100000000}
              value={form.monthlyRequestLimit}
              onChange={(e) => updateField('monthlyRequestLimit', e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-medium text-[#334155]">
              주의 상태 전환 기준 (%) — 현재{' '}
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {form.warningThresholdPct}%
              </span>
              이상 사용 시 '주의', 90% 이상 사용 시 '임박'으로 표시됩니다.
            </span>
            <input
              type="range"
              min={10}
              max={89}
              value={Math.min(89, Math.max(10, form.warningThresholdPct))}
              onChange={(e) => updateField('warningThresholdPct', e.target.value)}
              className="w-full accent-[#2563EB]"
            />
          </label>
        </div>

        {error && <p className="mt-4 text-xs font-medium text-[#DC2626]">{error}</p>}
        {savedNotice && (
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A]">
            <Check className="h-4 w-4" aria-hidden="true" />
            할당량 설정이 저장되었고 대시보드 지표가 갱신되었습니다.
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={() => {
              setForm({ ...summary.limits });
              setSavedNotice(false);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            되돌리기
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50"
          >
            {saving ? '저장 중...' : '설정 저장'}
          </button>
        </div>
      </form>

      {/* Log Reset Section */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">누적 호출 기록 초기화</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              저장된 호출 기록({formatNumber(summary.allTime.requests)}건)을 삭제합니다. 설정한 할당량 기준값은 유지됩니다.
            </p>
            {clearedNotice && (
              <p className="mt-2 text-xs font-medium text-[#16A34A]">
                호출 기록이 초기화되었습니다.
              </p>
            )}
          </div>

          {!confirmClear ? (
            <button
              type="button"
              disabled={summary.allTime.requests === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-4 py-2 text-xs font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              기록 초기화
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] whitespace-nowrap"
              >
                취소
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearLogs()}
                className="rounded-lg bg-[#DC2626] px-3 py-2 text-xs font-medium text-white hover:bg-[#B91C1C] disabled:opacity-50 whitespace-nowrap"
              >
                {clearing ? '삭제 중...' : '전체 삭제 확인'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
