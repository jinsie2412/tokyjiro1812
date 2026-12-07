import { ArrowUp, X } from 'lucide-react';

interface RecordingBarProps {
  formattedTime: string;
  onCancel: () => void;
  onSend: () => void;
}

const RECORDING_WAVE_HEIGHTS = [
  7, 13, 6, 16, 10, 17, 9, 14, 7, 15, 9, 12,
  8, 14, 8, 11, 15, 9, 13, 7, 16, 10, 14, 8,
  11, 15, 7, 13, 9, 16, 10, 14, 8, 12, 15, 9,
  13, 7, 15, 10, 14, 8, 12, 9,
];

export function RecordingBar({
  formattedTime,
  onCancel,
  onSend,
}: RecordingBarProps) {
  return (
    <div className="w-full h-10 my-0.5 rounded-full bg-[#FDE5D8] px-2 py-1.5 flex items-center gap-2.5">
      <button
        type="button"
        onClick={onCancel}
        aria-label="Hủy ghi âm"
        title="Hủy ghi âm"
        className="w-7 h-7 rounded-full bg-[#EE7D4D] hover:bg-[#E06B3B] text-white flex items-center justify-center shrink-0 shadow-xs active:scale-[0.95] transition-all cursor-pointer"
      >
        <X className="w-3.5 h-3.5 stroke-[2.25]" />
      </button>

      <div
        className="flex-1 min-w-0 flex items-center justify-between h-4 overflow-hidden px-0.5"
        aria-hidden="true"
      >
        {RECORDING_WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            style={{
              height: `${h}px`,
              animationDelay: `${(i % 8) * 95}ms`,
            }}
            className={`w-[2px] rounded-full animate-pulse shrink-0 ${
              i >= 24 ? 'hidden sm:block' : ''
            } ${i < 16 || (i >= 24 && i < 32) ? 'bg-[#473F57]' : 'bg-[#C9B3AB]'}`}
          />
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="tabular-nums text-xs font-normal text-[#473F57]">
          {formattedTime}
        </span>

        <button
          type="button"
          onClick={onSend}
          aria-label="Gửi ghi âm"
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#EE7D4D] hover:bg-[#E06B3B] text-white text-[11px] font-medium shadow-xs active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowUp className="w-3 h-3 stroke-[2.25]" />
          <span>Gửi</span>
        </button>
      </div>
    </div>
  );
}
