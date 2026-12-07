import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Bookmark, Loader2, Volume2, X } from 'lucide-react';
import { NotebookSource, PhraseKind } from '../types';

export interface WordLookupResult {
  wordOrPhrase: string;
  ipa: string;
  pos: string;
  meaningVi: string;
  noteVi: string;
}

interface ActiveLookupState {
  queryText: string;
  contextSentence: string;
  rect: { left: number; top: number; bottom: number; width: number };
  loading: boolean;
  error: string | null;
  result: WordLookupResult | null;
}

interface WordLookupContextValue {
  openLookup: (
    text: string,
    contextSentence: string,
    rect: DOMRect
  ) => void;
}

const WordLookupContext = createContext<WordLookupContextValue | null>(null);

const lookupMemoryCache = new Map<string, WordLookupResult>();

interface WordLookupProviderProps {
  children: ReactNode;
  playingId: string | null;
  loadingAudioId: string | null;
  onPlayAudio: (id: string, text: string) => void;
  isPhraseSaved: (phraseEn: string) => boolean;
  onSavePhrase: (
    phraseEn: string,
    meaningVi: string,
    originalWrong?: string,
    noteVi?: string,
    scenarioTitleVi?: string,
    meta?: {
      kind?: PhraseKind;
      pos?: string;
      topicCategory?: string;
      source?: NotebookSource;
      contextSentence?: string;
    }
  ) => void;
  currentTopicLabel?: string;
}

