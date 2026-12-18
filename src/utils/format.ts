import { SUPPORTED_MODELS } from '../types/usage';

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ko-KR').format(Math.round(value));
}

export function formatCompact(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(value >= 100_000 ? 0 : 1)}K`;
  }
  return String(Math.round(value));
}

export function formatDurationMs(ms: number): string {
  if (!ms || ms <= 0) return '-';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}초`;
  return `${Math.round(ms)}ms`;
}

export function formatKstDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatCountdown(targetIso: string, nowMs: number): string {
  const targetMs = new Date(targetIso).getTime();
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hours).padStart(2, '0')}시간 ${String(mins).padStart(2, '0')}분 ${String(secs).padStart(2, '0')}초`;
}

export function getModelLabel(modelId: string): string {
  const found = SUPPORTED_MODELS.find((m) => m.id === modelId);
  return found ? found.label : modelId;
}

export interface QuotaStatus {
  label: '여유' | '주의' | '임박';
  hex: string;
  textClass: string;
  barClass: string;
}

export function getQuotaStatus(usagePct: number, warningThresholdPct: number): QuotaStatus {
  if (usagePct >= 90) {
    return {
      label: '임박',
      hex: '#DC2626',
      textClass: 'text-[#DC2626]',
      barClass: 'bg-[#DC2626]',
    };
  }
  if (usagePct >= warningThresholdPct) {
    return {
      label: '주의',
      hex: '#D97706',
      textClass: 'text-[#D97706]',
      barClass: 'bg-[#D97706]',
    };
  }
  return {
    label: '여유',
    hex: '#16A34A',
    textClass: 'text-[#16A34A]',
    barClass: 'bg-[#16A34A]',
  };
}
