import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Languages,
  Loader2,
  Mic,
  Sparkles,
  Target,
  Volume2,
  X,
} from 'lucide-react';
import { LEVEL_LABELS } from '../data/scenarios';
import {
  PlacementQuestion,
  PlacementTranslationPrompt,
  calculateWeightedGrammarScore,
  mapScoreToLevel,
  pickPlacementQuestions,
  pickPlacementTranslationPrompts,
  pickRandomDialogueTheme,
} from '../data/placementBank';
import { useScrollLock } from '../hooks/useScrollLock';
import { LevelId, TutorProfile } from '../types';
import { blobToBase64, pickSupportedAudioMimeType } from '../utils/audio';
import { ProgressAssessment } from '../utils/progress';
import { RecordingBar } from './RecordingBar';
import { TutorAvatar } from './TutorAvatar';

interface PlacementDialogueMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  textViHint?: string;
  viaVoice?: boolean;
}

interface PlacementDialogueAnswerRecord {
  questionIndex: number;
  tutorQuestionEn: string;
  userAnswer: string;
  viaVoice: boolean;
}

interface PlacementFeedbackItem {
  pointVi: string;
  exampleEn: string;
}

interface PlacementEvaluationResult {
  cefrLevel: LevelId;
  scores: {
    vocab: number;
    grammar: number;
    speakingReflex: number;
  };
  overallScore: number;
  summaryVi: string;
  strengths: PlacementFeedbackItem[];
  focusPoints: PlacementFeedbackItem[];
}

interface PlacementTestProps {
  isOpen: boolean;
  tutor: TutorProfile;
  onClose: () => void;
  onApplyDefaultLevel: (level: LevelId) => void;
  onAssessmentComplete: (
    assessment: Omit<ProgressAssessment, 'id' | 'date'>
  ) => void;
  onPlayPromptAudio?: (id: string, text: string) => void;
}

type TestStage = 'grammar' | 'translation' | 'dialogue' | 'result';

