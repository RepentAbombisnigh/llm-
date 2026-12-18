import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

type SupportedModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

interface QuotaLimits {
  tierName: 'free' | 'tier1' | 'custom';
  dailyRequestLimit: number;
  rpmLimit: number;
  dailyTokenLimit: number;
  monthlyRequestLimit: number;
  warningThresholdPct: number;
}

interface ApiCallLog {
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

interface LedgerData {
  limits: QuotaLimits;
  logs: ApiCallLog[];
}

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEDGER_FILE = path.join(DATA_DIR, 'api-usage.json');
const MAX_STORED_LOGS = 2000;

const ALLOWED_MODELS: Set<string> = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

const DEFAULT_LIMITS: QuotaLimits = {
  tierName: 'free',
  dailyRequestLimit: 1500,
  rpmLimit: 15,
  dailyTokenLimit: 1000000,
  monthlyRequestLimit: 30000,
  warningThresholdPct: 75,
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sanitizeLimits(input: Partial<QuotaLimits>): QuotaLimits {
  const clampInt = (val: unknown, fallback: number, min: number, max: number): number => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  };

  const tierRaw = input.tierName;
  const tierName: QuotaLimits['tierName'] =
    tierRaw === 'free' || tierRaw === 'tier1' || tierRaw === 'custom'
      ? tierRaw
      : 'custom';

  return {
    tierName,
    dailyRequestLimit: clampInt(input.dailyRequestLimit, DEFAULT_LIMITS.dailyRequestLimit, 1, 10000000),
    rpmLimit: clampInt(input.rpmLimit, DEFAULT_LIMITS.rpmLimit, 1, 100000),
    dailyTokenLimit: clampInt(input.dailyTokenLimit, DEFAULT_LIMITS.dailyTokenLimit, 1000, 1000000000),
    monthlyRequestLimit: clampInt(input.monthlyRequestLimit, DEFAULT_LIMITS.monthlyRequestLimit, 1, 100000000),
    warningThresholdPct: clampInt(input.warningThresholdPct, DEFAULT_LIMITS.warningThresholdPct, 10, 99),
  };
}

function readLedger(): LedgerData {
  ensureDataDir();
  if (!fs.existsSync(LEDGER_FILE)) {
    return { limits: { ...DEFAULT_LIMITS }, logs: [] };
  }
  try {
    const raw = fs.readFileSync(LEDGER_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<LedgerData>;
    return {
      limits: sanitizeLimits(parsed.limits ?? {}),
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return { limits: { ...DEFAULT_LIMITS }, logs: [] };
  }
}

function writeLedger(data: LedgerData): void {
  ensureDataDir();
  const trimmed: LedgerData = {
    limits: data.limits,
    logs: data.logs.slice(0, MAX_STORED_LOGS),
  };
  const tmpFile = `${LEDGER_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(trimmed, null, 2), 'utf-8');
  fs.renameSync(tmpFile, LEDGER_FILE);
}

function appendLog(log: ApiCallLog): LedgerData {
  const data = readLedger();
  data.logs.unshift(log);
  writeLedger(data);
  return data;
}

function getDateKey(date: Date): string {
  // Format as YYYY-MM-DD in Asia/Seoul for consistent Korean daily quota reset
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

function getNextMidnightKstIso(now: Date): string {
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + kstOffsetMs);
  const nextMidnightKst = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return new Date(nextMidnightKst - kstOffsetMs).toISOString();
}

function getMonthKey(date: Date): string {
  return getDateKey(date).slice(0, 7);
}

function getHourKey(date: Date): string {
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const kstDate = new Date(date.getTime() + kstOffsetMs);
  const y = kstDate.getUTCFullYear();
  const m = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kstDate.getUTCDate()).padStart(2, '0');
  const h = String(kstDate.getUTCHours()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}`;
}

function roundPct(used: number, limit: number): number {
  if (limit <= 0) return 0;
  return Math.min(100, Math.round((used / limit) * 1000) / 10);
}

function buildSummary(data: LedgerData) {
  const now = new Date();
  const nowMs = now.getTime();
  const todayKey = getDateKey(now);
  const monthKey = getMonthKey(now);
  const oneMinuteAgoMs = nowMs - 60_000;

  let todayRequests = 0;
  let todaySuccess = 0;
  let todayError = 0;
  let todayRateLimitErrors = 0;
  let todayInputTokens = 0;
  let todayOutputTokens = 0;
  let todayTotalTokens = 0;
  let todayDurationSum = 0;

  let minuteRequests = 0;
  let minuteTokens = 0;

  let monthRequests = 0;
  let monthTokens = 0;

  let allSuccess = 0;
  let allTotalTokens = 0;
  let allDurationSum = 0;

  const modelMap = new Map<
    string,
    {
      model: string;
      requests: number;
      successCount: number;
      errorCount: number;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      durationSum: number;
    }
  >();

  // Prepare 24 hourly buckets (oldest -> newest)
  const hourlyBuckets: Array<{
    label: string;
    isoHour: string;
    requests: number;
    errors: number;
    tokens: number;
  }> = [];
  const hourlyIndex = new Map<string, number>();

  for (let i = 23; i >= 0; i -= 1) {
    const dt = new Date(nowMs - i * 3600_000);
    const key = getHourKey(dt);
    const hourLabel = `${key.slice(11, 13)}시`;
    hourlyIndex.set(key, hourlyBuckets.length);
    hourlyBuckets.push({
      label: hourLabel,
      isoHour: key,
      requests: 0,
      errors: 0,
      tokens: 0,
    });
  }

  // Prepare 14 daily buckets (oldest -> newest)
  const dailyBuckets: Array<{
    label: string;
    dateKey: string;
    requests: number;
    errors: number;
    tokens: number;
  }> = [];
  const dailyIndex = new Map<string, number>();

  for (let i = 13; i >= 0; i -= 1) {
    const dt = new Date(nowMs - i * 86_400_000);
    const key = getDateKey(dt);
    const label = `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}`;
    dailyIndex.set(key, dailyBuckets.length);
    dailyBuckets.push({
      label,
      dateKey: key,
      requests: 0,
      errors: 0,
      tokens: 0,
    });
  }

  for (const log of data.logs) {
    const dt = new Date(log.timestamp);
    const tsMs = dt.getTime();
    if (!Number.isFinite(tsMs)) continue;

    const dateKey = getDateKey(dt);
    const logMonthKey = dateKey.slice(0, 7);
    const hourKey = getHourKey(dt);

    if (log.status === 'success') allSuccess += 1;
    allTotalTokens += log.totalTokens;
    allDurationSum += log.durationMs;

    if (dateKey === todayKey) {
      todayRequests += 1;
      if (log.status === 'success') todaySuccess += 1;
      if (log.status === 'error') {
        todayError += 1;
        if (log.errorCode === '429' || log.errorCode === 'RESOURCE_EXHAUSTED') {
          todayRateLimitErrors += 1;
        }
      }
      todayInputTokens += log.inputTokens;
      todayOutputTokens += log.outputTokens;
      todayTotalTokens += log.totalTokens;
      todayDurationSum += log.durationMs;
    }

    if (tsMs >= oneMinuteAgoMs) {
      minuteRequests += 1;
      minuteTokens += log.totalTokens;
    }

    if (logMonthKey === monthKey) {
      monthRequests += 1;
      monthTokens += log.totalTokens;
    }

    const hIdx = hourlyIndex.get(hourKey);
    if (hIdx !== undefined) {
      const bucket = hourlyBuckets[hIdx];
      bucket.requests += 1;
      if (log.status === 'error') bucket.errors += 1;
      bucket.tokens += log.totalTokens;
    }

    const dIdx = dailyIndex.get(dateKey);
    if (dIdx !== undefined) {
      const bucket = dailyBuckets[dIdx];
      bucket.requests += 1;
      if (log.status === 'error') bucket.errors += 1;
      bucket.tokens += log.totalTokens;
    }

    const existing = modelMap.get(log.model) ?? {
      model: log.model,
      requests: 0,
      successCount: 0,
      errorCount: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      durationSum: 0,
    };
    existing.requests += 1;
    if (log.status === 'success') existing.successCount += 1;
    else existing.errorCount += 1;
    existing.inputTokens += log.inputTokens;
    existing.outputTokens += log.outputTokens;
    existing.totalTokens += log.totalTokens;
    existing.durationSum += log.durationMs;
    modelMap.set(log.model, existing);
  }

  const limits = data.limits;
  const byModel = Array.from(modelMap.values())
    .map((m) => ({
      model: m.model,
      requests: m.requests,
      successCount: m.successCount,
      errorCount: m.errorCount,
      inputTokens: m.inputTokens,
      outputTokens: m.outputTokens,
      totalTokens: m.totalTokens,
      avgDurationMs: m.requests > 0 ? Math.round(m.durationSum / m.requests) : 0,
    }))
    .sort((a, b) => b.requests - a.requests);

  return {
    updatedAt: now.toISOString(),
    nextResetAt: getNextMidnightKstIso(now),
    limits,
    today: {
      requests: todayRequests,
      successCount: todaySuccess,
      errorCount: todayError,
      rateLimitErrors: todayRateLimitErrors,
      inputTokens: todayInputTokens,
      outputTokens: todayOutputTokens,
      totalTokens: todayTotalTokens,
      avgDurationMs: todayRequests > 0 ? Math.round(todayDurationSum / todayRequests) : 0,
      remainingRequests: Math.max(0, limits.dailyRequestLimit - todayRequests),
      remainingTokens: Math.max(0, limits.dailyTokenLimit - todayTotalTokens),
      requestUsagePct: roundPct(todayRequests, limits.dailyRequestLimit),
      tokenUsagePct: roundPct(todayTotalTokens, limits.dailyTokenLimit),
    },
    lastMinute: {
      requests: minuteRequests,
      tokens: minuteTokens,
      remainingRpm: Math.max(0, limits.rpmLimit - minuteRequests),
      rpmUsagePct: roundPct(minuteRequests, limits.rpmLimit),
    },
    month: {
      requests: monthRequests,
      tokens: monthTokens,
      remainingRequests: Math.max(0, limits.monthlyRequestLimit - monthRequests),
      usagePct: roundPct(monthRequests, limits.monthlyRequestLimit),
    },
    allTime: {
      requests: data.logs.length,
      successRate:
        data.logs.length > 0 ? Math.round((allSuccess / data.logs.length) * 1000) / 10 : 100,
      totalTokens: allTotalTokens,
      avgDurationMs: data.logs.length > 0 ? Math.round(allDurationSum / data.logs.length) : 0,
    },
    hourly: hourlyBuckets,
    daily: dailyBuckets,
    byModel,
    recentLogs: data.logs.slice(0, 10),
  };
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY가 설정되어 있지 않습니다. 설정 > Secrets 패널에서 API 키를 확인해 주세요.');
    (err as Error & { statusCode?: number; errorCode?: string }).statusCode = 500;
    (err as Error & { statusCode?: number; errorCode?: string }).errorCode = 'MISSING_API_KEY';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractErrorInfo(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const anyErr = err as {
    status?: number;
    statusCode?: number;
    code?: string | number;
    errorCode?: string;
    message?: string;
  };
  const rawMsg = typeof anyErr?.message === 'string' ? anyErr.message : 'Gemini API 호출 중 오류가 발생했습니다.';
  const statusNum = Number(anyErr?.status ?? anyErr?.statusCode ?? 0);

  if (anyErr?.errorCode === 'MISSING_API_KEY') {
    return { status: 500, code: 'MISSING_API_KEY', message: rawMsg };
  }
  if (statusNum === 429 || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'API 호출 한도(429)를 초과했습니다. 잠시 후 다시 시도하거나 유료 티어 할당량을 확인해 주세요.',
    };
  }
  if (statusNum === 403 || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID')) {
    return {
      status: statusNum === 403 ? 403 : 400,
      code: statusNum === 403 ? 'PERMISSION_DENIED' : 'API_KEY_INVALID',
      message: 'API 키 권한이 올바르지 않습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.',
    };
  }
  return {
    status: statusNum >= 400 && statusNum < 600 ? statusNum : 500,
    code: typeof anyErr?.code === 'string' ? anyErr.code : statusNum > 0 ? String(statusNum) : 'API_ERROR',
    message: rawMsg.slice(0, 300),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/usage/summary', (_req, res) => {
    const data = readLedger();
    res.json(buildSummary(data));
  });

  app.get('/api/usage/logs', (req, res) => {
    const data = readLedger();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const model = typeof req.query.model === 'string' ? req.query.model.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const limitRaw = Number(req.query.limit ?? 200);
    const limit = Number.isFinite(limitRaw) ? Math.min(1000, Math.max(1, Math.round(limitRaw))) : 200;

    const filtered = data.logs.filter((log) => {
      if (model && model !== 'all' && log.model !== model) return false;
      if (status && status !== 'all' && log.status !== status) return false;
      if (q) {
        const hay = `${log.promptPreview} ${log.purpose} ${log.model} ${log.errorMessage ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json({
      total: filtered.length,
      logs: filtered.slice(0, limit),
    });
  });

  app.put('/api/usage/limits', (req, res) => {
    const data = readLedger();
    const nextLimits = sanitizeLimits(req.body ?? {});
    const updated: LedgerData = { limits: nextLimits, logs: data.logs };
    writeLedger(updated);
    res.json(buildSummary(updated));
  });

  app.delete('/api/usage/logs', (_req, res) => {
    const data = readLedger();
    const updated: LedgerData = { limits: data.limits, logs: [] };
    writeLedger(updated);
    res.json(buildSummary(updated));
  });

  app.post('/api/gemini/ask', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : 'gemini-4-hydrogen';
    const purpose = typeof req.body?.purpose === 'string' && req.body.purpose.trim()
      ? req.body.purpose.trim().slice(0, 60)
      : '게임 개발 조언 및 테스트';

    if (!prompt) {
      res.status(400).json({ error: '질문 내용을 입력해 주세요.' });
      return;
    }
    if (prompt.length > 8000) {
      res.status(400).json({ error: '입력 길이는 최대 8,000자까지 지원합니다.' });
      return;
    }

    const model: SupportedModel = ALLOWED_MODELS.has(requestedModel)
      ? (requestedModel as SupportedModel)
      : 'gemini-4-hydrogen';

    const startTime = Date.now();
    const promptPreview = prompt.replace(/\s+/g, ' ').slice(0, 120);

    try {
      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model,
        input: prompt,
        system_instruction:
          '당신은 실무 경험이 풍부한 게임 개발 멘토입니다. 한국어로 명확하고 간결하게 구조, 밸런스, 코드 최적화 조언을 제공하세요.',
        store: false,
      });

      const durationMs = Math.max(1, Date.now() - startTime);
      const usage = interaction.usage;
      const inputTokens = Number(usage?.total_input_tokens ?? usage?.initial_input_tokens ?? 0);
      const outputTokens = Number(usage?.total_output_tokens ?? 0);
      const totalTokens = Number(usage?.total_tokens ?? inputTokens + outputTokens);

      const log: ApiCallLog = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        model,
        endpoint: '/api/gemini/ask',
        purpose,
        promptPreview,
        inputTokens,
        outputTokens,
        totalTokens,
        durationMs,
        status: 'success',
      };

      const updatedData = appendLog(log);
      res.json({
        outputText: interaction.output_text ?? '응답 텍스트가 비어 있습니다.',
        log,
        summary: buildSummary(updatedData),
      });
    } catch (err) {
      const durationMs = Math.max(1, Date.now() - startTime);
      const info = extractErrorInfo(err);
      const log: ApiCallLog = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        model,
        endpoint: '/api/gemini/ask',
        purpose,
        promptPreview,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        durationMs,
        status: 'error',
        errorCode: info.code,
        errorMessage: info.message,
      };
      const updatedData = appendLog(log);
      res.status(info.status).json({
        error: info.message,
        errorCode: info.code,
        log,
        summary: buildSummary(updatedData),
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
