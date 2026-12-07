import { Check, Sparkles, X } from 'lucide-react';
import { NOTEBOOK_GROUPS } from '../data/store';
import { useScrollLock } from '../hooks/useScrollLock';
import { GroupId } from '../types';

interface GroupPickerSheetProps {
  isOpen: boolean;
  itemText: string;
  selectedGroups: GroupId[];
  isSpice: boolean;
  onChange: (nextGroups: GroupId[], nextIsSpice: boolean) => void;
  onClose: () => void;
}

export function GroupPickerSheet({
  isOpen,
  itemText,
  selectedGroups,
  isSpice,
  onChange,
  onClose,
}: GroupPickerSheetProps) {
  useScrollLock(isOpen);

  if (!isOpen) return null;

  const toggleGroup = (groupId: GroupId) => {
    const exists = selectedGroups.includes(groupId);
    if (exists) {
      onChange(
        selectedGroups.filter((g) => g !== groupId),
        isSpice
      );
      return;
    }
    if (selectedGroups.length >= 3) return;
    onChange([...selectedGroups, groupId], isSpice);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#19172E]/50 backdrop-blur-xs p-0 sm:p-4 overflow-hidden overscroll-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Phân loại nhóm sổ tay"
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-[#19172E]">
              Chọn nhóm lưu
            </h3>
            <p className="text-xs text-[#6E7187] truncate mt-0.5">
              “{itemText}” · Tối đa 3 nhóm ({selectedGroups.length}/3)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-full bg-[#F4F6FB] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {NOTEBOOK_GROUPS.map(({ id, label }) => {
            const selected = selectedGroups.includes(id);
            const atLimit = !selected && selectedGroups.length >= 3;
            return (
              <button
                key={id}
                type="button"
                disabled={atLimit}
                aria-pressed={selected}
                onClick={() => toggleGroup(id)}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  selected
                    ? 'bg-[#24114E] border-[#24114E] text-white'
                    : 'bg-[#F8F9FD] border-[#E2E6F2] text-[#19172E] hover:border-[#9E77ED]'
                }`}
              >
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[#EAEEF6]">
          <button
            type="button"
            role="switch"
            aria-checked={isSpice}
            onClick={() => onChange(selectedGroups, !isSpice)}
            className={`w-full rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition-all cursor-pointer ${
              isSpice
                ? 'bg-[#FDE5D8]/85 border-[#FAD4C2]'
                : 'bg-[#F8F9FD] border-[#E2E6F2] hover:border-[#FAD4C2]'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isSpice
                    ? 'bg-[#EE7D4D] text-white'
                    : 'bg-white border border-[#E2E6F2] text-[#EE7D4D]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-[#19172E]">
                  Spice Box
                </p>
                <p className="text-[11px] text-[#5E6178] leading-snug">
                  Cụm từ tự nhiên, thành ngữ giúp cách diễn đạt hay hơn
                </p>
              </div>
            </div>

            <span
              className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                isSpice ? 'bg-[#EE7D4D] justify-end' : 'bg-[#CFD5E6] justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-full bg-[#24114E] text-white text-sm font-medium hover:bg-[#311869] active:scale-[0.98] transition-all cursor-pointer"
        >
          Xong
        </button>
      </div>
    </div>
  );
}