const TOTAL_DIALOGUE_QUESTIONS = 4;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PlacementTest({
  isOpen,
  tutor,
  onClose,
  onApplyDefaultLevel,
  onAssessmentComplete,
  onPlayPromptAudio,
}: PlacementTestProps) {
  useScrollLock(isOpen);

  const [questions, setQuestions] = useState<PlacementQuestion[]>(() =>
    pickPlacementQuestions()
  );
  const [translationPrompts, setTranslationPrompts] = useState<
    PlacementTranslationPrompt[]
  >(() => pickPlacementTranslationPrompts());
  const [dialogueTheme, setDialogueTheme] = useState<string>(() =>
    pickRandomDialogueTheme()
  );

  const [stage, setStage] = useState<TestStage>('grammar');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  const [transIndex, setTransIndex] = useState(0);
  const [translations, setTranslations] = useState<Record<number, string>>({});

  const [dialogueMessages, setDialogueMessages] = useState<PlacementDialogueMessage[]>([]);
  const [dialogueAnswers, setDialogueAnswers] = useState<PlacementDialogueAnswerRecord[]>([]);
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [dialogueInput, setDialogueInput] = useState('');
  const [isLoadingTurn, setIsLoadingTurn] = useState(false);
  const [dialogueError, setDialogueError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<PlacementEvaluationResult | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef<boolean>(false);
  const dialogueListRef = useRef<HTMLDivElement | null>(null);
  const recordedAssessmentRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const stopAllMedia = useCallback(() => {
    cancelRecordingRef.current = true;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopAllMedia();
      return;
    }

    setQuestions(pickPlacementQuestions());
    setTranslationPrompts(pickPlacementTranslationPrompts());
    setDialogueTheme(pickRandomDialogueTheme());
    setStage('grammar');
    setQuestionIndex(0);
    setSelectedAnswers({});
    setTransIndex(0);
    setTranslations({});
    setDialogueMessages([]);
    setDialogueAnswers([]);
    setRevealedHints({});
    setDialogueInput('');
    setIsLoadingTurn(false);
    setDialogueError(null);
    setIsRecording(false);
    setRecordingSeconds(0);
    setIsTranscribing(false);
    setIsEvaluating(false);
    setEvalError(null);
    setEvalResult(null);
    recordedAssessmentRef.current = false;

    return () => {
      stopAllMedia();
    };
  }, [isOpen, stopAllMedia]);

  useEffect(() => {
    if (stage !== 'dialogue') return;
    const container = dialogueListRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [stage, dialogueMessages, isLoadingTurn, isTranscribing, isEvaluating]);

  const grammarScore = useMemo(
    () => calculateWeightedGrammarScore(questions, selectedAnswers),
    [questions, selectedAnswers]
  );

  const estimatedGrammarLevel = useMemo(
    () => mapScoreToLevel(grammarScore),
    [grammarScore]
  );

  const requestTutorTurn = useCallback(
    async (
      turnIndex: number,
      history: { role: 'assistant' | 'user'; text: string }[]
    ) => {
      setIsLoadingTurn(true);
      setDialogueError(null);
      try {
        const res = await fetch('/api/placement/dialogue-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tutorName: tutor.name,
            tutorStyle: tutor.accentStyle,
            turnIndex,
            totalQuestions: TOTAL_DIALOGUE_QUESTIONS,
            theme: dialogueTheme,
            history,
            estimatedLevel: estimatedGrammarLevel,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.messageEn) {
          throw new Error(data.error || 'Không thể tải câu hỏi hội thoại tiếp theo.');
        }
        if (!isOpenRef.current) return;
        const msg: PlacementDialogueMessage = {
          id: `pt-ai-${turnIndex}-${Date.now()}`,
          role: 'assistant',
          text: String(data.messageEn).trim(),
          textViHint: typeof data.messageViHint === 'string' ? data.messageViHint.trim() : '',
        };
        setDialogueMessages((prev) => [...prev, msg]);
      } catch (err) {
        if (!isOpenRef.current) return;
        setDialogueError(
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối khi tạo câu hỏi hội thoại.'
        );
      } finally {
        if (isOpenRef.current) {
          setIsLoadingTurn(false);
        }
      }
    },
    [tutor.name, tutor.accentStyle, dialogueTheme, estimatedGrammarLevel]
  );

  const evaluateAllAnswers = useCallback(
    async (finalDialogueAnswers: PlacementDialogueAnswerRecord[]) => {
      setIsEvaluating(true);
      setEvalError(null);

      try {
        const grammarItems = questions.map((q, idx) => {
          const selectedIdx = selectedAnswers[idx];
          const selectedOption =
            selectedIdx !== undefined ? q.options[selectedIdx] ?? '' : '';
          return {
            id: q.id,
            level: q.level,
            questionEn: q.questionEn,
            options: q.options,
            correctOption: q.options[q.correctIndex],
            selectedOption,
            isCorrect: selectedIdx === q.correctIndex,
          };
        });

        const translationItems = translationPrompts.map((t, idx) => ({
          id: t.id,
          level: t.level,
          grammarFocus: t.grammarFocus,
          sentenceVi: t.sentenceVi,
          userTranslation: (translations[idx] ?? '').trim(),
        }));

        const res = await fetch('/api/placement/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tutorName: tutor.name,
            grammarItems,
            grammarScore,
            translationItems,
            dialogueItems: finalDialogueAnswers,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Không thể chấm điểm bài kiểm tra lúc này.');
        }

        if (!isOpenRef.current) return;

        const result = data as PlacementEvaluationResult;
        setEvalResult(result);
        setStage('result');

        if (!recordedAssessmentRef.current) {
          recordedAssessmentRef.current = true;
          onApplyDefaultLevel(result.cefrLevel);
          onAssessmentComplete({
            level: result.cefrLevel,
            grammarScore: Math.round(result.scores.grammar * 10),
            pronScore: Math.round(result.scores.speakingReflex * 10),
            total: result.overallScore,
            scores10: result.scores,
          });
        }
      } catch (err) {
        if (!isOpenRef.current) return;
        setEvalError(
          err instanceof Error
            ? err.message
            : 'Lỗi kết nối khi chấm điểm bài kiểm tra.'
        );
      } finally {
        if (isOpenRef.current) {
          setIsEvaluating(false);
        }
      }
    },
    [
      questions,
      selectedAnswers,
      translationPrompts,
      translations,
      tutor.name,
      grammarScore,
      onApplyDefaultLevel,
      onAssessmentComplete,
    ]
  );

  const handleEnterDialogueStage = () => {
    setStage('dialogue');
    if (dialogueMessages.length === 0 && !isLoadingTurn) {
      void requestTutorTurn(1, []);
    }
  };

  const submitDialogueAnswer = async (rawText: string, viaVoice: boolean) => {
    const clean = rawText.trim();
    if (!clean || isLoadingTurn || isEvaluating) return;

    const latestAssistant = [...dialogueMessages]
      .reverse()
      .find((m) => m.role === 'assistant');

    if (!latestAssistant) return;

    const userMsg: PlacementDialogueMessage = {
      id: `pt-user-${Date.now()}`,
      role: 'user',
      text: clean,
      viaVoice,
    };

    const nextMessages = [...dialogueMessages, userMsg];
    const answerRecord: PlacementDialogueAnswerRecord = {
      questionIndex: dialogueAnswers.length + 1,
      tutorQuestionEn: latestAssistant.text,
      userAnswer: clean,
      viaVoice,
    };
    const nextAnswers = [...dialogueAnswers, answerRecord];

    setDialogueInput('');
    setDialogueError(null);
    setDialogueMessages(nextMessages);
    setDialogueAnswers(nextAnswers);

    if (nextAnswers.length >= TOTAL_DIALOGUE_QUESTIONS) {
      await evaluateAllAnswers(nextAnswers);
    } else {
      const historyPayload = nextMessages.map((m) => ({
        role: m.role,
        text: m.text,
      }));
      await requestTutorTurn(nextAnswers.length + 1, historyPayload);
    }
  };

  const handleStartRecording = async () => {
    if (isRecording || isTranscribing || isLoadingTurn || isEvaluating) return;
    setDialogueError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setDialogueError(
        'Trình duyệt không hỗ trợ ghi âm micro. Bạn hãy nhập câu trả lời bằng chữ nhé.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (cancelRecordingRef.current) {
          cancelRecordingRef.current = false;
          audioChunksRef.current = [];
          return;
        }

        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualMime });
        if (audioBlob.size < 800) {
          setDialogueError(
            'Đoạn ghi âm quá ngắn. Bạn hãy giữ micro và nói rõ ràng hơn hoặc gõ chữ nhé.'
          );
          return;
        }

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: actualMime }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Không nhận diện được giọng nói.');
          }
          const transcript = typeof data.transcript === 'string' ? data.transcript.trim() : '';
          setIsTranscribing(false);
          if (!transcript) {
            setDialogueError(
              'Mình chưa nghe rõ bạn nói gì. Bạn thử nói lại gần micro hơn hoặc gõ chữ nhé.'
            );
            return;
          }
          await submitDialogueAnswer(transcript, true);
        } catch (err) {
          setIsTranscribing(false);
          setDialogueError(
            err instanceof Error
              ? err.message
              : 'Lỗi kết nối khi nhận diện giọng nói.'
          );
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setDialogueError(
        'Chưa được cấp quyền micro. Vui lòng cho phép micro hoặc gõ câu trả lời bên dưới.'
      );
    }
  };

  const handleStopRecording = () => {
    if (!isRecording || !mediaRecorderRef.current) return;
    cancelRecordingRef.current = false;
    setIsRecording(false);
    if (mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelRecording = () => {
    if (!isRecording) return;
    cancelRecordingRef.current = true;
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setDialogueError(null);
    audioChunksRef.current = [];
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors when canceling recording
      }
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  };

  if (!isOpen) return null;

  const activeQuestion = questions[questionIndex];
  const answeredGrammarCount = Object.keys(selectedAnswers).length;

  const activeTranslation = translationPrompts[transIndex];
  const currentTranslationValue = translations[transIndex] ?? '';
  const answeredTranslationCount = translationPrompts.filter(
    (_, idx) => (translations[idx] ?? '').trim().length > 0
  ).length;

  const awaitingUserReply =
    stage === 'dialogue' &&
    !isLoadingTurn &&
    !isEvaluating &&
    dialogueAnswers.length < TOTAL_DIALOGUE_QUESTIONS &&
    dialogueMessages.some((m) => m.role === 'assistant') &&
    dialogueMessages[dialogueMessages.length - 1]?.role === 'assistant';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#EAEEF6] flex flex-col overflow-hidden overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="Kiểm tra trình độ tiếng Anh"
    >
      {/* Top Pinned Header */}
      <header className="shrink-0 bg-white/90 backdrop-blur-md border-b border-[#E2E6F2] px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold text-[#19172E] truncate">
            Kiểm tra trình độ tiếng Anh
          </h2>
          <p className="text-[11px] text-[#6E7187] truncate">
            {stage === 'grammar'
              ? `Phần 1/3 · Ngữ pháp (${answeredGrammarCount}/${questions.length} câu)`
              : stage === 'translation'
                ? `Phần 2/3 · Dịch câu (${answeredTranslationCount}/${translationPrompts.length} câu)`
                : stage === 'dialogue'
                  ? `Phần 3/3 · Hội thoại với ${tutor.name} (${Math.min(
                      TOTAL_DIALOGUE_QUESTIONS,
                      dialogueAnswers.length
                    )}/${TOTAL_DIALOGUE_QUESTIONS} câu)`
                  : 'Kết quả đánh giá trình độ'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            stopAllMedia();
            onClose();
          }}
          aria-label="Đóng bài kiểm tra"
          className="w-9 h-9 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Scrollable Inner Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-3.5 sm:px-6 py-4 sm:py-7">
        <div className="max-w-2xl mx-auto space-y-5">
          {/* PART 1: GRAMMAR MCQ */}
          {stage === 'grammar' && activeQuestion && (
            <div className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6E7187]">
                  <span className="font-semibold text-[#24114E]">
                    Ngữ pháp · Câu {questionIndex + 1}/{questions.length}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[11px] font-medium text-[#24114E]">
                    Cấp độ: {activeQuestion.level}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EAEEF6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#24114E] transition-all duration-300"
                    style={{
                      width: `${((questionIndex + 1) / questions.length) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <p className="font-display text-base sm:text-lg font-semibold text-[#19172E] leading-relaxed">
                {activeQuestion.questionEn}
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {activeQuestion.options.map((opt, optIdx) => {
                  const selected = selectedAnswers[questionIndex] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() =>
                        setSelectedAnswers((prev) => ({
                          ...prev,
                          [questionIndex]: optIdx,
                        }))
                      }
                      className={`w-full text-left px-4 py-3 rounded-2xl border text-sm transition-all flex items-center gap-3 cursor-pointer active:scale-[0.99] ${
                        selected
                          ? 'bg-[#EBE1FE] border-[#9E77ED] text-[#24114E] font-semibold'
                          : 'bg-[#F8F9FD] border-[#E2E6F2] text-[#19172E] hover:border-[#9E77ED]/60'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold shrink-0">
                        {OPTION_LETTERS[optIdx]}.
                      </span>
                      <span className="min-w-0 break-words">{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={questionIndex === 0}
                  onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#24114E] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Câu trước</span>
                </button>

                {questionIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    disabled={selectedAnswers[questionIndex] === undefined}
                    onClick={() =>
                      setQuestionIndex((i) => Math.min(questions.length - 1, i + 1))
                    }
                    className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Câu tiếp theo</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={answeredGrammarCount < questions.length}
                    onClick={() => setStage('translation')}
                    className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Sang phần Dịch câu</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* PART 2: TRANSLATION (5 SENTENCES EASY -> HARD) */}
          {stage === 'translation' && activeTranslation && (
            <div className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E7187]">
                  <span className="font-semibold text-[#24114E]">
                    Dịch câu · Câu {transIndex + 1}/{translationPrompts.length}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[11px] font-medium text-[#24114E]">
                    {activeTranslation.level} · {activeTranslation.grammarFocus}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EAEEF6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#24114E] transition-all duration-300"
                    style={{
                      width: `${((transIndex + 1) / translationPrompts.length) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-[#5E6178]">
                  Dịch câu tiếng Việt dưới đây sang tiếng Anh tự nhiên:
                </p>
                <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] px-4 py-3.5">
                  <p className="font-display text-base sm:text-lg font-semibold text-[#19172E] leading-relaxed">
                    “{activeTranslation.sentenceVi}”
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="placement-translation-input"
                  className="block text-xs font-medium text-[#5E6178]"
                >
                  Bản dịch tiếng Anh của bạn
                </label>
                <textarea
                  id="placement-translation-input"
                  rows={3}
                  value={currentTranslationValue}
                  onChange={(e) =>
                    setTranslations((prev) => ({
                      ...prev,
                      [transIndex]: e.target.value,
                    }))
                  }
                  placeholder="Nhập câu tiếng Anh tương ứng..."
                  className="w-full rounded-2xl border border-[#E2E6F2] bg-[#F8F9FD] px-4 py-3 text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] resize-none"
                />
              </div>

              <div className="pt-1 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (transIndex === 0) {
                      setStage('grammar');
                    } else {
                      setTransIndex((i) => Math.max(0, i - 1));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#24114E] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{transIndex === 0 ? 'Về Ngữ pháp' : 'Câu trước'}</span>
                </button>

                {transIndex < translationPrompts.length - 1 ? (
                  <button
                    type="button"
                    disabled={!currentTranslationValue.trim()}
                    onClick={() =>
                      setTransIndex((i) =>
                        Math.min(translationPrompts.length - 1, i + 1)
                      )
                    }
                    className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Câu tiếp theo</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={answeredTranslationCount < translationPrompts.length}
                    onClick={handleEnterDialogueStage}
                    className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Sang phần Hội thoại</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* PART 3: DIALOGUE WITH SELECTED AI TUTOR (4 QUESTIONS) */}
          {stage === 'dialogue' && (
            <div className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAEEF6]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <TutorAvatar
                    src={tutor.avatarUrl}
                    name={tutor.name}
                    sizeClass="w-9 h-9"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-sm font-semibold text-[#19172E] truncate">
                      Hội thoại ngắn cùng {tutor.name}
                    </p>
                    <p className="text-[11px] text-[#6E7187] truncate">
                      Trả lời 4 câu hỏi bằng cách gõ hoặc nói qua micro
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#EBE1FE] text-[#24114E] text-[11px] font-semibold font-mono tabular-nums shrink-0">
                  {Math.min(TOTAL_DIALOGUE_QUESTIONS, dialogueAnswers.length)}/
                  {TOTAL_DIALOGUE_QUESTIONS}
                </span>
              </div>

              <div
                ref={dialogueListRef}
                className="max-h-[44dvh] min-h-[210px] overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden space-y-3 py-1"
              >
                {dialogueMessages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#EBE1FE] text-[#1E1B3A] px-3.5 py-2 text-sm leading-snug">
                          <p className="break-words">{msg.text}</p>
                          <p className="mt-1 text-[10px] text-[#6E7187] text-right">
                            {msg.viaVoice ? 'Trả lời bằng giọng nói' : 'Trả lời bằng chữ'}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  const hintOpen = Boolean(revealedHints[msg.id]);

                  return (
                    <div key={msg.id} className="flex items-start gap-2 max-w-[88%]">
                      <TutorAvatar
                        src={tutor.avatarUrl}
                        name={tutor.name}
                        sizeClass="w-7 h-7 mt-0.5"
                      />
                      <div className="flex-1 min-w-0 rounded-2xl rounded-bl-sm bg-[#F4F6FB] border border-[#E5E9F3] px-3.5 py-2.5 space-y-2">
                        <p className="text-sm text-[#19172E] leading-relaxed break-words">
                          {msg.text}
                        </p>

                        {hintOpen && msg.textViHint && (
                          <p className="pt-2 border-t border-[#E2E6F2] text-xs text-[#5E6178] leading-snug">
                            {msg.textViHint}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          {onPlayPromptAudio ? (
                            <button
                              type="button"
                              onClick={() => onPlayPromptAudio(msg.id, msg.text)}
                              aria-label="Nghe câu hỏi"
                              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#EAEEF6] cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Nghe</span>
                            </button>
                          ) : (
                            <span />
                          )}

                          {msg.textViHint && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedHints((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              aria-label={hintOpen ? 'Ẩn dịch' : 'Dịch nghĩa'}
                              className="w-8 h-8 rounded-full bg-white border border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer"
                            >
                              <Languages className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isTranscribing && (
                  <div className="flex justify-end">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#EBE1FE] px-4 py-2 text-xs font-medium text-[#24114E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nhận diện giọng nói...</span>
                    </div>
                  </div>
                )}

                {isLoadingTurn && (
                  <div className="flex items-center gap-2">
                    <TutorAvatar
                      src={tutor.avatarUrl}
                      name={tutor.name}
                      sizeClass="w-7 h-7"
                    />
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] px-4 py-2 text-xs text-[#5E6178]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#24114E]" />
                      <span>{tutor.name} đang đặt câu hỏi...</span>
                    </div>
                  </div>
                )}

                {isEvaluating && (
                  <div className="rounded-2xl bg-[#EBE1FE]/70 border border-[#9E77ED]/40 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-[#24114E]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      Đang tổng hợp cả 3 phần và đánh giá trình độ CEFR của bạn...
                    </span>
                  </div>
                )}
              </div>

              {(dialogueError || evalError) && (
                <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-4 py-3 text-xs text-[#7D311B] flex items-center justify-between gap-3 flex-wrap">
                  <span className="min-w-0 break-words">{evalError || dialogueError}</span>
                  {evalError ? (
                    <button
                      type="button"
                      onClick={() => void evaluateAllAnswers(dialogueAnswers)}
                      className="font-semibold text-[#24114E] hover:underline shrink-0 cursor-pointer"
                    >
                      Thử chấm lại
                    </button>
                  ) : dialogueMessages.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => void requestTutorTurn(1, [])}
                      className="font-semibold text-[#24114E] hover:underline shrink-0 cursor-pointer"
                    >
                      Tải lại câu hỏi
                    </button>
                  ) : dialogueAnswers.length < TOTAL_DIALOGUE_QUESTIONS &&
                    dialogueMessages[dialogueMessages.length - 1]?.role === 'user' ? (
                    <button
                      type="button"
                      onClick={() =>
                        void requestTutorTurn(
                          dialogueAnswers.length + 1,
                          dialogueMessages.map((m) => ({ role: m.role, text: m.text }))
                        )
                      }
                      className="font-semibold text-[#24114E] hover:underline shrink-0 cursor-pointer"
                    >
                      Thử lại
                    </button>
                  ) : null}
                </div>
              )}

              {/* Composer for answering tutor question */}
              {dialogueAnswers.length < TOTAL_DIALOGUE_QUESTIONS && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitDialogueAnswer(dialogueInput, false);
                  }}
                  className="pt-2 border-t border-[#EAEEF6] flex items-end gap-2.5"
                >
                  {isRecording ? (
                    <RecordingBar
                      formattedTime={formatTimer(recordingSeconds)}
                      onCancel={handleCancelRecording}
                      onSend={handleStopRecording}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!awaitingUserReply || isTranscribing}
                        onClick={() => void handleStartRecording()}
                        aria-label="Trả lời bằng giọng nói"
                        className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[linear-gradient(180deg,#06040b_0%,#0f0720_58%,#220d48_100%)] border border-[#9d5cff] text-white shadow-[inset_0_-4px_10px_-2px_rgba(168,85,247,0.72),0_2px_8px_rgba(147,51,234,0.28)] disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                      >
                        <Mic className="w-4.5 h-4.5 text-[#e9d5ff] fill-[#a855f7]/45 shrink-0" />
                      </button>

                      <textarea
                        rows={1}
                        value={dialogueInput}
                        onChange={(e) => setDialogueInput(e.target.value)}
                        disabled={!awaitingUserReply || isTranscribing}
                        placeholder="Gõ câu trả lời tiếng Anh..."
                        className="flex-1 min-w-0 min-h-[44px] max-h-24 resize-none rounded-[22px] border border-[#E2E6F2] bg-[#F4F6FB] px-4 py-2.5 text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] disabled:opacity-60"
                      />

                      <button
                        type="submit"
                        disabled={
                          !dialogueInput.trim() ||
                          !awaitingUserReply ||
                          isTranscribing
                        }
                        aria-label="Gửi câu trả lời"
                        className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[radial-gradient(circle_at_center,#fb923c_0%,#EE7D4D_65%,#c2410c_100%)] border border-[#fdba74] text-white shadow-[inset_0_-4px_10px_-1px_rgba(251,146,60,0.7),inset_0_2px_4px_rgba(255,255,255,0.45),0_2px_8px_rgba(238,125,77,0.3)] disabled:opacity-40 disabled:cursor-not-allowed shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="w-5 h-5 text-white" />
                      </button>
                    </>
                  )}
                </form>
              )}
            </div>
          )}

          {/* RESULT VIEW */}
          {stage === 'result' && evalResult && (
            <div className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-5 sm:p-7 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center mx-auto">
                  <Award className="w-7 h-7" />
                </div>
                <p className="text-xs font-medium text-[#6E7187]">
                  Trình độ CEFR của bạn
                </p>
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FDE5D8] border border-[#FAD4C2] text-[#8A361A] font-display text-xl font-bold">
                  <span>{evalResult.cefrLevel}</span>
                  <span className="text-sm font-medium">
                    ·{' '}
                    {LEVEL_LABELS[evalResult.cefrLevel].labelVi.replace(
                      /^A1\s*·\s*|^A2\s*·\s*|^B1\s*·\s*|^B2\s*·\s*/,
                      ''
                    )}
                  </span>
                </div>
                {evalResult.summaryVi && (
                  <p className="text-xs sm:text-sm text-[#35334A] max-w-lg mx-auto leading-relaxed pt-1">
                    {evalResult.summaryVi}
                  </p>
                )}
              </div>

              {/* 3 Scores out of 10 */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] p-3 min-w-0">
                  <p className="text-[11px] text-[#6E7187] truncate">Từ vựng</p>
                  <p className="font-display text-xl sm:text-2xl font-bold text-[#24114E] tabular-nums mt-0.5">
                    {evalResult.scores.vocab}
                    <span className="text-xs font-medium text-[#6E7187]">/10</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] p-3 min-w-0">
                  <p className="text-[11px] text-[#6E7187] truncate">Ngữ pháp</p>
                  <p className="font-display text-xl sm:text-2xl font-bold text-[#2563EB] tabular-nums mt-0.5">
                    {evalResult.scores.grammar}
                    <span className="text-xs font-medium text-[#6E7187]">/10</span>
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] p-3 min-w-0">
                  <p className="text-[11px] text-[#6E7187] truncate">Phản xạ nói</p>
                  <p className="font-display text-xl sm:text-2xl font-bold text-[#EE7D4D] tabular-nums mt-0.5">
                    {evalResult.scores.speakingReflex}
                    <span className="text-xs font-medium text-[#6E7187]">/10</span>
                  </p>
                </div>
              </div>

              {/* Strengths (2-3 items) */}
              {evalResult.strengths.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#115E3B] shrink-0" />
                    <h3 className="font-display text-sm font-semibold text-[#19172E]">
                      Điểm mạnh nổi bật
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {evalResult.strengths.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-[#E7F8F0]/65 border border-[#BEEAD4] px-3.5 py-2.5 space-y-1"
                      >
                        <p className="text-xs sm:text-sm text-[#19172E] leading-snug">
                          {item.pointVi}
                        </p>
                        {item.exampleEn && (
                          <p className="text-xs font-medium text-[#115E3B] break-words">
                            Ví dụ: “{item.exampleEn}”
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Focus points (2-3 items) */}
              {evalResult.focusPoints.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#8A361A] shrink-0" />
                    <h3 className="font-display text-sm font-semibold text-[#19172E]">
                      Điểm cần tập trung cải thiện
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {evalResult.focusPoints.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-[#FFF4EE] border border-[#FAD4C2] px-3.5 py-2.5 space-y-1"
                      >
                        <p className="text-xs sm:text-sm text-[#19172E] leading-snug">
                          {item.pointVi}
                        </p>
                        {item.exampleEn && (
                          <p className="text-xs font-medium text-[#8A361A] break-words">
                            Ví dụ gợi ý: “{item.exampleEn}”
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                <p className="text-center text-xs text-[#115E3B] font-medium">
                  Đã cập nhật trình độ hiện tại thành {evalResult.cefrLevel} và lưu vào lịch sử kiểm tra.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full h-11 px-5 rounded-full bg-[#24114E] text-white text-sm font-medium hover:bg-[#311869] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Hoàn tất</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
