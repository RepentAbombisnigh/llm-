export type SupportedModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface ModelMeta {
  id: SupportedModel;
  label: string;
  description: string;
  defaultRpm: number;
  defaultRpd: number;
  defaultTpm: number;
  defaultDailyTokens: number;
}

export const SUPPORTED_MODELS: ModelMeta[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: '빠른 응답과 균형 잡힌 일반·게임 로직 조언',
    defaultRpm: 15,
    defaultRpd: 1500,
    defaultTpm: 250000,
    defaultDailyTokens: 1000000,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    description: '초저지연·고효율 간단한 질의 및 테스트 호출',
    defaultRpm: 30,
    defaultRpd: 3000,
    defaultTpm: 500000,
    defaultDailyTokens: 2000000,
  },
];

export interface QuotaLimits {
  tierName: 'free' | 'tier1' | 'custom';
  dailyRequestLimit: number;
  rpmLimit: number;
  dailyTokenLimit: number;
  monthlyRequestLimit: number;
  warningThresholdPct: number;
}

export interface ApiCallLog {
  id: string;
  timestamp: string;
  model: SupportedModel | string;
  endpoint: string;
  purpose: string;
  promptPreview: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  durationMs: number;
  status: 'success' | 'error';
  errorCode?: string;
  errorMessage?: string;
}

export interface HourlyBucket {
  label: string;
  isoHour: string;
  requests: number;
  errors: number;
  tokens: number;
}

export interface DailyBucket {
  label: string;
  dateKey: string;
  requests: number;
  errors: number;
  tokens: number;
}

export interface ModelBreakdown {
  model: string;
  requests: number;
  successCount: number;
  errorCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgDurationMs: number;
}

export interface UsageSummary {
  updatedAt: string;
  nextResetAt: string;
  limits: QuotaLimits;
  today: {
    requests: number;
    successCount: number;
    errorCount: number;
    rateLimitErrors: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    avgDurationMs: number;
    remainingRequests: number;
    remainingTokens: number;
    requestUsagePct: number;
    tokenUsagePct: number;
  };
  lastMinute: {
    requests: number;
    tokens: number;
    remainingRpm: number;
    rpmUsagePct: number;
  };
  month: {
    requests: number;
    tokens: number;
    remainingRequests: number;
    usagePct: number;
  };
  allTime: {
    requests: number;
    successRate: number;
    totalTokens: number;
    avgDurationMs: number;
  };
  hourly: HourlyBucket[];
  daily: DailyBucket[];
  byModel: ModelBreakdown[];
  recentLogs: ApiCallLog[];
}

export const TIER_PRESETS: Record<
  'free' | 'tier1',
  { label: string; description: string; limits: QuotaLimits }
> = {
  free: {
    label: '무료 등급 기본',
    description: '개인 실험 및 프로토타입 개발용 기준 한도',
    limits: {
      tierName: 'free',
      dailyRequestLimit: 1500,
      rpmLimit: 15,
      dailyTokenLimit: 1000000,
      monthlyRequestLimit: 30000,
      warningThresholdPct: 75,
    },
  },
  tier1: {
    label: '유료 Tier 1',
    description: '결제 계정이 연결된 소규모 서비스 기준 한도',
    limits: {
      tierName: 'tier1',
      dailyRequestLimit: 10000,
      rpmLimit: 150,
      dailyTokenLimit: 10000000,
      monthlyRequestLimit: 200000,
      warningThresholdPct: 80,
    },
  },
};
