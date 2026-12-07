import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Loader2,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { GRAMMAR_LESSONS } from '../data/grammarLessons';
import { GrammarLesson, GrammarQuizQuestion, LevelId } from '../types';

interface GrammarSectionProps {
  level: LevelId;
  onChangeLevel: (level: LevelId) => void;
  playingId: string | null;
  loadingAudioId: string | null;
  onPlayAudio: (id: string, text: string) => void;
}

const GRAMMAR_LEVELS: { id: LevelId; label: string }[] = [
  { id: 'A1', label: 'A1 · Căn bản' },
  { id: 'A2', label: 'A2 · Nền tảng' },
  { id: 'B1', label: 'B1 · Trung cấp' },
  { id: 'B2', label: 'B2 · Chuyên sâu' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function GrammarSection({
  level: selectedLevel,
  onChangeLevel,
  playingId,
  loadingAudioId,
  onPlayAudio,
}: GrammarSectionProps) {
  const lessonsForLevel = GRAMMAR_LESSONS.filter((l) => l.level === selectedLevel);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    lessonsForLevel[0]?.id ?? GRAMMAR_LESSONS[0].id
  );

  const activeLesson: GrammarLesson =
    lessonsForLevel.find((l) => l.id === selectedLessonId) ?? lessonsForLevel[0];

  const [quizQuestions, setQuizQuestions] = useState<GrammarQuizQuestion[]>([]);
  const [isLoadingQuiz, setIsLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    const first = GRAMMAR_LESSONS.find((l) => l.level === selectedLevel);
    if (first && !lessonsForLevel.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(first.id);
    }
  }, [selectedLevel, lessonsForLevel, selectedLessonId]);

  const handleSelectLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    setQuizQuestions([]);
    setSelectedAnswers({});
    setIsChecked(false);
    setQuizError(null);
  };

  const handleGenerateQuiz = async () => {
    if (!activeLesson || isLoadingQuiz) return;
    setIsLoadingQuiz(true);
    setQuizError(null);
    setSelectedAnswers({});
    setIsChecked(false);

    try {
      const res = await fetch('/api/grammar/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonTitle: activeLesson.titleVi,
          subtitleEn: activeLesson.subtitleEn,
          formula: activeLesson.formula,
          level: activeLesson.level,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không tạo được bài tập trắc nghiệm.');
      }
      setQuizQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setQuizError(
        err instanceof Error ? err.message : 'Lỗi kết nối khi tạo bài tập ngữ pháp.'
      );
    } finally {
      setIsLoadingQuiz(false);
    }
  };

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = isChecked
    ? quizQuestions.filter((q, idx) => selectedAnswers[idx] === q.correctIndex).length
    : 0;

  return (
    <div className="space-y-3">
      {/* Level Filter Controls (2 columns on phones, 4 columns on wider screens) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {GRAMMAR_LEVELS.map((lv) => {
          const active = selectedLevel === lv.id;
          return (
            <button
              key={lv.id}
              type="button"
              onClick={() => {
                onChangeLevel(lv.id);
                const first = GRAMMAR_LESSONS.find((l) => l.level === lv.id);
                if (first) handleSelectLesson(first.id);
              }}
              className={`w-full min-h-[34px] px-3 py-1.5 rounded-full text-[11px] font-medium transition-all flex items-center justify-center text-center cursor-pointer active:scale-[0.97] shadow-none ${
                active
                  ? 'bg-[#FDE5D8] text-[#8A361A] font-semibold border border-[#FAD4C2] shadow-none'
                  : 'bg-white/90 border border-[#E2E6F2] text-[#5E6178] hover:text-[#19172E]'
              }`}
            >
              {lv.label}
            </button>
          );
        })}
      </div>

      {/* Responsive Split: Lesson List + Lesson Detail & Quiz */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Lesson List */}
        <div className="lg:col-span-4 space-y-2.5">
          {lessonsForLevel.map((lesson, idx) => {
            const active = lesson.id === activeLesson.id;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => handleSelectLesson(lesson.id)}
                className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer active:scale-[0.99] ${
                  active
                    ? 'bg-[#EBE1FE]/85 border-[#9E77ED]/50 shadow-none'
                    : 'bg-white/85 border-white hover:border-[#E2E6F2]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#6E7187]">
                  <span className="font-mono tabular-nums">0{idx + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{lesson.subtitleEn}</span>
                </div>
                <p className="mt-1 font-display text-sm font-semibold text-[#19172E] leading-snug">
                  {lesson.titleVi}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Lesson Content + Quiz */}
        <div className="lg:col-span-8 space-y-4">
          <section className="rounded-3xl bg-white/90 backdrop-blur-md border border-white shadow-[0_12px_30px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#6E7187]">
                <span>Trình độ {activeLesson.level}</span>
                <span aria-hidden="true">·</span>
                <span>{activeLesson.subtitleEn}</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#19172E]">
                {activeLesson.titleVi}
              </h2>
            </div>

            <div className="rounded-2xl bg-[#F4F6FB] border border-[#E5E9F3] px-4 py-3">
              <p className="text-[11px] font-medium text-[#6E7187] mb-1">
                Công thức trọng tâm
              </p>
              <p className="font-mono text-xs sm:text-[13px] font-semibold text-[#24114E] leading-relaxed">
                {activeLesson.formula}
              </p>
            </div>

            <p className="text-sm text-[#35334A] leading-relaxed">
              {activeLesson.summaryVi}
            </p>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#19172E]">
                Điểm cần nhớ
              </p>
              <ul className="space-y-1.5">
                {activeLesson.keyPointsVi.map((point, i) => (
                  <li
                    key={i}
                    className="text-xs sm:text-[13px] text-[#454760] leading-relaxed flex items-start gap-2"
                  >
                    <span className="text-[#9E77ED] font-bold mt-0.5" aria-hidden="true">
                      •
                    </span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bilingual Examples */}
            <div className="pt-3 border-t border-[#EAEEF6] space-y-2.5">
              <p className="text-xs font-semibold text-[#19172E]">
                Ví dụ giao tiếp thực tế
              </p>
              <div className="space-y-2">
                {activeLesson.examples.map((ex, idx) => {
                  const audioKey = `grammar-ex-${activeLesson.id}-${idx}`;
                  const isPlaying = playingId === audioKey;
                  const isLoading = loadingAudioId === audioKey;
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] px-3.5 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-medium text-[#19172E]">
                          {ex.en}
                        </p>
                        <p className="text-xs text-[#6E7187]">{ex.vi}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayAudio(audioKey, ex.en)}
                        aria-label={`Nghe ví dụ ${ex.en}`}
                        className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          isPlaying
                            ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                            : 'bg-white border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6]'
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Common Mistake */}
            <div className="rounded-2xl bg-[#FFF4EE] border border-[#FAD4C2] px-4 py-3 text-xs text-[#7D311B] leading-relaxed">
              <span className="font-semibold text-[#24114E]">Lỗi hay gặp: </span>
              <span>{activeLesson.commonMistakeVi}</span>
            </div>

            {/* Quiz Trigger */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#5E6178]">
                <HelpCircle className="w-4 h-4 text-[#24114E]" />
                <span>Thực hành trắc nghiệm để nhớ lâu hơn</span>
              </div>
              <button
                type="button"
                onClick={() => void handleGenerateQuiz()}
                disabled={isLoadingQuiz}
                className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full bg-[#24114E] text-white text-xs sm:text-sm font-medium shadow-[0_6px_16px_rgba(36,17,78,0.2)] hover:bg-[#311869] active:scale-[0.98] disabled:opacity-55 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoadingQuiz ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo câu hỏi...</span>
                  </>
                ) : quizQuestions.length > 0 ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Tạo đề trắc nghiệm mới</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    <span>Tạo bài tập trắc nghiệm</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {quizError && (
            <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-4 py-3 text-xs text-[#7D311B] flex items-center justify-between gap-3">
              <span className="min-w-0">{quizError}</span>
              <button
                type="button"
                onClick={() => void handleGenerateQuiz()}
                className="font-semibold text-[#24114E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Quiz Questions Panel */}
          {quizQuestions.length > 0 && (
            <section className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_12px_30px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EAEEF6]">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#19172E]">
                    Bài tập trắc nghiệm: {activeLesson.titleVi}
                  </h3>
                  <p className="text-xs text-[#6E7187]">
                    {isChecked
                      ? `Kết quả: đúng ${correctCount}/${quizQuestions.length} câu`
                      : `Chọn đáp án đúng cho ${quizQuestions.length} câu bên dưới (${answeredCount}/${quizQuestions.length} đã chọn)`}
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {quizQuestions.map((q, qIdx) => {
                  const chosen = selectedAnswers[qIdx];
                  const isCorrect = chosen === q.correctIndex;

                  return (
                    <div
                      key={qIdx}
                      className="pb-5 border-b border-[#EAEEF6] last:border-b-0 last:pb-0 space-y-3"
                    >
                      <p className="text-sm font-medium text-[#19172E] leading-relaxed">
                        <span className="font-mono tabular-nums text-[#6E7187] mr-1.5">
                          Câu {qIdx + 1}.
                        </span>
                        {q.questionEn}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isRightOption = optIdx === q.correctIndex;

                          let btnClass =
                            'bg-[#F8F9FD] border-[#E2E6F2] text-[#19172E] hover:border-[#9E77ED]';

                          if (!isChecked && isSelected) {
                            btnClass =
                              'bg-[#24114E] border-[#24114E] text-white shadow-xs';
                          } else if (isChecked) {
                            if (isRightOption) {
                              btnClass =
                                'bg-[#E7F8F0] border-[#82D4AA] text-[#115E3B] font-semibold';
                            } else if (isSelected && !isRightOption) {
                              btnClass =
                                'bg-[#FFF4EE] border-[#F0A485] text-[#8A361A]';
                            } else {
                              btnClass =
                                'bg-[#F8F9FD] border-[#EAEEF6] text-[#8E92A8]';
                            }
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isChecked}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [qIdx]: optIdx,
                                }))
                              }
                              className={`text-left px-3.5 py-2.5 rounded-2xl border text-xs sm:text-[13px] transition-all flex items-center gap-2 ${btnClass} ${
                                isChecked ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
                              }`}
                            >
                              <span className="font-mono font-semibold shrink-0">
                                {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                              </span>
                              <span className="min-w-0">{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {isChecked && (
                        <div
                          className={`rounded-2xl border px-3.5 py-2.5 flex items-start gap-2 text-xs leading-relaxed ${
                            isCorrect
                              ? 'bg-[#E7F8F0]/75 border-[#BFE8D4] text-[#115E3B]'
                              : 'bg-[#FFF4EE]/85 border-[#FAD4C2] text-[#8A361A]'
                          }`}
                        >
                          {isCorrect ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <span className="font-semibold">
                              {isCorrect
                                ? 'Chính xác'
                                : `Chưa đúng (Đáp án đúng: ${OPTION_LETTERS[q.correctIndex]})`}
                            </span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span>{q.explanationVi}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!isChecked ? (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={answeredCount < quizQuestions.length}
                    onClick={() => setIsChecked(true)}
                    className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full bg-[#24114E] text-white text-sm font-medium shadow-[0_6px_16px_rgba(36,17,78,0.2)] hover:bg-[#311869] active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    Kiểm tra kết quả
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAnswers({});
                      setIsChecked(false);
                    }}
                    className="min-h-[40px] px-4 rounded-full bg-white border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#F4F6FB] cursor-pointer"
                  >
                    Làm lại đề này
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGenerateQuiz()}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-[#EBE1FE] text-xs font-medium text-[#24114E] hover:bg-[#DFCEFD] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tạo đề mới</span>
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