export function WordLookupProvider({
  children,
  playingId,
  loadingAudioId,
  onPlayAudio,
  isPhraseSaved,
  onSavePhrase,
  currentTopicLabel,
}: WordLookupProviderProps) {
  const [active, setActive] = useState<ActiveLookupState | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);

  const lastLookupRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  const openLookup = useCallback(
    async (rawText: string, contextSentence: string, rect: DOMRect) => {
      const clean = rawText
        .trim()
        .replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9'.?!]+$/g, '');
      if (!clean) return;

      const now = Date.now();
      const dedupKey = `${clean.toLowerCase()}::${Math.round(rect.left)}::${Math.round(rect.top)}`;
      if (
        lastLookupRef.current.key === dedupKey &&
        now - lastLookupRef.current.at < 350
      ) {
        return;
      }
      lastLookupRef.current = { key: dedupKey, at: now };

      const cacheKey = `${clean.toLowerCase()}::${contextSentence.trim().toLowerCase()}`;
      const cached = lookupMemoryCache.get(cacheKey);
      const snapshotRect = {
        left: rect.left,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
      };

      if (cached) {
        setActive({
          queryText: clean,
          contextSentence,
          rect: snapshotRect,
          loading: false,
          error: null,
          result: cached,
        });
        return;
      }

      const reqId = ++requestIdRef.current;
      setActive({
        queryText: clean,
        contextSentence,
        rect: snapshotRect,
        loading: true,
        error: null,
        result: null,
      });

      try {
        const res = await fetch('/api/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            contextSentence,
          }),
        });
        const data = await res.json();
        if (requestIdRef.current !== reqId) return;

        if (!res.ok) {
          setActive((prev) =>
            prev
              ? {
                  ...prev,
                  loading: false,
                  error: data.error || 'Không tra được nghĩa lúc này.',
                }
              : null
          );
          return;
        }

        const result: WordLookupResult = {
          wordOrPhrase: (data.wordOrPhrase || clean).trim(),
          ipa: (data.ipa || '').trim(),
          pos: (data.pos || '').trim(),
          meaningVi: (data.meaningVi || '').trim(),
          noteVi: (data.noteVi || '').trim(),
        };
        lookupMemoryCache.set(cacheKey, result);
        setActive((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                result,
              }
            : null
        );
      } catch {
        if (requestIdRef.current !== reqId) return;
        setActive((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: 'Mất kết nối khi tra từ. Bạn thử chạm lại nhé.',
              }
            : null
        );
      }
    },
    []
  );

  // Global text highlight (bôi đen) listener across the entire app
  useEffect(() => {
    let selectionTimer: number | null = null;

    const inspectSelection = (eventTarget: EventTarget | null) => {
      const targetEl = eventTarget instanceof HTMLElement ? eventTarget : null;
      if (targetEl) {
        if (popoverRef.current?.contains(targetEl)) return;
        if (
          targetEl.closest('input, textarea, select, [contenteditable="true"], button, a')
        ) {
          return;
        }
      }

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

      const raw = selection.toString().trim();
      const cleaned = raw.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9'.?!]+$/g, '');
      if (!cleaned) return;

      // Require English characters and exclude Vietnamese-only prose
      if (!/[A-Za-z]{2,}/.test(cleaned)) return;
      if (/[\u00C0-\u024F\u1E00-\u1EFF]/.test(cleaned)) return;

      const wordCount = cleaned.split(/\s+/).length;
      if (wordCount > 24 || cleaned.length > 180) return;

      const range = selection.getRangeAt(0);
      const ancestorEl =
        range.commonAncestorContainer instanceof HTMLElement
          ? range.commonAncestorContainer
          : range.commonAncestorContainer.parentElement;

      if (
        ancestorEl &&
        (popoverRef.current?.contains(ancestorEl) ||
          ancestorEl.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const contextContainer =
        ancestorEl?.closest('p, li, blockquote') || ancestorEl?.closest('div');
      const fullContext = (
        contextContainer?.textContent ||
        range.commonAncestorContainer.textContent ||
        ''
      )
        .trim()
        .slice(0, 320);

      void openLookup(cleaned, fullContext, rect);
    };

    const handlePointerFinish = (e: MouseEvent | TouchEvent) => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      selectionTimer = window.setTimeout(() => {
        inspectSelection(e.target);
      }, 20);
    };

    document.addEventListener('mouseup', handlePointerFinish);
    document.addEventListener('touchend', handlePointerFinish, { passive: true });
    return () => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      document.removeEventListener('mouseup', handlePointerFinish);
      document.removeEventListener('touchend', handlePointerFinish);
    };
  }, [openLookup]);

  useEffect(() => {
    if (!active) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-word-token="true"]')) return;
      setActive(null);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [active]);

  const computePosition = () => {
    if (!active || typeof window === 'undefined') return { left: 16, top: 80 };
    const popWidth = Math.min(300, window.innerWidth - 24);
    const centerX = active.rect.left + active.rect.width / 2;
    const left = Math.max(
      12,
      Math.min(centerX - popWidth / 2, window.innerWidth - popWidth - 12)
    );

    const spaceBelow = window.innerHeight - active.rect.bottom;
    const showAbove = spaceBelow < 210 && active.rect.top > 190;
    const top = showAbove
      ? Math.max(12, active.rect.top - 8)
      : Math.min(window.innerHeight - 20, active.rect.bottom + 8);

    return { left, top, showAbove, width: popWidth };
  };

  const pos = computePosition();
  const rawQueryText = (active?.queryText || '').trim();
  const isFragmentSelection =
    rawQueryText.split(/\s+/).filter(Boolean).length >= 2 || /[.?!]$/.test(rawQueryText);
  const displayPhrase = isFragmentSelection
    ? rawQueryText
    : active?.result?.wordOrPhrase || rawQueryText;
  const alreadySaved = displayPhrase ? isPhraseSaved(displayPhrase) : false;
  const lookupAudioKey = `lookup-${displayPhrase.toLowerCase()}`;
  const isPlayingThis = playingId === lookupAudioKey;
  const isLoadingThis = loadingAudioId === lookupAudioKey;

  return (
    <WordLookupContext.Provider value={{ openLookup }}>
      {children}

      {active && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Tra nghĩa từ vựng"
          style={{
            left: `${pos.left}px`,
            top: `${pos.top}px`,
            width: `${pos.width}px`,
            transform: pos.showAbove ? 'translateY(-100%)' : undefined,
          }}
          className="fixed z-50 max-h-[85vh] overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden rounded-2xl bg-white border border-[#E2E6F2] shadow-[0_14px_34px_rgba(25,23,46,0.16)] p-3.5 text-left space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="font-display text-sm font-bold text-[#19172E]">
                  {displayPhrase}
                </span>
                {active.result?.pos && (
                  <span className="text-[11px] font-medium text-[#6E7187]">
                    · {active.result.pos}
                  </span>
                )}
              </div>
              {active.result?.ipa && (
                <p className="text-xs font-mono text-[#7C3AED] mt-0.5">
                  {active.result.ipa}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onPlayAudio(lookupAudioKey, displayPhrase)}
                aria-label={`Nghe phát âm ${displayPhrase}`}
                className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  isPlayingThis
                    ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                    : 'bg-[#F8F9FD] border-[#E2E6F2] text-[#24114E] hover:bg-[#EBE1FE]'
                }`}
              >
                {isLoadingThis ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              {!active.loading && !active.error && active.result && (
                <button
                  type="button"
                  onClick={() => {
                    const res = active.result!;
                    onSavePhrase(
                      displayPhrase,
                      res.meaningVi,
                      '',
                      [res.ipa, res.noteVi].filter(Boolean).join(' · '),
                      currentTopicLabel,
                      {
                        pos: res.pos,
                        source: 'long_press',
                        contextSentence: active.contextSentence,
                      }
                    );
                  }}
                  aria-label={alreadySaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                  aria-pressed={alreadySaved}
                  title={alreadySaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                  className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all cursor-pointer active:scale-90 ${
                    alreadySaved
                      ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                      : 'bg-[#F8F9FD] border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 transition-transform ${
                      alreadySaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                    }`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => setActive(null)}
                aria-label="Đóng tra từ"
                className="w-7 h-7 rounded-full bg-[#F4F6FB] text-[#6E7187] hover:text-[#19172E] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {active.loading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-[#5E6178]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#24114E]" />
              <span>Đang tra nghĩa &amp; phiên âm...</span>
            </div>
          ) : active.error ? (
            <p className="text-xs text-[#8A361A] leading-snug">{active.error}</p>
          ) : active.result ? (
            <div className="space-y-2">
              <p className="text-xs sm:text-[13px] font-medium text-[#19172E] leading-snug">
                {active.result.meaningVi}
              </p>
              {active.result.noteVi && (
                <p className="text-[11px] text-[#6E7187] leading-snug">
                  {active.result.noteVi}
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}
    </WordLookupContext.Provider>
  );
}

interface InteractiveEnglishTextProps {
  text: string;
  className?: string;
}

export function InteractiveEnglishText({
  text,
  className = '',
}: InteractiveEnglishTextProps) {
  const ctx = useContext(WordLookupContext);
  if (!text) return null;
  if (!ctx) return <span className={className}>{text}</span>;

  // Split into alternating English word tokens and punctuation/spaces
  const tokens = text.split(/([A-Za-z]+(?:['’\-][A-Za-z]+)*)/g);

  return (
    <span className={`select-text ${className}`}>
      {tokens.map((token, idx) => {
        const isWord = /^[A-Za-z]+(?:['’\-][A-Za-z]+)*$/.test(token);
        if (!isWord) {
          return <span key={idx}>{token}</span>;
        }
        return (
          <span
            key={idx}
            role="button"
            tabIndex={0}
            data-word-token="true"
            onClick={(e) => {
              const selected = window.getSelection()?.toString().trim() ?? '';
              if (selected && selected.length > token.length) return;
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              ctx.openLookup(token, text, rect);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                ctx.openLookup(token, text, rect);
              }
            }}
            className="cursor-pointer rounded-[4px] transition-colors hover:bg-[#EBE1FE]/75 hover:text-[#24114E] active:bg-[#DFCEFD]"
          >
            {token}
          </span>
        );
      })}
    </span>
  );
}
