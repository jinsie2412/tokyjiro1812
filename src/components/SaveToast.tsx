import { BookmarkCheck, Info, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { DeletedNotebookSnapshot, GROUP_LABEL_MAP } from '../data/store';
import { GroupId } from '../types';

export interface SaveToastState {
  id: string;
  variant: 'saved' | 'duplicate' | 'deleted' | 'imported';
  itemId?: string;
  itemText: string;
  groups: GroupId[];
  isSpice: boolean;
  importedCount?: number;
  deletedSnapshot?: DeletedNotebookSnapshot;
}

interface SaveToastProps {
  toast: SaveToastState | null;
  onOpenGroupSheet: (itemId: string) => void;
  onUndo: (itemId: string) => void;
  onUndoDelete?: (snapshot: DeletedNotebookSnapshot) => void;
  onDismiss: () => void;
}

export function SaveToast({
  toast,
  onOpenGroupSheet,
  onUndo,
  onUndoDelete,
  onDismiss,
}: SaveToastProps) {
  if (!toast) return null;

  if (toast.variant === 'imported') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] md:bottom-6 z-50 w-[calc(100vw-24px)] max-w-md pointer-events-auto"
      >
        <div className="rounded-2xl bg-[#19172E] text-white px-4 py-3 shadow-[0_12px_30px_rgba(25,23,46,0.28)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookmarkCheck className="w-4 h-4 text-[#DFCEFD] shrink-0" />
            <p className="text-xs sm:text-sm font-medium truncate">
              Đã nhập {toast.importedCount ?? 0} mục
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (toast.variant === 'deleted') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] md:bottom-6 z-50 w-[calc(100vw-24px)] max-w-md pointer-events-auto"
      >
        <div className="rounded-2xl bg-[#19172E] text-white px-4 py-3 shadow-[0_12px_30px_rgba(25,23,46,0.28)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trash2 className="w-4 h-4 text-[#FAD4C2] shrink-0" />
            <p className="text-xs sm:text-sm font-medium truncate">
              Đã xóa
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {toast.deletedSnapshot && onUndoDelete && (
              <button
                type="button"
                onClick={() => onUndoDelete(toast.deletedSnapshot!)}
                className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 text-xs font-medium text-[#FAD4C2] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Hoàn tác</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng thông báo"
              className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (toast.variant === 'duplicate') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] md:bottom-6 z-50 w-[calc(100vw-24px)] max-w-md pointer-events-auto"
      >
        <div className="rounded-2xl bg-[#19172E] text-white px-4 py-3 shadow-[0_12px_30px_rgba(25,23,46,0.28)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 text-[#DFCEFD] shrink-0" />
            <p className="text-xs sm:text-sm font-medium truncate">
              Bạn đã lưu mục này rồi
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const visibleGroups = toast.groups.slice(0, 2);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+88px)] md:bottom-6 z-50 w-[calc(100vw-24px)] max-w-md pointer-events-auto"
    >
      <div className="rounded-2xl bg-[#19172E] text-white px-3.5 py-2.5 shadow-[0_12px_30px_rgba(25,23,46,0.28)] flex items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-white shrink-0 mr-0.5">
            <BookmarkCheck className="w-4 h-4 text-[#DFCEFD] shrink-0" />
            <span>Đã lưu</span>
          </span>

          {visibleGroups.map((groupId) => (
            <button
              key={groupId}
              type="button"
              onClick={() => toast.itemId && onOpenGroupSheet(toast.itemId)}
              className="inline-flex items-center min-h-[28px] px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-medium text-[#EBE1FE] transition-colors cursor-pointer"
            >
              {GROUP_LABEL_MAP[groupId]}
            </button>
          ))}

          {toast.isSpice && (
            <button
              type="button"
              onClick={() => toast.itemId && onOpenGroupSheet(toast.itemId)}
              className="inline-flex items-center gap-1 min-h-[28px] px-2.5 py-0.5 rounded-full bg-[#EE7D4D]/25 hover:bg-[#EE7D4D]/35 text-[11px] font-medium text-[#FAD4C2] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Spice Box</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {toast.itemId && (
            <button
              type="button"
              onClick={() => onUndo(toast.itemId!)}
              className="inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/22 text-xs font-medium text-[#FAD4C2] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Hoàn tác</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
