import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useScrollLock } from '../hooks/useScrollLock';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useScrollLock(showIOSGuide);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/95 border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Cài App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/95 border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-white active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Cài trên iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#19172E]/40 backdrop-blur-xs p-0 sm:p-4 overflow-hidden overscroll-none"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full sm:max-w-sm max-h-[85vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-6 pt-5 pb-3 space-y-3">
                <div className="w-10 h-1.5 bg-[#E2E6F2] rounded-full mx-auto sm:hidden" />
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-[#19172E]">
                    Cài LingoMate lên màn hình chính
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Đóng"
                    className="w-9 h-9 rounded-full bg-[#EAEEF6] text-[#19172E] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-6 pb-safe pb-6 space-y-4">
                <ol className="space-y-3 text-sm text-[#4A4960]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#EBE1FE] text-[#24114E] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Bấm nút <strong className="text-[#19172E] inline-flex items-center gap-1">Chia sẻ <Share className="w-3.5 h-3.5 inline" /></strong> trên thanh công cụ Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#CEE4FA] text-[#19172E] font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Cuộn xuống và chọn <strong className="text-[#19172E]">Thêm vào Màn hình chính (Add to Home Screen)</strong>.
                    </span>
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-full h-11 rounded-full bg-[#24114E] text-white text-sm font-medium active:scale-[0.98] transition-transform cursor-pointer"
                >
                  Đã hiểu
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
