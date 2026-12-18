import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Play,
  Search,
} from 'lucide-react';
import { SUPPORTED_MODELS, type ApiCallLog } from '../types/usage';
import {
  formatDurationMs,
  formatKstDateTime,
  formatNumber,
  getModelLabel,
} from '../utils/format';

interface LogsViewProps {
  onNavigatePlayground: () => void;
  refreshToken: number;
}

export function LogsView({ onNavigatePlayground, refreshToken }: LogsViewProps) {
  const [logs, setLogs] = useState<ApiCallLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  const [modelFilter, setModelFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (modelFilter !== 'all') params.set('model', modelFilter);
      params.set('limit', '300');

      const res = await fetch(`/api/usage/logs?${params.toString()}`);
      if (!res.ok) throw new Error('호출 기록을 불러오지 못했습니다.');
      const data = (await res.json()) as { total: number; logs: ApiCallLog[] };
      setLogs(data.logs);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, modelFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLogs();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadLogs, refreshToken]);

  const handleExportCsv = () => {
    const headers = [
      '시각(ISO)',
      '모델',
      '엔드포인트',
      '용도',
      '요청 요약',
      '입력 토큰',
      '출력 토큰',
      '총 토큰',
      '응답 시간(ms)',
      '결과',
      '오류 코드',
      '오류 메시지',
    ];
    const escapeCell = (val: string | number | undefined) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = logs.map((l) =>
      [
        l.timestamp,
        l.model,
        l.endpoint,
        l.purpose,
        l.promptPreview,
        l.inputTokens,
        l.outputTokens,
        l.totalTokens,
        l.durationMs,
        l.status === 'success' ? '성공' : '오류',
        l.errorCode ?? '',
        l.errorMessage ?? '',
      ]
        .map(escapeCell)
        .join(','),
    );
    const csv = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-api-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="질문, 용도, 오류 내용 검색"
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-9 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1 self-start">
            {(['all', 'success', 'error'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {status === 'all' ? '전체' : status === 'success' ? '성공' : '오류'}
              </button>
            ))}
          </div>

          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            aria-label="모델 필터"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#2563EB] focus:outline-none self-start"
          >
            <option value="all">모든 모델</option>
            {SUPPORTED_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <span className="font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
            총 {formatNumber(total)}건
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={logs.length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            CSV 내려받기
          </button>
        </div>
      </section>

      {/* Log Table */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        {error ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#DC2626]">{error}</p>
            <button
              type="button"
              onClick={() => void loadLogs()}
              className="mt-3 rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
            >
              다시 시도
            </button>
          </div>
        ) : loading ? (
          <div className="divide-y divide-[#E2E8F0]">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-4 px-6 py-3.5">
                <div className="h-3.5 w-28 rounded bg-[#F1F5F9]" />
                <div className="h-3.5 w-28 rounded bg-[#F1F5F9]" />
                <div className="h-3.5 flex-1 rounded bg-[#F1F5F9]" />
                <div className="h-3.5 w-16 rounded bg-[#F1F5F9]" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm font-medium text-[#334155]">
              {query || statusFilter !== 'all' || modelFilter !== 'all'
                ? '조건에 맞는 호출 기록이 없습니다'
                : '저장된 API 호출 기록이 아직 없습니다'}
            </p>
            <p className="mt-1 max-w-md text-xs text-[#64748B]">
              {query || statusFilter !== 'all' || modelFilter !== 'all'
                ? '검색어나 필터 조건을 조정해 다시 확인해 주세요.'
                : 'API 호출 테스트에서 Gemini 모델을 호출하면 요청 내역, 토큰 소모량, 응답 시간이 이곳에 자동으로 누적됩니다.'}
            </p>
            {!(query || statusFilter !== 'all' || modelFilter !== 'all') && (
              <button
                type="button"
                onClick={onNavigatePlayground}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B]"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                첫 API 호출 테스트하기
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <tr>
                  <th className="px-6 py-3 whitespace-nowrap">시각 (KST)</th>
                  <th className="px-4 py-3 whitespace-nowrap">모델</th>
                  <th className="px-4 py-3 whitespace-nowrap">용도</th>
                  <th className="px-4 py-3">요청 요약</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">입력</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">출력</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">응답 시간</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">결과</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">상세</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.map((log) => {
                  const isOpen = expandedId === log.id;
                  return (
                    <Fragment key={log.id}>
                      <tr className="transition-colors hover:bg-[#F8FAFC]">
                        <td className="px-6 py-3 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                          {formatKstDateTime(log.timestamp)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#0F172A] whitespace-nowrap">
                          {getModelLabel(log.model)}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                          {log.purpose}
                        </td>
                        <td className="max-w-xs truncate px-4 py-3 text-xs text-[#334155]">
                          {log.promptPreview}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                          {formatNumber(log.inputTokens)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#0F172A] tabular-nums whitespace-nowrap">
                          {formatNumber(log.outputTokens)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                          {formatDurationMs(log.durationMs)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {log.status === 'success' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#16A34A]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              성공
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              오류
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : log.id)}
                            className="inline-flex items-center justify-center rounded-md p-1 text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
                            aria-label={isOpen ? '상세 접기' : '상세 보기'}
                          >
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={9} className="px-6 py-4 text-xs text-[#334155]">
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                              <div>
                                <p className="font-semibold text-[#0F172A]">요청 내용 미리보기</p>
                                <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed text-[#475569]">
                                  {log.promptPreview}
                                </p>
                              </div>
                              <div className="space-y-1.5">
                                <p className="font-semibold text-[#0F172A]">메타데이터</p>
                                <p className="font-mono text-[#475569] tabular-nums">
                                  엔드포인트: {log.endpoint} · 총 토큰: {formatNumber(log.totalTokens)}
                                </p>
                                {log.status === 'error' && (
                                  <p className="text-[#DC2626]">
                                    오류 ({log.errorCode ?? 'ERROR'}): {log.errorMessage}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
