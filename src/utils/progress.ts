import { LevelId } from '../types';

export const PROGRESS_STORAGE_KEY = 'lingomate_progress_v1';
const MAX_CONVERSATION_STATS = 60;

export interface ProgressStats {
  turns: number;
  naturalTurns: number;
  sessions: number;
  translateCorrect: number;
  practiceSessions: number;
}

export interface ProgressAssessment {
  id: string;
  date: number;
  level: LevelId;
  grammarScore: number;
  pronScore: number | null;
  total: number;
  scores10?: {
    vocab: number;
    grammar: number;
    speakingReflex: number;
  };
}

export interface ConversationStatRecord {
  id: string;
  messages: number;
  natural: number;
  corrected: number;
  endedAt: number;
}

export interface ConversationOverview {
  recentConversationCount: number;
  recentMessages: number;
  recentRate: number | null;
  prevMessages: number;
  prevRate: number | null;
  deltaPoints: number | null;
  verdict: 'Đang tiến bộ' | 'Ổn định' | 'Cần luyện thêm' | 'Chưa đủ dữ liệu';
  summaryVi: string;
}

export interface ProgressData {
  stats: ProgressStats;
  assessments: ProgressAssessment[];
  conversations: ConversationStatRecord[];
  countedSessionIds: string[];
  countedPracticeSessionIds: string[];
}

function createEmptyProgress(): ProgressData {
  return {
    stats: {
      turns: 0,
      naturalTurns: 0,
      sessions: 0,
      translateCorrect: 0,
      practiceSessions: 0,
    },
    assessments: [],
    conversations: [],
    countedSessionIds: [],
    countedPracticeSessionIds: [],
  };
}

function sanitizeLevel(val: unknown): LevelId {
  return val === 'A1' || val === 'A2' || val === 'B1' || val === 'B2' ? val : 'B1';
}

function sanitizeScore(val: unknown): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
  return Math.max(0, Math.min(100, num));
}

function sanitizeScore10(val: unknown): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : 0;
  return Math.max(0, Math.min(10, Math.round(num * 10) / 10));
}

function sanitizeCount(val: unknown): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : 0;
  return Math.max(0, num);
}

function normalizeConversations(
  items: unknown
): ConversationStatRecord[] {
  if (!Array.isArray(items)) return [];
  const byId = new Map<string, ConversationStatRecord>();
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const rec = raw as Partial<ConversationStatRecord>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
    if (!id) continue;
    const natural = sanitizeCount(rec.natural);
    const corrected = sanitizeCount(rec.corrected);
    const messages = Math.max(sanitizeCount(rec.messages), natural + corrected);
    if (messages <= 0) continue;
    const endedAt =
      typeof rec.endedAt === 'number' && Number.isFinite(rec.endedAt)
        ? rec.endedAt
        : Date.now();
    const prev = byId.get(id);
    if (!prev || endedAt >= prev.endedAt) {
      byId.set(id, { id, messages, natural, corrected, endedAt });
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, MAX_CONVERSATION_STATS);
}

