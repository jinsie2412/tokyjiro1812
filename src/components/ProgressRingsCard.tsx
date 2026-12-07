interface ProgressRingsCardProps {
  totalTurns: number;
  naturalTurns: number;
  correctedTurns: number;
  savedCount: number;
}

export function ProgressRingsCard({
  totalTurns,
  naturalTurns,
  correctedTurns,
  savedCount,
}: ProgressRingsCardProps) {
  const naturalPct = totalTurns > 0 ? Math.round((naturalTurns / totalTurns) * 100) : 0;
  const correctedPct = totalTurns > 0 ? Math.round((correctedTurns / totalTurns) * 100) : 0;
  const goalTarget = 10;
  const goalPct = Math.min(100, Math.round((totalTurns / goalTarget) * 100));

  const rings = [
    {
      radius: 54,
      pct: totalTurns === 0 ? 18 : Math.max(8, naturalPct),
      color: '#9E77ED',
    },
    {
      radius: 40,
      pct: totalTurns === 0 ? 12 : Math.max(8, correctedPct),
      color: '#EE7D4D',
    },
    {
      radius: 26,
      pct: totalTurns === 0 ? 10 : Math.max(8, goalPct),
      color: '#61A6EC',
    },
  ];

  return (
    <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_12px_32px_rgba(36,17,78,0.05)] p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-[#19172E]">
          Tiến độ buổi học
        </h2>
        <span className="text-xs text-[#6E7187] font-mono tabular-nums">
          {totalTurns}/{goalTarget} lượt
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <div className="space-y-3 min-w-0">
          <div className="flex items-start gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#9E77ED] mt-1.5 shrink-0" />
            <div>
              <div className="text-xs text-[#6E7187]">Câu chuẩn tự nhiên</div>
              <div className="font-display text-lg font-bold text-[#19172E] tabular-nums">
                {naturalPct}%{' '}
                <span className="text-xs font-normal text-[#6E7187]">({naturalTurns})</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EE7D4D] mt-1.5 shrink-0" />
            <div>
              <div className="text-xs text-[#6E7187]">Câu đã được sửa</div>
              <div className="font-display text-lg font-bold text-[#19172E] tabular-nums">
                {correctedPct}%{' '}
                <span className="text-xs font-normal text-[#6E7187]">({correctedTurns})</span>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#61A6EC] mt-1.5 shrink-0" />
            <div>
              <div className="text-xs text-[#6E7187]">Câu đã lưu sổ tay</div>
              <div className="font-display text-lg font-bold text-[#19172E] tabular-nums">
                {savedCount}
              </div>
            </div>
          </div>
        </div>

        {/* Concentric Multi-Ring SVG matching Project Completed widget */}
        <svg
          width="132"
          height="132"
          viewBox="0 0 132 132"
          className="shrink-0"
          aria-label="Biểu đồ vòng tròn tiến độ học tập"
        >
          {rings.map((ring, idx) => {
            const circumference = 2 * Math.PI * ring.radius;
            const dashOffset = circumference * (1 - ring.pct / 100);
            return (
              <g key={idx}>
                <circle
                  cx="66"
                  cy="66"
                  r={ring.radius}
                  fill="none"
                  stroke="#E7EBF3"
                  strokeWidth="9"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={ring.radius}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 66 66)"
                  className="transition-all duration-500"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
