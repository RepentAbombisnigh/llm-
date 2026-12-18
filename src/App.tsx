import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ListOrdered,
  SlidersHorizontal,
  Terminal,
  RefreshCw,
  Menu,
  X,
} from 'lucide-react';
import type { UsageSummary } from './types/usage';
import { OverviewView } from './components/OverviewView';
import { LogsView } from './components/LogsView';
import { SettingsView } from './components/SettingsView';
import { PlaygroundView } from './components/PlaygroundView';
import { formatKstDateTime } from './utils/format';

type TabKey = 'overview' | 'logs' | 'settings' | 'playground';

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  breadcrumb: string;
  icon: typeof LayoutDashboard;
}> = [
  { key: 'overview', label: '사용량 개요', breadcrumb: '대시보드 / 사용량 개요', icon: LayoutDashboard },
  { key: 'logs', label: '호출 기록', breadcrumb: '대시보드 / 호출 기록', icon: ListOrdered },
  { key: 'playground', label: 'API 호출 테스트', breadcrumb: '대시보드 / API 호출 테스트', icon: Terminal },
  { key: 'settings', label: '할당량 설정', breadcrumb: '대시보드 / 할당량 설정', icon: SlidersHorizontal },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logsRefreshToken, setLogsRefreshToken] = useState(0);

  const fetchSummary = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/usage/summary');
      if (!res.ok) throw new Error('사용량 요약을 불러오지 못했습니다.');
      const data = (await res.json()) as UsageSummary;
      setSummary(data);
      if (isManual) setLogsRefreshToken((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : '서버 연결에 실패했습니다.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSummary(false);
    const interval = window.setInterval(() => {
      void fetchSummary(false);
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [fetchSummary]);

  const handleSummaryUpdated = useCallback((next: UsageSummary) => {
    setSummary(next);
    setLogsRefreshToken((n) => n + 1);
  }, []);

  const currentNav = NAV_ITEMS.find((i) => i.key === activeTab) ?? NAV_ITEMS[0];

  const selectTab = (tab: TabKey) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="메뉴 닫기"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-[#0F172A]/40 lg:hidden"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-[#E2E8F0] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-6">
          <button
            type="button"
            onClick={() => selectTab('overview')}
            className="text-base font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            Gemini 모니터
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="메뉴 닫기"
            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="주 메뉴">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectTab(item.key)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E2E8F0] px-5 py-4 text-xs text-[#64748B]">
          <p className="font-medium text-[#334155]">현재 앱 기준 집계</p>
          <p className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
            {summary ? `갱신 ${formatKstDateTime(summary.updatedAt)}` : '불러오는 중'}
          </p>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-8 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="메뉴 열기"
              className="rounded-lg p-2 text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-sm font-semibold text-[#0F172A] whitespace-nowrap">
              {currentNav.breadcrumb}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void fetchSummary(true)}
            disabled={refreshing}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            새로고침
          </button>
        </header>

        {/* Viewport Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {loading ? (
            <div className="space-y-6">
              <div className="h-12 rounded-lg border border-[#E2E8F0] bg-white" />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="h-80 rounded-xl border border-[#E2E8F0] bg-white lg:col-span-5" />
                <div className="h-80 rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7" />
              </div>
              <div className="h-28 rounded-xl border border-[#E2E8F0] bg-white" />
            </div>
          ) : error || !summary ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center">
              <p className="text-sm font-medium text-[#DC2626]">
                {error ?? '데이터를 불러오지 못했습니다.'}
              </p>
              <button
                type="button"
                onClick={() => void fetchSummary(true)}
                className="mt-4 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                다시 불러오기
              </button>
            </div>
          ) : activeTab === 'overview' ? (
            <OverviewView summary={summary} onNavigate={selectTab} />
          ) : activeTab === 'logs' ? (
            <LogsView
              onNavigatePlayground={() => selectTab('playground')}
              refreshToken={logsRefreshToken}
            />
          ) : activeTab === 'playground' ? (
            <PlaygroundView
              summary={summary}
              onSummaryUpdated={handleSummaryUpdated}
              onNavigateOverview={() => selectTab('overview')}
            />
          ) : (
            <SettingsView summary={summary} onSummaryUpdated={handleSummaryUpdated} />
          )}
        </main>
      </div>
    </div>
  );
}
