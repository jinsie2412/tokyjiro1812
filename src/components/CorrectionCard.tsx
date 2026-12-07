import { Bookmark, CheckCircle2, Edit3, Volume2 } from 'lucide-react';
import { InteractiveEnglishText } from '../context/WordLookupContext';
import { NotebookSource, PhraseKind, TurnCorrection } from '../types';

interface CorrectionCardProps {
  originalUserText: string;
  correction: TurnCorrection;
  isPlayingAudio: boolean;
  isSaved: boolean;
  isPhraseSaved: (phraseEn: string) => boolean;
  onPlayCorrected: (text: string) => void;
  onSavePhrase: (
    phraseEn: string,
    meaningVi: string,
    originalWrong: string,
    noteVi: string,
    scenarioTitleVi?: string,
    meta?: {
      kind?: PhraseKind;
      pos?: string;
      topicCategory?: string;
      source?: NotebookSource;
      contextSentence?: string;
    }
  ) => void;
}

export function CorrectionCard({
  originalUserText,
  correction,
  isPlayingAudio,
  isSaved,
  isPhraseSaved,
  onPlayCorrected,
  onSavePhrase,
}: CorrectionCardProps) {
  const upgradeSaved = correction.naturalAlternative
    ? isPhraseSaved(correction.naturalAlternative)
    : false;

  if (!correction.hasMistake) {
    const hasUpgrade =
      Boolean(correction.naturalAlternative?.trim()) &&
      correction.naturalAlternative.trim().toLowerCase() !==
        originalUserText.trim().toLowerCase();

    return (
      <div className="mt-1.5 rounded-2xl border border-[#CEE4FA] bg-[#CEE4FA]/45 px-3 py-2 text-[11.5px] leading-snug text-[#19172E] max-w-[85%] sm:max-w-[72%] ml-auto space-y-1.5">
        <div className="flex items-start gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#24114E] shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-[#24114E]">Chuẩn tự nhiên</span>
            {correction.encouragementVi && (
              <>
                <span className="mx-1 text-[#6E7187]" aria-hidden="true">·</span>
                <span className="text-[#3C3A52]">{correction.encouragementVi}</span>
              </>
            )}
          </div>
        </div>
        {hasUpgrade && (
          <div className="pt-1.5 border-t border-[#CEE4FA] flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold text-[#24114E]">Gợi ý nâng cấp: </span>
              <span className="text-[#24114E] font-medium">
                “<InteractiveEnglishText text={correction.naturalAlternative} />”
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onPlayCorrected(correction.naturalAlternative)}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-medium bg-white/95 border border-[#E2E6F2] text-[#24114E] hover:bg-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className={`w-3 h-3 ${isPlayingAudio ? 'text-[#EE7D4D]' : ''}`} />
                <span>Nghe</span>
              </button>
              <button
                type="button"
                onClick={() =>
                    onSavePhrase(
                      correction.naturalAlternative,
                      correction.sentenceMeaningVi?.trim() || '',
                      '',
                      '',
                      undefined,
                      {
                        kind: 'sentence',
                        source: 'chat',
                        contextSentence: correction.naturalAlternative,
                      }
                    )
                }
                aria-label={upgradeSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                aria-pressed={upgradeSaved}
                title={upgradeSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                  upgradeSaved
                    ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                    : 'bg-white/95 border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 transition-transform ${
                    upgradeSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-1.5 rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8]/65 p-3 text-xs text-[#19172E] max-w-[85%] sm:max-w-[72%] ml-auto">
      <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-[#FAD4C2]">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#24114E]">
          <Edit3 className="w-3 h-3 text-[#EE7D4D] shrink-0" />
          <span>Gợi ý sửa nhẹ</span>
        </div>
        <button
          type="button"
          onClick={() => onPlayCorrected(correction.correctedSentence)}
          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-medium bg-white/95 border border-[#E2E6F2] text-[#24114E] hover:bg-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Volume2 className={`w-3 h-3 ${isPlayingAudio ? 'text-[#EE7D4D]' : ''}`} />
          <span>{isPlayingAudio ? 'Đang đọc' : 'Nghe'}</span>
        </button>
      </div>

      <div className="mt-2 space-y-1.5">
        <div className="flex items-baseline gap-1.5 text-[11.5px]">
          <span className="text-[#6E7187] w-14 shrink-0">Bạn nói:</span>
          <span className="text-[#9E4730] line-through decoration-[#EE7D4D]">
            {originalUserText}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[12.5px]">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="text-[11.5px] text-[#6E7187] w-14 shrink-0">Nên nói:</span>
            <span className="font-semibold text-[#24114E]">
              <InteractiveEnglishText text={correction.correctedSentence} />
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onSavePhrase(
                correction.correctedSentence,
                correction.sentenceMeaningVi?.trim() || '',
                '',
                '',
                undefined,
                {
                  kind: 'sentence',
                  source: 'chat',
                  contextSentence: correction.correctedSentence,
                }
              )
            }
            aria-label={isSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
            aria-pressed={isSaved}
            title={isSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
            className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
              isSaved
                ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                : 'bg-white/95 border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 transition-transform ${
                isSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
              }`}
            />
          </button>
        </div>
        {correction.naturalAlternative &&
          correction.naturalAlternative.trim().toLowerCase() !==
            correction.correctedSentence.trim().toLowerCase() && (
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-[#6E7187] w-14 shrink-0">Tự nhiên:</span>
                <span className="text-[#3A2B6B] font-medium">
                  “<InteractiveEnglishText text={correction.naturalAlternative} />”
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSavePhrase(
                    correction.naturalAlternative,
                    correction.sentenceMeaningVi?.trim() || '',
                    '',
                    '',
                    undefined,
                    {
                      kind: 'sentence',
                      source: 'chat',
                      contextSentence: correction.naturalAlternative,
                    }
                  )
                }
                aria-label={upgradeSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                aria-pressed={upgradeSaved}
                title={upgradeSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                  upgradeSaved
                    ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                    : 'bg-white/95 border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                }`}
              >
                <Bookmark
                  className={`w-3.5 h-3.5 transition-transform ${
                    upgradeSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                  }`}
                />
              </button>
            </div>
          )}
      </div>

      {correction.mistakeBreakdown.length > 0 && (
        <ul className="mt-2 pt-2 border-t border-[#FAD4C2] space-y-1">
          {correction.mistakeBreakdown.map((item, idx) => (
            <li key={idx} className="text-[11.5px] leading-snug text-[#35334A]">
              <span className="font-medium text-[#9E4730]">{item.original}</span>
              <span className="mx-1 text-[#6E7187]" aria-hidden="true">→</span>
              <span className="font-semibold text-[#24114E]">
                <InteractiveEnglishText text={item.correction} />
              </span>
              <span className="mx-1 text-[#6E7187]" aria-hidden="true">·</span>
              <span>{item.explanationVi}</span>
            </li>
          ))}
        </ul>
      )}

      {correction.encouragementVi && (
        <p className="mt-1.5 text-[11.5px] text-[#473F57] leading-snug">
          {correction.encouragementVi}
        </p>
      )}
    </div>
  );
}
