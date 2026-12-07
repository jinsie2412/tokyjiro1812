import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { LEVEL_LABELS } from '../data/scenarios';
import {
  LevelId,
  NotebookSource,
  PhraseKind,
  TranslationEvaluation,
  TranslationPrompt,
  TranslationQaMessage,
  TranslationQaPhrase,
} from '../types';
import { InteractiveEnglishText } from '../context/WordLookupContext';
import { VoiceWaveButton } from './VoiceWaveButton';
import {
  MAX_SENT_TRANSLATE_RECENT,
  loadRecentTranslationHistory,
  saveRecentTranslationEntries,
} from '../utils/translateRecentStorage';

interface TranslationPracticeViewProps {
  level: LevelId;
  onChangeLevel: (level: LevelId) => void;
  playingId: string | null;
  loadingAudioId: string | null;
  onPlayAudio: (id: string, text: string) => void;
  isPhraseSaved: (phraseEn: string) => boolean;
  onSavePhrase: (
    phraseEn: string,
    meaningVi: string,
    originalWrong?: string,
    noteVi?: string,
    scenarioTitleVi?: string,
    meta?: {
      kind?: PhraseKind;
      pos?: string;
      topicCategory?: string;
      source?: NotebookSource;
      contextSentence?: string;
    }
  ) => void;
  onTranslationEvaluated?: (verdict: TranslationEvaluation['verdict']) => void;
}

const LEVELS: LevelId[] = ['A1', 'A2', 'B1', 'B2'];

const sessionCacheByLevel: Partial<
  Record<
    LevelId,
    {
      prompt: TranslationPrompt;
      userInput: string;
      evaluation: TranslationEvaluation | null;
      qaMessages: TranslationQaMessage[];
    }
  >
> = {};

const QA_QUICK_PROMPTS = [
  'Tại sao lại dùng cấu trúc này?',
  'Có cụm từ tự nhiên nào thay thế hay hơn không?',
  'Phân biệt các từ quan trọng trong câu này giúp mình',
];