export function loadProgress(): ProgressData {
  if (typeof window === 'undefined') return createEmptyProgress();
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<ProgressData>;
    const rawStats = (parsed.stats ?? {}) as Partial<ProgressStats>;

    const assessments: ProgressAssessment[] = Array.isArray(parsed.assessments)
      ? parsed.assessments
          .filter((a): a is ProgressAssessment => Boolean(a && typeof a === 'object'))
          .map((a, idx) => ({
            id: typeof a.id === 'string' && a.id ? a.id : `test-${idx}-${Date.now()}`,
            date: typeof a.date === 'number' && Number.isFinite(a.date) ? a.date : Date.now(),
            level: sanitizeLevel(a.level),
            grammarScore: sanitizeScore(a.grammarScore),
            pronScore:
              a.pronScore === null || a.pronScore === undefined
                ? null
                : sanitizeScore(a.pronScore),
            total: sanitizeScore(a.total),
            scores10:
              a.scores10 && typeof a.scores10 === 'object'
                ? {
                    vocab: sanitizeScore10(a.scores10.vocab),
                    grammar: sanitizeScore10(a.scores10.grammar),
                    speakingReflex: sanitizeScore10(a.scores10.speakingReflex),
                  }
                : undefined,
          }))
      : [];

    const conversations = normalizeConversations(parsed.conversations);

    const countedSessionIds = Array.isArray(parsed.countedSessionIds)
      ? parsed.countedSessionIds
          .filter((s): s is string => typeof s === 'string' && s.length > 0)
          .slice(-200)
      : [];

    const countedPracticeSessionIds = Array.isArray(parsed.countedPracticeSessionIds)
      ? parsed.countedPracticeSessionIds
          .filter((s): s is string => typeof s === 'string' && s.length > 0)
          .slice(-200)
      : [];

    return {
      stats: {
        turns: sanitizeCount(rawStats.turns),
        naturalTurns: sanitizeCount(rawStats.naturalTurns),
        sessions: sanitizeCount(rawStats.sessions),
        translateCorrect: sanitizeCount(rawStats.translateCorrect),
        practiceSessions: sanitizeCount(rawStats.practiceSessions),
      },
      assessments,
      conversations,
      countedSessionIds,
      countedPracticeSessionIds,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(data: ProgressData): ProgressData {
  const sanitized: ProgressData = {
    ...data,
    conversations: normalizeConversations(data.conversations),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }
  return sanitized;
}

export function recordChatTurnProgress(
  current: ProgressData,
  params: {
    hasMistake: boolean;
    sessionId: string;
    isPractice: boolean;
    sessionUserMessageCount: number;
  }
): ProgressData {
  const nextStats: ProgressStats = {
    ...current.stats,
    turns: current.stats.turns + 1,
    naturalTurns: current.stats.naturalTurns + (params.hasMistake ? 0 : 1),
  };

  let nextSessionIds = current.countedSessionIds;
  let nextPracticeSessionIds = current.countedPracticeSessionIds;

  if (params.sessionUserMessageCount >= 2 && params.sessionId) {
    if (!nextSessionIds.includes(params.sessionId)) {
      nextStats.sessions += 1;
      nextSessionIds = [...nextSessionIds, params.sessionId].slice(-200);
    }
    if (params.isPractice && !nextPracticeSessionIds.includes(params.sessionId)) {
      nextStats.practiceSessions += 1;
      nextPracticeSessionIds = [...nextPracticeSessionIds, params.sessionId].slice(-200);
    }
  }

  let nextConversations = current.conversations;
  if (params.sessionId) {
    const existing = current.conversations.find((c) => c.id === params.sessionId);
    const updatedRecord: ConversationStatRecord = {
      id: params.sessionId,
      messages: (existing?.messages ?? 0) + 1,
      natural: (existing?.natural ?? 0) + (params.hasMistake ? 0 : 1),
      corrected: (existing?.corrected ?? 0) + (params.hasMistake ? 1 : 0),
      endedAt: Date.now(),
    };
    const others = current.conversations.filter((c) => c.id !== params.sessionId);
    nextConversations = normalizeConversations([updatedRecord, ...others]);
  }

  return saveProgress({
    ...current,
    stats: nextStats,
    conversations: nextConversations,
    countedSessionIds: nextSessionIds,
    countedPracticeSessionIds: nextPracticeSessionIds,
  });
}

export function recordTranslationCorrectProgress(current: ProgressData): ProgressData {
  return saveProgress({
    ...current,
    stats: {
      ...current.stats,
      translateCorrect: current.stats.translateCorrect + 1,
    },
  });
}

export function recordAssessmentProgress(
  current: ProgressData,
  assessment: Omit<ProgressAssessment, 'id' | 'date'> & { id?: string; date?: number }
): ProgressData {
  const entry: ProgressAssessment = {
    id: assessment.id || `assess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: assessment.date ?? Date.now(),
    level: sanitizeLevel(assessment.level),
    grammarScore: sanitizeScore(assessment.grammarScore),
    pronScore: assessment.pronScore === null ? null : sanitizeScore(assessment.pronScore),
    total: sanitizeScore(assessment.total),
    scores10: assessment.scores10
      ? {
          vocab: sanitizeScore10(assessment.scores10.vocab),
          grammar: sanitizeScore10(assessment.scores10.grammar),
          speakingReflex: sanitizeScore10(assessment.scores10.speakingReflex),
        }
      : undefined,
  };

  return saveProgress({
    ...current,
    assessments: [...current.assessments, entry],
  });
}

export function calculateTotalPoints(
  data: ProgressData,
  savedPhrasesCount: number
): number {
  const { stats, assessments } = data;
  return (
    stats.turns * 1 +
    stats.naturalTurns * 2 +
    stats.sessions * 10 +
    stats.practiceSessions * 8 +
    stats.translateCorrect * 5 +
    Math.max(0, savedPhrasesCount) * 2 +
    assessments.length * 25
  );
}

export function computeConversationOverview(
  conversations: ConversationStatRecord[]
): ConversationOverview {
  const valid = conversations
    .filter((c) => c.messages > 0)
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, MAX_CONVERSATION_STATS);

  const recent10 = valid.slice(0, 10);
  const prev10 = valid.slice(10, 20);

  const recentMessages = recent10.reduce((sum, c) => sum + c.messages, 0);
  const recentNatural = recent10.reduce((sum, c) => sum + c.natural, 0);
  const prevMessages = prev10.reduce((sum, c) => sum + c.messages, 0);
  const prevNatural = prev10.reduce((sum, c) => sum + c.natural, 0);

  const recentRate =
    recentMessages >= 5 ? Math.round((recentNatural / recentMessages) * 100) : null;
  const prevRate =
    prevMessages >= 5 ? Math.round((prevNatural / prevMessages) * 100) : null;

  if (recentRate === null || prevRate === null) {
    return {
      recentConversationCount: recent10.length,
      recentMessages,
      recentRate,
      prevMessages,
      prevRate,
      deltaPoints: null,
      verdict: 'Chưa đủ dữ liệu',
      summaryVi: `Hiện có ${recentMessages} câu ở 10 cuộc gần nhất và ${prevMessages} câu ở 10 cuộc trước đó (cần tối thiểu 5 câu mỗi nhóm).`,
    };
  }

  const deltaPoints = recentRate - prevRate;
  let verdict: ConversationOverview['verdict'];
  if (deltaPoints >= 5) {
    verdict = 'Đang tiến bộ';
  } else if (deltaPoints <= -5) {
    verdict = 'Cần luyện thêm';
  } else {
    verdict = 'Ổn định';
  }

  let summaryVi: string;
  if (deltaPoints > 0) {
    summaryVi = `Câu không cần sửa tăng từ ${prevRate}% lên ${recentRate}% (+${deltaPoints} điểm phần trăm).`;
  } else if (deltaPoints < 0) {
    summaryVi = `Câu không cần sửa giảm từ ${prevRate}% xuống ${recentRate}% (${deltaPoints} điểm phần trăm).`;
  } else {
    summaryVi = `Câu không cần sửa giữ nguyên ở mức ${recentRate}% so với ${prevRate}% (0 điểm phần trăm).`;
  }

  return {
    recentConversationCount: recent10.length,
    recentMessages,
    recentRate,
    prevMessages,
    prevRate,
    deltaPoints,
    verdict,
    summaryVi,
  };
}
