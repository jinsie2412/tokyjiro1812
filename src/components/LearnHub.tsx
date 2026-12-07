import { useState } from 'react';
import { GraduationCap, MessageSquare } from 'lucide-react';
import { DailyScenario, LevelId } from '../types';
import { GrammarSection } from './GrammarSection';
import { ScenarioGallery } from './ScenarioGallery';

type LearnHubSection = 'scenarios' | 'grammar';

interface LearnHubProps {
  activeScenarioId: string;
  onSelectScenario: (scenario: DailyScenario) => void;
  grammarLevel: LevelId;
  onChangeGrammarLevel: (level: LevelId) => void;
  playingId: string | null;
  loadingAudioId: string | null;
  onPlayAudio: (id: string, text: string) => void;
}

export function LearnHub({
  activeScenarioId,
  onSelectScenario,
  grammarLevel,
  onChangeGrammarLevel,
  playingId,
  loadingAudioId,
  onPlayAudio,
}: LearnHubProps) {
  const [section, setSection] = useState<LearnHubSection>('scenarios');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#19172E] tracking-tight">
          Chủ đề
        </h1>

        {/* 2-section Segmented Control */}
        <div
          role="tablist"
          aria-label="Phân mục học tập"
          className="w-full md:w-auto md:min-w-[260px] grid grid-cols-2 gap-1 rounded-full bg-white/85 border border-[#E2E6F2] p-1"
        >
          {(
            [
              { id: 'scenarios', label: 'Tình huống', Icon: MessageSquare },
              { id: 'grammar', label: 'Ngữ pháp', Icon: GraduationCap },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#24114E] text-white'
                    : 'text-[#5E6178] hover:text-[#19172E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {section === 'scenarios' && (
        <ScenarioGallery
          activeScenarioId={activeScenarioId}
          onSelectScenario={onSelectScenario}
        />
      )}

      {section === 'grammar' && (
        <GrammarSection
          level={grammarLevel}
          onChangeLevel={onChangeGrammarLevel}
          playingId={playingId}
          loadingAudioId={loadingAudioId}
          onPlayAudio={onPlayAudio}
        />
      )}
    </div>
  );
}