function renderQaAnswerText(answer: string) {
  // Make quoted English phrases ("...") interactive while preserving full Vietnamese readability & text highlight
  const parts = answer.split(/("[^"]+")/g);
  return (
    <span className="select-text">
      {parts.map((part, i) => {
        if (
          part.startsWith('"') &&
          part.endsWith('"') &&
          /[A-Za-z]{2,}/.test(part) &&
          !/[\u00C0-\u024F\u1E00-\u1EFF]/.test(part)
        ) {
          const inner = part.slice(1, -1);
          return (
            <span key={i} className="font-semibold text-[#24114E]">
              “<InteractiveEnglishText text={inner} />”
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

export function TranslationPracticeView({
  level,
  onChangeLevel,
  playingId,
  loadingAudioId,
  onPlayAudio,
  isPhraseSaved,
  onSavePhrase,
  onTranslationEvaluated,
}: TranslationPracticeViewProps) {
  const initialCached = sessionCacheByLevel[level];
  const [prompt, setPrompt] = useState<TranslationPrompt | null>(
    initialCached?.prompt ?? null
  );
  const [isLoadingPrompt, setIsLoadingPrompt] = useState(false);
  const [userInput, setUserInput] = useState(initialCached?.userInput ?? '');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<TranslationEvaluation | null>(
    initialCached?.evaluation ?? null
  );
  const [qaMessages, setQaMessages] = useState<TranslationQaMessage[]>(
    initialCached?.qaMessages ?? []
  );
  const [qaInput, setQaInput] = useState('');
  const [isAskingQa, setIsAskingQa] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);

  const historyRef = useRef<string[] | null>(null);
  if (historyRef.current === null) {
    historyRef.current = loadRecentTranslationHistory();
  }
  const levelMenuRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const qaListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        levelMenuRef.current &&
        !levelMenuRef.current.contains(event.target as Node)
      ) {
        setLevelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (prompt) {
      sessionCacheByLevel[prompt.level] = {
        prompt,
        userInput,
        evaluation,
        qaMessages,
      };
    }
  }, [prompt, userInput, evaluation, qaMessages]);

  useEffect(() => {
    if (qaMessages.length === 0 && !isAskingQa) return;
    const rafId = window.requestAnimationFrame(() => {
      const container = qaListRef.current;
      if (container) {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [qaMessages, isAskingQa]);

  const fetchRandomSentence = useCallback(async (targetLevel: LevelId) => {
    setIsLoadingPrompt(true);
    setErrorMsg(null);
    setEvaluation(null);
    setQaMessages([]);
    setQaInput('');
    setQaError(null);
    setUserInput('');

    try {
      const res = await fetch('/api/translate/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: targetLevel,
          topic: 'random',
          previousSentences: (
            historyRef.current ?? loadRecentTranslationHistory()
          ).slice(-MAX_SENT_TRANSLATE_RECENT),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không tạo được câu tiếng Việt mới.');
      }

      const nextPrompt: TranslationPrompt = {
        sentenceVi: data.sentenceVi,
        topicVi: data.topicVi || 'Giao tiếp hằng ngày',
        level: (['A1', 'A2', 'B1', 'B2'].includes(data.level)
          ? data.level
          : targetLevel) as LevelId,
        referenceEn: data.referenceEn || '',
      };

      setPrompt(nextPrompt);
      sessionCacheByLevel[targetLevel] = {
        prompt: nextPrompt,
        userInput: '',
        evaluation: null,
        qaMessages: [],
      };
      const recentEntriesToSave = [
        nextPrompt.sentenceVi,
        nextPrompt.referenceEn,
      ].filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
      if (recentEntriesToSave.length > 0) {
        historyRef.current = saveRecentTranslationEntries(
          historyRef.current ?? loadRecentTranslationHistory(),
          recentEntriesToSave
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối AI để lấy câu ngẫu nhiên.'
      );
    } finally {
      setIsLoadingPrompt(false);
    }
  }, []);

  useEffect(() => {
    const cached = sessionCacheByLevel[level];
    if (cached) {
      setPrompt(cached.prompt);
      setUserInput(cached.userInput);
      setEvaluation(cached.evaluation);
      setQaMessages(cached.qaMessages ?? []);
      setQaError(null);
      setErrorMsg(null);
      return;
    }
    void fetchRandomSentence(level);
  }, [level, fetchRandomSentence]);

  const handleSelectLevel = (nextLevel: LevelId) => {
    setLevelMenuOpen(false);
    if (nextLevel === level) {
      void fetchRandomSentence(nextLevel);
      return;
    }
    onChangeLevel(nextLevel);
  };

  const handleEvaluate = async () => {
    const trimmed = userInput.trim();
    if (!prompt || !trimmed || isEvaluating) return;

    setIsEvaluating(true);
    setErrorMsg(null);
    setQaMessages([]);
    setQaInput('');
    setQaError(null);

    try {
      const res = await fetch('/api/translate/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sentenceVi: prompt.sentenceVi,
          userTranslation: trimmed,
          level: prompt.level,
          topicVi: prompt.topicVi,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể chấm bài dịch lúc này.');
      }

      const result = data as TranslationEvaluation;
      setEvaluation(result);
      onTranslationEvaluated?.(result.verdict);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi khi đánh giá bản dịch.'
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleAskQa = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!prompt || !evaluation || !trimmed || isAskingQa) return;

    setQaError(null);
    setQaInput('');
    const userQaMsg: TranslationQaMessage = {
      id: `qa-user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...qaMessages, userQaMsg];
    setQaMessages(nextHistory);
    setIsAskingQa(true);

    try {
      const res = await fetch('/api/translate/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sentenceVi: prompt.sentenceVi,
          userTranslation: userInput.trim(),
          correctedSentence: evaluation.correctedSentence,
          feedbackVi: evaluation.feedbackVi,
          alternativeTranslations: evaluation.alternativeTranslations,
          level: prompt.level,
          qaHistory: qaMessages.map((m) => ({ role: m.role, text: m.text })),
          question: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể trả lời câu hỏi lúc này.');
      }

      const extractedPhrases: TranslationQaPhrase[] = Array.isArray(
        data.extractedPhrases
      )
        ? data.extractedPhrases.filter(
            (p: TranslationQaPhrase) => p && p.phraseEn && p.phraseEn.trim()
          )
        : [];

      const aiQaMsg: TranslationQaMessage = {
        id: `qa-ai-${Date.now()}`,
        role: 'assistant',
        text: (data.answerVi || '').trim(),
        extractedPhrases,
        timestamp: Date.now(),
      };
      setQaMessages((prev) => [...prev, aiQaMsg]);
    } catch (err) {
      setQaError(
        err instanceof Error
          ? err.message
          : 'Lỗi kết nối khi hỏi đáp với AI.'
      );
    } finally {
      setIsAskingQa(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      {/* Header Row with Small Level Selector Button */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-bold text-[#19172E] tracking-tight">
            Dịch câu ngẫu nhiên
          </h1>
          <p className="text-xs text-[#6E7187] truncate">
            Luyện phản xạ Việt – Anh theo ngữ cảnh thực tế
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 max-w-full">
          {/* Small Level Selector Button */}
          <div ref={levelMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setLevelMenuOpen((v) => !v)}
              aria-expanded={levelMenuOpen}
              aria-haspopup="listbox"
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 h-9 px-3 sm:px-4 py-2 rounded-full bg-white hover:bg-slate-50 border border-[#E2E6F2] text-xs font-medium text-[#24114E] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 max-w-full cursor-pointer"
            >
              <span>Trình độ: {level}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#6E7187] transition-transform ${
                  levelMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {levelMenuOpen && (
              <div
                role="listbox"
                aria-label="Chọn trình độ"
                className="absolute right-0 mt-1.5 w-56 rounded-2xl bg-white border border-[#E2E6F2] p-1.5 z-30"
              >
                {LEVELS.map((lv) => {
                  const selected = lv === level;
                  return (
                    <button
                      key={lv}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelectLevel(lv)}
                      className={`w-full text-left px-4 py-2 rounded-xl text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#FDE5D8] text-[#8A361A] font-semibold border border-[#FAD4C2]'
                          : 'text-[#19172E] hover:bg-slate-50'
                      }`}
                    >
                      <span className="font-medium">{LEVEL_LABELS[lv].labelVi}</span>
                      <span
                        className={`text-[11px] ${
                          selected ? 'text-[#24114E]' : 'text-[#6E7187]'
                        }`}
                      >
                        {lv}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void fetchRandomSentence(level)}
            disabled={isLoadingPrompt || isEvaluating}
            aria-label="Đổi câu khác"
            title="Đổi câu khác"
            className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-slate-50 hover:bg-slate-100 border border-[#E2E6F2] text-[#24114E] active:scale-[0.98] disabled:opacity-50 transition-all shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoadingPrompt ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#7D311B]">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchRandomSentence(level)}
            className="font-semibold text-[#24114E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Prompt + Answer Input Card */}
      <section className="rounded-3xl bg-white/90 backdrop-blur-md border border-white shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#6E7187]">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span>Chủ đề:</span>
            <span className="font-medium text-[#24114E]">
              {prompt?.topicVi || 'Đang chọn ngẫu nhiên...'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{LEVEL_LABELS[level].labelVi}</span>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] px-4 py-4">
          {isLoadingPrompt ? (
            <div className="flex items-center gap-2.5 text-sm text-[#5E6178] py-1">
              <Loader2 className="w-4 h-4 animate-spin text-[#24114E]" />
              <span>AI đang tạo câu tiếng Việt ngẫu nhiên cho bạn...</span>
            </div>
          ) : prompt ? (
            <p className="font-display text-base sm:text-lg font-semibold text-[#19172E] leading-relaxed">
              “{prompt.sentenceVi}”
            </p>
          ) : (
            <p className="text-sm text-[#6E7187]">
              Bấm “Câu khác” để nhận một câu tiếng Việt ngẫu nhiên.
            </p>
          )}
        </div>

        {/* Translation Answer Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleEvaluate();
          }}
          className="space-y-3"
        >
          <label
            htmlFor="translation-input"
            className="block text-xs font-medium text-[#5E6178]"
          >
            Đáp án dịch tiếng Anh của bạn
          </label>
          <textarea
            id="translation-input"
            ref={textareaRef}
            rows={3}
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleEvaluate();
              }
            }}
            disabled={isLoadingPrompt || isEvaluating || !prompt}
            placeholder="Nhập câu tiếng Anh bạn dịch được... (AI chấp nhận các cách diễn đạt khác cùng nghĩa)"
            className="w-full rounded-2xl border border-[#E2E6F2] bg-[#F8F9FD] px-4 py-3 text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] resize-none disabled:opacity-60"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#6E7187] hidden sm:inline">
              Nhấn Enter để kiểm tra nhanh · Shift+Enter để xuống dòng
            </span>
            <button
              type="submit"
              disabled={!userInput.trim() || !prompt || isLoadingPrompt || isEvaluating}
              className="ml-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#24114E] text-white text-sm font-medium shadow-[0_6px_16px_rgba(36,17,78,0.2)] hover:bg-[#311869] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEvaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang chấm bài...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Kiểm tra bản dịch</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Evaluation & Corrections Section */}
      {evaluation && (
        <>
          <section className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-6 space-y-4">
            {/* Verdict Banner (dual-coded icon + label, no border-l-4, no pulsing dot) */}
            <div
              className={`rounded-2xl border px-4 py-3 flex items-start gap-2.5 ${
                evaluation.isAccepted
                  ? 'bg-[#E7F8F0] border-[#BFE8D4] text-[#115E3B]'
                  : 'bg-[#FFF4EE] border-[#FAD4C2] text-[#8A361A]'
              }`}
            >
              {evaluation.isAccepted ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 min-w-0">
                <p className="font-display text-sm font-semibold">
                  {evaluation.verdict === 'perfect'
                    ? 'Xuất sắc! Câu dịch chính xác và tự nhiên'
                    : evaluation.isAccepted
                      ? 'Đạt yêu cầu! Câu của bạn đúng nghĩa và được chấp nhận'
                      : 'Cần chỉnh sửa một vài điểm'}
                </p>
                <p className="text-xs sm:text-[13px] leading-relaxed opacity-95">
                  {evaluation.feedbackVi}
                </p>
              </div>
            </div>

            {/* Corrected / Recommended English Sentence */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#6E7187]">
                {evaluation.verdict === 'perfect'
                  ? 'Câu tiếng Anh của bạn'
                  : 'Câu tiếng Anh gợi ý sửa lại'}
              </p>
              <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm sm:text-[15px] font-medium text-[#19172E] leading-relaxed">
                  <InteractiveEnglishText text={evaluation.correctedSentence} />
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <VoiceWaveButton
                    isPlaying={playingId === 'trans-corrected'}
                    isLoading={loadingAudioId === 'trans-corrected'}
                    label="Nghe"
                    onClick={() =>
                      onPlayAudio('trans-corrected', evaluation.correctedSentence)
                    }
                  />
                  {(() => {
                    const correctedSaved = isPhraseSaved(evaluation.correctedSentence);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onSavePhrase(
                            evaluation.correctedSentence,
                            prompt?.sentenceVi || '',
                            '',
                            '',
                            prompt?.topicVi || 'Dịch câu',
                            {
                              kind: 'sentence',
                              source: 'translate',
                              contextSentence: evaluation.correctedSentence,
                            }
                          )
                        }
                        aria-label={correctedSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                        aria-pressed={correctedSaved}
                        title={correctedSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                        className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                          correctedSaved
                            ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                            : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                        }`}
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 transition-transform ${
                            correctedSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                          }`}
                        />
                      </button>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Itemized Error Breakdown */}
            {evaluation.mistakes && evaluation.mistakes.length > 0 && (
              <div className="pt-2 border-t border-[#EAEEF6] space-y-2.5">
                <p className="text-xs font-semibold text-[#19172E]">
                  Chi tiết cần sửa
                </p>
                <div className="divide-y divide-[#EAEEF6]">
                  {evaluation.mistakes.map((m, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="line-through text-[#B94A2A] font-medium">
                          {m.original}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#8E92A8] shrink-0" />
                        <span className="font-semibold text-[#115E3B]">
                          {m.fixed}
                        </span>
                      </div>
                      <p className="text-xs text-[#5E6178] leading-relaxed">
                        {m.reasonVi}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Alternative Accepted Phrasings */}
            {evaluation.alternativeTranslations &&
              evaluation.alternativeTranslations.length > 0 && (
                <div className="pt-3 border-t border-[#EAEEF6] space-y-2">
                  <p className="text-xs font-semibold text-[#19172E]">
                    Các cách dịch khác cùng nghĩa
                  </p>
                  <div className="space-y-2">
                    {evaluation.alternativeTranslations.map((alt, idx) => {
                      const audioKey = `trans-alt-${idx}`;
                      const altSaved = isPhraseSaved(alt.en);
                      return (
                        <div
                          key={idx}
                          className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] px-3.5 py-2.5 flex items-start justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-medium text-[#19172E]">
                              “<InteractiveEnglishText text={alt.en} />”
                            </p>
                            <p className="text-xs text-[#6E7187]">
                              {alt.nuanceVi}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPlayAudio(audioKey, alt.en)}
                              aria-label={`Nghe câu ${alt.en}`}
                              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                playingId === audioKey
                                  ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                                  : 'bg-white border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6]'
                              }`}
                            >
                              {loadingAudioId === audioKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSavePhrase(
                                  alt.en,
                                  prompt?.sentenceVi || '',
                                  '',
                                  '',
                                  prompt?.topicVi || 'Dịch câu',
                                  {
                                    kind: 'sentence',
                                    source: 'translate',
                                    contextSentence: alt.en,
                                  }
                                )
                              }
                              aria-label={altSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              aria-pressed={altSaved}
                              title={altSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                altSaved
                                  ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                                  : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 transition-transform ${
                                  altSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
          </section>

          {/* Bottom Section: Grammar & Vocabulary Breakdown */}
          <section className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-6 space-y-5">
            {/* Grammar Notes */}
            {evaluation.grammarNotes && evaluation.grammarNotes.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-[#24114E]">
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <h2 className="font-display text-sm sm:text-base font-semibold">
                    Giải thích ngữ pháp trong câu
                  </h2>
                </div>
                <div className="divide-y divide-[#EAEEF6]">
                  {evaluation.grammarNotes.map((g, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <p className="text-sm font-semibold text-[#19172E]">
                        {g.structure}
                      </p>
                      <p className="text-xs sm:text-[13px] text-[#454760] leading-relaxed">
                        {g.explanationVi}
                      </p>
                      {g.exampleEn && (
                        <p className="text-xs text-[#5E6178] italic">
                          Ví dụ: “<InteractiveEnglishText text={g.exampleEn} />”
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Vocabulary Notes */}
            {evaluation.vocabularyNotes &&
              evaluation.vocabularyNotes.length > 0 && (
                <div className="pt-4 border-t border-[#EAEEF6] space-y-3">
                  <div className="flex items-center gap-2 text-[#24114E]">
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <h2 className="font-display text-sm sm:text-base font-semibold">
                      Từ vựng &amp; Cụm từ quan trọng
                    </h2>
                  </div>
                  <div className="divide-y divide-[#EAEEF6]">
                    {evaluation.vocabularyNotes.map((v, idx) => {
                      const vocabAudioKey = `trans-vocab-${idx}`;
                      const saved = isPhraseSaved(v.wordEn);
                      return (
                        <div
                          key={idx}
                          className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-baseline gap-1.5 text-sm">
                              <span className="font-semibold text-[#19172E]">
                                <InteractiveEnglishText text={v.wordEn} />
                              </span>
                              {v.pos && (
                                <>
                                  <span className="text-[#8E92A8]" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-xs text-[#6E7187]">
                                    {v.pos}
                                  </span>
                                </>
                              )}
                              <span className="text-[#8E92A8]" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-xs sm:text-[13px] font-medium text-[#24114E]">
                                {v.meaningVi}
                              </span>
                            </div>
                            {v.noteVi && (
                              <p className="text-xs text-[#5E6178] leading-relaxed">
                                {v.noteVi}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPlayAudio(vocabAudioKey, v.wordEn)}
                              aria-label={`Phát âm ${v.wordEn}`}
                              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                playingId === vocabAudioKey
                                  ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                                  : 'bg-white border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6]'
                              }`}
                            >
                              {loadingAudioId === vocabAudioKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSavePhrase(
                                  v.wordEn,
                                  v.meaningVi,
                                  '',
                                  v.noteVi,
                                  prompt?.topicVi || 'Dịch câu',
                                  {
                                    kind: 'vocab',
                                    pos: v.pos,
                                    source: 'translate',
                                    contextSentence: evaluation.correctedSentence,
                                  }
                                )
                              }
                              aria-label={saved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              aria-pressed={saved}
                              title={saved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                saved
                                  ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                                  : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 transition-transform ${
                                  saved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => void fetchRandomSentence(level)}
                disabled={isLoadingPrompt}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[#EBE1FE] text-[#24114E] text-sm font-medium hover:bg-[#DFCEFD] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Dịch câu tiếp theo</span>
              </button>
            </div>
          </section>

          {/* Inline Q&A Section under Translation Evaluation */}
          <section className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-semibold text-[#19172E]">
                    Hỏi đáp về câu dịch này
                  </h2>
                  <p className="text-xs text-[#6E7187] mt-0.5">
                    AI đã ghi nhớ câu gốc và bản dịch của bạn · Bôi đen cụm từ bất kỳ để tra và lưu nhanh
                  </p>
                </div>
              </div>
            </div>

            {qaMessages.length === 0 ? (
              <div className="flex flex-wrap gap-2">
                {QA_QUICK_PROMPTS.map((qText) => (
                  <button
                    key={qText}
                    type="button"
                    disabled={isAskingQa}
                    onClick={() => void handleAskQa(qText)}
                    className="inline-flex items-center gap-1.5 max-w-full text-left px-3 py-1.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#EBE1FE]/70 hover:border-[#9E77ED]/50 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-[#9E77ED] shrink-0" />
                    <span>{qText}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div
                ref={qaListRef}
                className="max-h-[360px] overflow-y-auto overscroll-contain space-y-3 pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {qaMessages.map((m) => {
                  if (m.role === 'user') {
                    return (
                      <div key={m.id} className="flex justify-end">
                        <div className="max-w-[85%] sm:max-w-[76%] rounded-2xl rounded-br-sm bg-[#EBE1FE] text-[#1E1B3A] px-3.5 py-2 text-xs sm:text-[13px] leading-snug">
                          <p className="select-text">{m.text}</p>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={m.id} className="space-y-2 max-w-[95%] sm:max-w-[88%]">
                      <div className="rounded-2xl rounded-bl-sm bg-[#F4F6FB] border border-[#E5E9F3] px-3.5 py-2.5 text-xs sm:text-[13px] text-[#19172E] leading-relaxed whitespace-pre-line">
                        {renderQaAnswerText(m.text)}
                      </div>

                      {m.extractedPhrases && m.extractedPhrases.length > 0 && (
                        <div className="rounded-2xl bg-[#CEE4FA]/35 border border-[#CEE4FA] p-2.5 space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#24114E] px-1">
                            Cụm từ &amp; cấu trúc tách tự động
                          </p>
                          <div className="space-y-1.5">
                            {m.extractedPhrases.map((phrase, idx) => {
                              const phraseSaved = isPhraseSaved(phrase.phraseEn);
                              const audioId = `qa-phrase-${m.id}-${idx}`;
                              return (
                                <div
                                  key={`${phrase.phraseEn}-${idx}`}
                                  className="rounded-xl bg-white/95 border border-[#E2E6F2] px-3 py-2 flex items-center justify-between gap-2.5"
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-baseline gap-1.5 text-xs sm:text-[13px]">
                                      <span className="font-semibold text-[#24114E]">
                                        <InteractiveEnglishText text={phrase.phraseEn} />
                                      </span>
                                      <span className="text-[#8E92A8]" aria-hidden="true">·</span>
                                      <span className="text-[#19172E] font-medium">
                                        {phrase.meaningVi}
                                      </span>
                                    </div>
                                    {phrase.noteVi && (
                                      <p className="text-[11px] text-[#6E7187] leading-snug select-text">
                                        {phrase.noteVi}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => onPlayAudio(audioId, phrase.phraseEn)}
                                      aria-label={`Nghe phát âm ${phrase.phraseEn}`}
                                      className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                        playingId === audioId
                                          ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                                          : 'bg-[#F8F9FD] border-[#E2E6F2] text-[#24114E] hover:bg-[#EBE1FE]'
                                      }`}
                                    >
                                      {loadingAudioId === audioId ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Volume2 className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSavePhrase(
                                          phrase.phraseEn,
                                          phrase.meaningVi,
                                          '',
                                          phrase.kind === 'sentence' ? '' : phrase.noteVi,
                                          prompt?.topicVi || 'Hỏi đáp dịch câu',
                                          {
                                            kind: phrase.kind === 'sentence' ? 'sentence' : 'vocab',
                                            source: 'translate',
                                            contextSentence: evaluation.correctedSentence,
                                          }
                                        )
                                      }
                                      aria-label={phraseSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                                      aria-pressed={phraseSaved}
                                      title={phraseSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                                      className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                        phraseSaved
                                          ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                                          : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                                      }`}
                                    >
                                      <Bookmark
                                        className={`w-3.5 h-3.5 transition-transform ${
                                          phraseSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                                        }`}
                                      />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {isAskingQa && (
                  <div className="flex items-center gap-2 text-xs text-[#5E6178] px-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#24114E]" />
                    <span>AI đang phân tích câu hỏi &amp; tách cụm từ...</span>
                  </div>
                )}
              </div>
            )}

            {qaError && (
              <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-3.5 py-2 text-xs text-[#7D311B]">
                {qaError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskQa(qaInput);
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                disabled={isAskingQa}
                placeholder="Đặt câu hỏi về ngữ pháp hoặc từ vựng của câu này..."
                className="flex-1 h-10 min-w-0 rounded-full border border-[#E2E6F2] bg-[#F4F6FB] px-4 text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!qaInput.trim() || isAskingQa}
                aria-label="Gửi câu hỏi"
                className="w-10 h-10 rounded-full bg-[#24114E] text-white flex items-center justify-center hover:bg-[#311869] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
              >
                {isAskingQa ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
