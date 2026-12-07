import { ClipboardCheck, TrendingUp } from 'lucide-react';
import { LEVEL_LABELS } from '../data/scenarios';
import { LevelId } from '../types';
import {
  ProgressAssessment,
  ProgressData,
  calculateTotalPoints,
  computeConversationOverview,
} from '../utils/progress';

interface ProgressSectionProps {
  currentLevel: LevelId;
  progress: ProgressData;
  savedPhrasesCount: number;
  savedVocabCount: number;
  savedSentenceCount: number;
  masteredCount: number;
  totalNotebookCount: number;
  onStartPlacementTest: () => void;
}

function formatAssessmentDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  });
}

function formatAssessmentFullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function AssessmentHistoryChart({
  assessments,
}: {
  assessments: ProgressAssessment[];
}) {
  const recent = assessments.slice(-8);

  if (recent.length === 0) {
    return (
      <div className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-5 text-center space-y-1.5">
        <p className="text-sm font-medium text-[#19172E]">
          Chưa có kết quả kiểm tra trình độ nào
        </p>
        <p className="text-xs text-[#6E7187]">
          Làm bài test đầu tiên để theo dõi trình độ CEFR, điểm ngữ pháp, từ vựng và phản xạ nói qua các lần kiểm tra.
        </p>
      </div>
    );
  }

  const width = 360;
  const height = 160;
  const padLeft = 28;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const getX = (idx: number) => {
    if (recent.length === 1) return padLeft + plotWidth / 2;
    return padLeft + (idx / (recent.length - 1)) * plotWidth;
  };
  const getY = (score: number) =>
    padTop + ((100 - Math.max(0, Math.min(100, score))) / 100) * plotHeight;

  const totalPoints = recent
    .map((item, idx) => `${getX(idx).toFixed(1)},${getY(item.total).toFixed(1)}`)
    .join(' ');
  const grammarPoints = recent
    .map((item, idx) => `${getX(idx).toFixed(1)},${getY(item.grammarScore).toFixed(1)}`)
    .join(' ');

  const pronEntries = recent
    .map((item, idx) =>
      item.pronScore !== null ? { idx, score: item.pronScore } : null
    )
    .filter((entry): entry is { idx: number; score: number } => entry !== null);

  const pronPoints = pronEntries
    .map((entry) => `${getX(entry.idx).toFixed(1)},${getY(entry.score).toFixed(1)}`)
    .join(' ');

  const latest = recent[recent.length - 1];
  const previous = recent.length >= 2 ? recent[recent.length - 2] : null;
  const delta = previous ? latest.total - previous.total : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[#19172E] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#19172E]" />
            <span>Tổng điểm ({latest.total})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#2563EB] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
            <span>Ngữ pháp ({latest.grammarScore})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#EE7D4D] font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EE7D4D]" />
            <span>
              Phản xạ nói ({latest.pronScore !== null ? latest.pronScore : '—'})
            </span>
          </span>
        </div>

        {delta !== null ? (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
              delta > 0
                ? 'bg-[#E7F8F0] text-[#115E3B]'
                : delta < 0
                  ? 'bg-[#FFF4EE] text-[#8A361A]'
                  : 'bg-[#F4F6FB] text-[#5E6178]'
            }`}
          >
            {delta > 0
              ? `+${delta} điểm so với lần trước`
              : delta < 0
                ? `${delta} điểm so với lần trước`
                : 'Không đổi so với lần trước'}
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full bg-[#F4F6FB] text-[#5E6178] text-[11px] font-medium">
            Lần kiểm tra đầu tiên ({latest.level})
          </span>
        )}
      </div>

      <div className="w-full overflow-hidden rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-40 sm:h-44 overflow-visible"
          role="img"
          aria-label="Biểu đồ lịch sử điểm 8 lần kiểm tra gần nhất"
        >
          {[0, 50, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E6F2"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#6E7187"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {recent.length > 1 && (
            <>
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={grammarPoints}
              />
              {pronEntries.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#EE7D4D"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pronPoints}
                />
              )}
              <polyline
                fill="none"
                stroke="#19172E"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={totalPoints}
              />
            </>
          )}

          {recent.map((item, idx) => {
            const x = getX(idx);
            return (
              <g key={item.id}>
                <circle
                  cx={x}
                  cy={getY(item.grammarScore)}
                  r="3"
                  fill="#2563EB"
                />
                {item.pronScore !== null && (
                  <circle
                    cx={x}
                    cy={getY(item.pronScore)}
                    r="3"
                    fill="#EE7D4D"
                  />
                )}
                <circle
                  cx={x}
                  cy={getY(item.total)}
                  r="3.8"
                  fill="#19172E"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                />
                <text
                  x={x}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#6E7187"
                >
                  {formatAssessmentDate(item.date)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function ProgressSection({
  currentLevel,
  progress,
  savedPhrasesCount,
  savedVocabCount,
  savedSentenceCount,
  masteredCount,
  totalNotebookCount,
  onStartPlacementTest,
}: ProgressSectionProps) {
  const totalPoints = calculateTotalPoints(progress, savedPhrasesCount);
  const overview = computeConversationOverview(progress.conversations);
  const hasTests = progress.assessments.length > 0;
  const recentAssessmentsList = [...progress.assessments].reverse().slice(0, 10);

  const verdictBadgeClass =
    overview.verdict === 'Đang tiến bộ'
      ? 'bg-[#E7F8F0] text-[#115E3B]'
      : overview.verdict === 'Cần luyện thêm'
        ? 'bg-[#FFF4EE] text-[#8A361A]'
        : overview.verdict === 'Ổn định'
          ? 'bg-[#EBE1FE] text-[#24114E]'
          : 'bg-[#EAEEF6] text-[#5E6178]';

  return (
    <div className="space-y-4">
      {/* Top Summary Card: Current Level, Total Points, Placement Test Trigger & Overview Tiles */}
      <section className="rounded-3xl bg-white/90 backdrop-blur-md border border-white shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#19172E]">
          Kiểm tra trình độ và tiến bộ
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#EBE1FE] text-[#24114E] flex items-center justify-center font-display text-lg font-bold shrink-0">
              {currentLevel}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#6E7187]">
                  Trình độ hiện tại:
                </span>
                <span className="font-display text-sm sm:text-base font-bold text-[#19172E]">
                  {LEVEL_LABELS[currentLevel].labelVi}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs sm:text-sm text-[#24114E] font-semibold">
                <TrendingUp className="w-4 h-4 text-[#9E77ED] shrink-0" />
                <span className="font-mono tabular-nums">
                  {totalPoints.toLocaleString('vi-VN')} điểm tích lũy
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-[#5E6178] tabular-nums">
                Đã thuộc {masteredCount}/{totalNotebookCount} mục
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartPlacementTest}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-full bg-[#24114E] text-white text-xs sm:text-sm font-medium hover:bg-[#311869] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>{hasTests ? 'Test lại' : 'Làm bài test trình độ'}</span>
          </button>
        </div>

        {/* 4 Redesigned Stat Tiles */}
        <div className="pt-3 border-t border-[#EAEEF6] space-y-2.5">
          <p className="text-xs font-semibold text-[#19172E]">
            Tổng quan 10 cuộc hội thoại gần nhất
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-3 min-w-0">
              <p className="text-[11px] text-[#6E7187] truncate">Từ đã lưu</p>
              <p className="mt-0.5 font-display text-xl font-bold text-[#24114E] tabular-nums">
                {savedVocabCount}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-3 min-w-0">
              <p className="text-[11px] text-[#6E7187] truncate">Câu đã lưu</p>
              <p className="mt-0.5 font-display text-xl font-bold text-[#EE7D4D] tabular-nums">
                {savedSentenceCount}
              </p>
            </div>
            <div className="col-span-2 rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-3 min-w-0 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-[#6E7187]">Câu không cần sửa</p>
                <p className="text-[11px] text-[#8E92A8] truncate">
                  {overview.recentMessages > 0
                    ? `${overview.recentMessages} câu trong ${overview.recentConversationCount} cuộc gần nhất`
                    : 'Chưa có câu hội thoại nào'}
                </p>
              </div>
              <p className="font-display text-xl font-bold text-[#115E3B] tabular-nums shrink-0">
                {overview.recentRate !== null ? `${overview.recentRate}%` : '—'}
              </p>
            </div>
            <div className="col-span-2 rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-3.5 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-[11px] font-medium text-[#6E7187]">
                  Đánh giá tiến bộ
                </p>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${verdictBadgeClass}`}
                >
                  {overview.verdict}
                </span>
              </div>
              <p className="text-xs text-[#35334A] leading-relaxed">
                {overview.summaryVi}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Assessment History Chart & List */}
      <section className="rounded-3xl bg-white/90 backdrop-blur-md border border-white shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[#19172E]">
            Lịch sử kiểm tra trình độ
          </h2>
          {hasTests && (
            <span className="text-xs text-[#6E7187] font-mono tabular-nums">
              {Math.min(8, progress.assessments.length)}/{progress.assessments.length} bài gần nhất
            </span>
          )}
        </div>

        <AssessmentHistoryChart assessments={progress.assessments} />

        {recentAssessmentsList.length > 0 && (
          <div className="pt-2 border-t border-[#EAEEF6] space-y-2">
            {recentAssessmentsList.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EBE1FE] text-[#24114E] font-display text-xs font-bold shrink-0">
                    {item.level}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#19172E] truncate">
                      {item.scores10
                        ? `Từ vựng ${item.scores10.vocab}/10 · Ngữ pháp ${item.scores10.grammar}/10 · Phản xạ ${item.scores10.speakingReflex}/10`
                        : `Tổng ${item.total} · Ngữ pháp ${item.grammarScore}`}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#6E7187] shrink-0">
                  {formatAssessmentFullDate(item.date)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
