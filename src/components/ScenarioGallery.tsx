import { useState } from 'react';
import { ArrowRight, MessageSquarePlus, Shuffle } from 'lucide-react';
import { DAILY_SCENARIOS, createRandomScenario } from '../data/scenarios';
import { DailyScenario } from '../types';

interface ScenarioGalleryProps {
  activeScenarioId: string;
  onSelectScenario: (scenario: DailyScenario) => void;
}

const CATEGORY_LABELS: Record<DailyScenario['category'], string> = {
  daily: 'Hằng ngày',
  social: 'Bạn bè',
  work: 'Công sở',
  travel: 'Du lịch',
};

const PASTEL_SURFACES = [
  { bg: 'bg-[#CEE4FA]', bar: 'bg-[#61A6EC]', progress: 'w-3/4' },
  { bg: 'bg-[#E7E2FA]', bar: 'bg-[#9E77ED]', progress: 'w-2/3' },
  { bg: 'bg-[#FAD4C2]', bar: 'bg-[#EE7D4D]', progress: 'w-4/5' },
];

export function ScenarioGallery({
  activeScenarioId,
  onSelectScenario,
}: ScenarioGalleryProps) {
  const [customTopic, setCustomTopic] = useState('');

  const handleStartCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customTopic.trim();
    if (!trimmed) return;

    const customScenario: DailyScenario = {
      id: `custom-${Date.now()}`,
      titleVi: trimmed,
      titleEn: trimmed,
      contextVi: `Cuộc trò chuyện thực tế xoay quanh chủ đề: ${trimmed}.`,
      contextEn: `A natural daily English conversation about: ${trimmed}.`,
      category: 'daily',
      starterPromptEn: '',
    };
    setCustomTopic('');
    onSelectScenario(customScenario);
  };

  return (
    <div className="space-y-4">
      {/* (a) Dark Full-Width Surprise Card */}
      <button
        type="button"
        onClick={() => onSelectScenario(createRandomScenario())}
        className="group w-full text-left rounded-3xl bg-[#24114E] text-white p-5 sm:p-6 transition-all hover:bg-[#311869] active:scale-[0.99] flex items-center justify-between gap-4 cursor-pointer shadow-[0_12px_28px_rgba(36,17,78,0.16)]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-white/12 text-[#EBE1FE] flex items-center justify-center shrink-0">
            <Shuffle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Bất ngờ cho tôi
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-white/80">
              Chọn ngẫu nhiên một tình huống để nói ngay
            </p>
          </div>
        </div>
        <ArrowRight className="w-5 h-5 text-white/80 group-hover:translate-x-0.5 transition-transform shrink-0" />
      </button>

      {/* (b) 4 Scenario Cards Grid (1 col phone, 2 col tablet/desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {DAILY_SCENARIOS.map((scenario, idx) => {
          const isActive = scenario.id === activeScenarioId;
          const theme = PASTEL_SURFACES[idx % PASTEL_SURFACES.length];
          return (
            <button
              key={scenario.id}
              type="button"
              onClick={() => onSelectScenario(scenario)}
              className={`group text-left rounded-2xl ${theme.bg} p-5 transition-all flex flex-col justify-between min-h-[168px] cursor-pointer active:scale-[0.98] ${
                isActive ? 'ring-2 ring-[#24114E]' : 'hover:brightness-[0.98]'
              }`}
            >
              <div>
                <div className="inline-flex flex-wrap items-center gap-1.5 max-w-full rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-[#19172E]">
                  <span>{CATEGORY_LABELS[scenario.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#5E6178]">{scenario.titleEn}</span>
                </div>

                <h3 className="mt-3 font-display text-lg font-semibold text-[#19172E] leading-snug">
                  {scenario.titleVi}
                </h3>
                <p className="mt-1.5 text-xs text-[#3C3A52] leading-relaxed line-clamp-2">
                  {scenario.contextVi}
                </p>
              </div>

              <div className="mt-4 pt-3 flex items-center justify-between gap-3">
                <div className="flex-1 h-1.5 rounded-full bg-black/10 overflow-hidden">
                  <div className={`h-full rounded-full ${theme.bar} ${theme.progress}`} />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#24114E] whitespace-nowrap shrink-0">
                  <span>{isActive ? 'Đang mở' : 'Nói ngay'}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* (c) Small Custom Topic Form */}
      <form
        onSubmit={handleStartCustom}
        className="rounded-3xl bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_12px_32px_rgba(36,17,78,0.05)] p-4 sm:p-5 space-y-2.5"
      >
        <label
          htmlFor="custom-topic-input"
          className="block font-display text-sm font-semibold text-[#19172E]"
        >
          Hoặc tự chọn chủ đề
        </label>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            id="custom-topic-input"
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Ví dụ: Kể về bộ phim vừa xem, phỏng vấn xin việc, đi khám bác sĩ..."
            className="flex-1 h-11 min-w-0 rounded-full border border-[#E2E6F2] bg-[#F4F6FB] px-4 text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED]"
          />
          <button
            type="submit"
            disabled={!customTopic.trim()}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[#24114E] text-white text-sm font-medium hover:bg-[#311869] active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Bắt đầu</span>
          </button>
        </div>
      </form>
    </div>
  );
}
