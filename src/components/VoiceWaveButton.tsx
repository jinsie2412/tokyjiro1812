import { Loader2, Play, Square } from 'lucide-react';

interface VoiceWaveButtonProps {
  isPlaying: boolean;
  isLoading: boolean;
  label?: string;
  onClick: () => void;
}

const WAVE_HEIGHTS = [7, 13, 6, 16, 10, 17, 9, 14, 7, 15, 9, 12, 8, 14, 8, 11];

export function VoiceWaveButton({
  isPlaying,
  isLoading,
  label = 'Nghe phát âm',
  onClick,
}: VoiceWaveButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLoading}
      aria-label={isLoading ? 'Đang tải âm thanh' : isPlaying ? 'Dừng phát' : label}
      className="inline-flex items-center gap-2 rounded-full bg-[#FDE5D8] hover:bg-[#FAD9C8] active:scale-[0.98] px-2 py-1.5 transition-all cursor-pointer disabled:opacity-70"
    >
      <span className="w-7 h-7 rounded-full bg-[#EE7D4D] text-white flex items-center justify-center shrink-0 shadow-xs">
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : isPlaying ? (
          <Square className="w-3 h-3 fill-current" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        )}
      </span>

      <span className="flex items-center gap-[2.5px] h-4 pr-1.5" aria-hidden="true">
        {WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            style={{ height: `${h}px` }}
            className={`w-[2px] rounded-full transition-colors ${
              isPlaying
                ? i % 2 === 0
                  ? 'bg-[#24114E]'
                  : 'bg-[#EE7D4D]'
                : i < 9
                  ? 'bg-[#473F57]'
                  : 'bg-[#C9B3AB]'
            }`}
          />
        ))}
      </span>
    </button>
  );
}
