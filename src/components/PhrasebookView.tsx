import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Coffee,
  Download,
  FileSpreadsheet,
  Heart,
  Layers,
  Link2,
  Loader2,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  EnrichmentProgressState,
  getEnrichmentProgress,
  subscribeEnrichmentProgress,
} from '../data/enrichment';
import {
  GROUP_LABEL_MAP,
  NOTEBOOK_GROUPS,
  NotebookCardData,
  getItemKind,
  hasPatternTag,
  selectNotebookCards,
} from '../data/store';
import {
  GroupId,
  NotebookPos,
  NotebookSource,
  NotebookStoreData,
  PhraseKind,
  ReviewLogRow,
  SavedPhrase,
} from '../types';
import {
  NotebookImportRow,
  downloadNotebookTemplateExcel,
  exportPhrasesToExcel,
} from '../utils/notebookExcel';
import { isCommentaryMeaning } from '../utils/phraseClassifier';
import { ImportNotebookSheet } from './ImportNotebookSheet';

type PhrasebookTab = 'vocab' | 'sentences';
type GroupFilterKey = 'all' | GroupId | 'spice';
type SortMode = 'newest' | 'due' | 'az';

const NOTEBOOK_NAV_SESSION_KEY = 'lingomate_notebook_nav_v1';

interface NotebookNavSessionState {
  subTab: PhrasebookTab;
  scrollTop: number;
}

interface PhrasebookViewProps {
  notebookStore: NotebookStoreData;
  phrases: SavedPhrase[];
  playingPhraseId: string | null;
  loadingAudioId: string | null;
  onPlayPhrase: (id: string, text: string) => void;
  onRemovePhrase: (id: string) => void;
  onRemoveItems?: (ids: string[]) => void;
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
  onImportRows: (rows: NotebookImportRow[]) => void;
  onGoToPractice: () => void;
  onStartVocabDialogue: (
    words: { phraseEn: string; meaningVi: string }[],
    topicCategory: string
  ) => void;
  onEnsureSentenceMeaning?: (id: string, phraseEn: string) => void;
  onEditItemGroups?: (itemId: string) => void;
}

const POS_BADGE_LABELS: Record<NotebookPos, string> = {
  n: 'n',
  v: 'v',
  adj: 'adj',
  adv: 'adv',
  phrase: 'cụm từ',
  idiom: 'thành ngữ',
  phrasal_verb: 'cụm ĐT',
  pattern: 'mẫu câu',
};

interface GroupTileMeta {
  key: GroupFilterKey;
  label: string;
  wide?: boolean;
  Icon: typeof Layers;
  surfaceClass: string;
  iconBoxClass: string;
  badgeClass: string;
}

const GROUP_TILE_METAS: readonly GroupTileMeta[] = [
  {
    key: 'all',
    label: 'Tất cả',
    wide: true,
    Icon: Layers,
    surfaceClass: 'bg-[#EBE1FE] border-[#DFCEFD] text-[#24114E]',
    iconBoxClass: 'bg-white/85 text-[#24114E]',
    badgeClass: 'bg-white/85 text-[#24114E]',
  },
  {
    key: 'daily_life',
    label: 'Daily Life',
    Icon: Coffee,
    surfaceClass: 'bg-[#CEE4FA] border-[#BBD7F6] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#24114E]',
    badgeClass: 'bg-white/85 text-[#24114E]',
  },
  {
    key: 'work',
    label: 'Work',
    Icon: Briefcase,
    surfaceClass: 'bg-[#E7E2FA] border-[#D8D0F5] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#24114E]',
    badgeClass: 'bg-white/85 text-[#24114E]',
  },
  {
    key: 'opinions',
    label: 'Opinions',
    Icon: MessageSquare,
    surfaceClass: 'bg-[#EBE1FE] border-[#DFCEFD] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#24114E]',
    badgeClass: 'bg-white/85 text-[#24114E]',
  },
  {
    key: 'feelings',
    label: 'Feelings',
    Icon: Heart,
    surfaceClass: 'bg-[#FAD4C2] border-[#F5C2AB] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#8A361A]',
    badgeClass: 'bg-white/85 text-[#8A361A]',
  },
  {
    key: 'stories',
    label: 'Stories',
    Icon: BookOpen,
    surfaceClass: 'bg-[#E7F8F0] border-[#CBEEDA] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#115E3B]',
    badgeClass: 'bg-white/85 text-[#115E3B]',
  },
  {
    key: 'out_about',
    label: 'Out & About',
    Icon: MapPin,
    surfaceClass: 'bg-[#CEE4FA] border-[#BBD7F6] text-[#19172E]',
    iconBoxClass: 'bg-white/85 text-[#24114E]',
    badgeClass: 'bg-white/85 text-[#24114E]',
  },
  {
    key: 'spice',
    label: 'Spice Box',
    wide: true,
    Icon: Sparkles,
    surfaceClass: 'bg-[#FDE5D8] border-[#FAD4C2] text-[#8A361A]',
    iconBoxClass: 'bg-white/85 text-[#EE7D4D]',
    badgeClass: 'bg-white/85 text-[#8A361A]',
  },
];

function isValidGroupFilterKey(value: unknown): value is GroupFilterKey {
  if (value === 'all' || value === 'spice') return true;
  return NOTEBOOK_GROUPS.some((g) => g.id === value);
}

function readNotebookNavSession(): NotebookNavSessionState | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(NOTEBOOK_NAV_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NotebookNavSessionState>;
    const subTab: PhrasebookTab =
      parsed.subTab === 'sentences' ? 'sentences' : 'vocab';
    const scrollTop =
      typeof parsed.scrollTop === 'number' && Number.isFinite(parsed.scrollTop)
        ? Math.max(0, parsed.scrollTop)
        : 0;
    return { subTab, scrollTop };
  } catch {
    return null;
  }
}

function writeNotebookNavSession(state: NotebookNavSessionState): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(NOTEBOOK_NAV_SESSION_KEY, JSON.stringify(state));
  } catch {
    // Ignore sessionStorage errors
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({
  text,
  targets,
}: {
  text: string;
  targets: string[];
}): ReactNode {
  const cleanTargets = targets
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (!text || cleanTargets.length === 0) {
    return text;
  }

  const exactPattern = cleanTargets.map((t) => escapeRegExp(t)).join('|');
  const exactRegex = new RegExp(`(${exactPattern})`, 'gi');

  if (exactRegex.test(text)) {
    const parts = text.split(new RegExp(`(${exactPattern})`, 'gi'));
    return parts.map((part, idx) => {
      const isHit = cleanTargets.some(
        (t) => t.toLowerCase() === part.toLowerCase()
      );
      return isHit ? (
        <mark
          key={idx}
          className="bg-[#EBE1FE] text-[#24114E] font-semibold px-0.5 rounded"
        >
          {part}
        </mark>
      ) : (
        <span key={idx}>{part}</span>
      );
    });
  }

  const firstWord = cleanTargets[0];
  if (!/\s/.test(firstWord) && firstWord.length >= 4) {
    const stem = escapeRegExp(firstWord.slice(0, Math.max(3, firstWord.length - 1)));
    const stemRegex = new RegExp(`(\\b${stem}[a-z']*\\b)`, 'gi');
    if (stemRegex.test(text)) {
      const parts = text.split(new RegExp(`(\\b${stem}[a-z']*\\b)`, 'gi'));
      return parts.map((part, idx) =>
        new RegExp(`^${stem}[a-z']*$`, 'i').test(part) ? (
          <mark
            key={idx}
            className="bg-[#EBE1FE] text-[#24114E] font-semibold px-0.5 rounded"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      );
    }
  }

  return text;
}

function formatReviewEventLabel(event: ReviewLogRow['event']): string {
  switch (event) {
    case 'used_correct':
      return 'Dùng đúng';
    case 'used_correct_hinted':
      return 'Dùng đúng (có gợi ý)';
    case 'used_incorrect':
      return 'Cần ôn lại';
    case 'seen':
      return 'Đã xem';
    default:
      return 'Đã ôn';
  }
}

function formatShortDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function filterCardsByGroup(
  cards: NotebookCardData[],
  groupKey: GroupFilterKey
): NotebookCardData[] {
  if (groupKey === 'all') return cards;
  if (groupKey === 'spice') return cards.filter((c) => c.item.is_spice);
  return cards.filter((c) => c.groups.includes(groupKey));
}

function getGroupLabel(groupKey: GroupFilterKey): string {
  if (groupKey === 'all') return 'Tất cả';
  if (groupKey === 'spice') return 'Spice Box';
  return GROUP_LABEL_MAP[groupKey];
}

export function PhrasebookView({
  notebookStore,
  phrases,
  playingPhraseId,
  loadingAudioId,
  onPlayPhrase,
  onRemovePhrase,
  onRemoveItems,
  onSavePhrase,
  onImportRows,
  onGoToPractice,
  onStartVocabDialogue,
  onEnsureSentenceMeaning,
  onEditItemGroups,
}: PhrasebookViewProps) {
  const [subTab, setSubTab] = useState<PhrasebookTab>(() => {
    const saved = readNotebookNavSession();
    return saved?.subTab ?? 'vocab';
  });
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<GroupFilterKey | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Record<string, boolean>>({});
  const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});

  const [menuOpen, setMenuOpen] = useState(false);
  const [importSheetMode, setImportSheetMode] = useState<'file' | 'sheet' | null>(null);
  const [isExcelBusy, setIsExcelBusy] = useState(false);
  const [excelNotice, setExcelNotice] = useState<{ text: string; isError?: boolean } | null>(
    null
  );
  const [enrichProgress, setEnrichProgress] = useState<EnrichmentProgressState>(() =>
    getEnrichmentProgress()
  );

  // Quick add vocabulary state
  const [showAddVocab, setShowAddVocab] = useState(false);
  const [newWordEn, setNewWordEn] = useState('');
  const [newMeaningVi, setNewMeaningVi] = useState('');
  const [newNoteVi, setNewNoteVi] = useState('');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const groupScrollRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activeGroupRef = useRef<GroupFilterKey | null>(activeGroup);
  activeGroupRef.current = activeGroup;

  useEffect(() => {
    return subscribeEnrichmentProgress((next) => {
      setEnrichProgress(next);
    });
  }, []);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const restoreGridFromSession = useCallback(() => {
    const saved = readNotebookNavSession();
    if (saved) {
      setSubTab(saved.subTab);
    }
    setActiveGroup(null);
    setSelectionMode(false);
    setSelectedItemIds({});
    window.requestAnimationFrame(() => {
      const scrollContainer = rootRef.current?.closest('main');
      if (scrollContainer) {
        scrollContainer.scrollTop = saved?.scrollTop ?? 0;
      }
    });
  }, []);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const stateGroup = (event.state as { lingomateNotebookGroup?: unknown } | null)
        ?.lingomateNotebookGroup;
      if (isValidGroupFilterKey(stateGroup)) {
        setActiveGroup(stateGroup);
        setSelectionMode(false);
        setSelectedItemIds({});
        return;
      }
      if (activeGroupRef.current !== null) {
        restoreGridFromSession();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [restoreGridFromSession]);

  const handleTabChange = (nextTab: PhrasebookTab) => {
    setSubTab(nextTab);
    const scrollContainer = rootRef.current?.closest('main');
    writeNotebookNavSession({
      subTab: nextTab,
      scrollTop: scrollContainer ? scrollContainer.scrollTop : 0,
    });
  };

  const openGroupPage = (groupKey: GroupFilterKey) => {
    const scrollContainer = rootRef.current?.closest('main');
    const currentScroll = scrollContainer ? scrollContainer.scrollTop : 0;
    writeNotebookNavSession({
      subTab,
      scrollTop: currentScroll,
    });

    try {
      window.history.pushState(
        {
          ...(window.history.state && typeof window.history.state === 'object'
            ? window.history.state
            : {}),
          lingomateNotebookGroup: groupKey,
          subTab,
        },
        ''
      );
    } catch {
      // Ignore history API errors
    }

    setActiveGroup(groupKey);
    setSortMode('newest');
    setSelectionMode(false);
    setSelectedItemIds({});
    window.requestAnimationFrame(() => {
      if (groupScrollRef.current) {
        groupScrollRef.current.scrollTop = 0;
      }
    });
  };

  const handleBackToGrid = () => {
    let hasMatchingHistoryState = false;
    try {
      const stateGroup = (
        window.history.state as { lingomateNotebookGroup?: unknown } | null
      )?.lingomateNotebookGroup;
      hasMatchingHistoryState = stateGroup === activeGroup;
    } catch {
      hasMatchingHistoryState = false;
    }

    if (hasMatchingHistoryState) {
      window.history.back();
    } else {
      restoreGridFromSession();
    }
  };

  const allCards = useMemo(() => selectNotebookCards(notebookStore), [notebookStore]);

  // Single source of truth: getItemKind(item)
  const vocabCards = useMemo(() => {
    return allCards
      .filter((c) => getItemKind(c.item) === 'vocab')
      .sort((a, b) => b.item.created_at - a.item.created_at);
  }, [allCards]);

  const sentenceCards = useMemo(() => {
    return allCards
      .filter((c) => getItemKind(c.item) === 'sentence')
      .sort((a, b) => b.item.created_at - a.item.created_at);
  }, [allCards]);

  const activeTabCards = subTab === 'vocab' ? vocabCards : sentenceCards;

  const activeTabDueCards = useMemo(
    () => activeTabCards.filter((c) => c.isDue),
    [activeTabCards]
  );

  useEffect(() => {
    if (subTab !== 'sentences' || !onEnsureSentenceMeaning) return;
    for (const card of sentenceCards) {
      if (isCommentaryMeaning(card.item.meaning_vi, card.item.text)) {
        onEnsureSentenceMeaning(card.item.id, card.item.text);
      }
    }
  }, [subTab, sentenceCards, onEnsureSentenceMeaning]);

  const tileStats = useMemo(() => {
    const stats = new Map<GroupFilterKey, { count: number; dueCount: number }>();
    for (const meta of GROUP_TILE_METAS) {
      const matching = filterCardsByGroup(activeTabCards, meta.key);
      let dueCount = 0;
      for (const c of matching) {
        if (c.isDue) dueCount += 1;
      }
      stats.set(meta.key, { count: matching.length, dueCount });
    }
    return stats;
  }, [activeTabCards]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return activeTabCards.filter(
      (card) =>
        card.item.text.toLowerCase().includes(q) ||
        card.item.meaning_vi.toLowerCase().includes(q) ||
        card.exampleSentence.toLowerCase().includes(q) ||
        card.item.context_sentence.toLowerCase().includes(q) ||
        card.item.chunk_pattern.toLowerCase().includes(q) ||
        card.groups.some((g) => GROUP_LABEL_MAP[g].toLowerCase().includes(q))
    );
  }, [activeTabCards, query]);

  const activeGroupCards = useMemo(() => {
    if (!activeGroup) return [];
    const matching = filterCardsByGroup(activeTabCards, activeGroup);
    return [...matching].sort((a, b) => {
      if (sortMode === 'az') {
        return a.item.text.localeCompare(b.item.text, 'en', { sensitivity: 'base' });
      }
      if (sortMode === 'due') {
        if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
        return b.item.created_at - a.item.created_at;
      }
      // 'newest'
      return b.item.created_at - a.item.created_at;
    });
  }, [activeTabCards, activeGroup, sortMode]);

  const selectedGroupCards = useMemo(
    () => activeGroupCards.filter((c) => selectedItemIds[c.item.id]),
    [activeGroupCards, selectedItemIds]
  );

  const toggleItemSelection = (id: string) => {
    setSelectedItemIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleCardExpand = (card: NotebookCardData) => {
    const selectedText = window.getSelection()?.toString().trim();
    if (selectedText) return;
    const willExpand = !expandedItemIds[card.item.id];
    setExpandedItemIds((prev) => ({
      ...prev,
      [card.item.id]: !prev[card.item.id],
    }));
    if (
      willExpand &&
      getItemKind(card.item) === 'sentence' &&
      isCommentaryMeaning(card.item.meaning_vi, card.item.text)
    ) {
      onEnsureSentenceMeaning?.(card.item.id, card.item.text);
    }
  };

  const handleDeleteItems = (ids: string[]) => {
    const cleanIds = ids.filter(Boolean);
    if (cleanIds.length === 0) return;

    if (onRemoveItems) {
      onRemoveItems(cleanIds);
    } else {
      for (const id of cleanIds) {
        onRemovePhrase(id);
      }
    }

    setExpandedItemIds((prev) => {
      const next = { ...prev };
      for (const id of cleanIds) delete next[id];
      return next;
    });
    setSelectedItemIds((prev) => {
      const next = { ...prev };
      for (const id of cleanIds) delete next[id];
      return next;
    });
  };

  const handleCreateDialogue = (cards: NotebookCardData[], topicCategory: string) => {
    if (cards.length === 0) return;
    onStartVocabDialogue(
      cards.map((c) => ({
        phraseEn: c.item.text,
        meaningVi: c.item.meaning_vi,
      })),
      topicCategory
    );
  };

  const handleAddVocabSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const en = newWordEn.trim();
    const vi = newMeaningVi.trim();
    if (!en || !vi) return;

    onSavePhrase(en, vi, '', newNoteVi.trim(), 'Tự thêm vào sổ tay', {
      source: 'manual',
    });
    setNewWordEn('');
    setNewMeaningVi('');
    setNewNoteVi('');
    setShowAddVocab(false);
  };

  const handleDownloadTemplate = async () => {
    setMenuOpen(false);
    setIsExcelBusy(true);
    setExcelNotice(null);
    try {
      await downloadNotebookTemplateExcel();
    } catch (err) {
      setExcelNotice({
        text: err instanceof Error ? err.message : 'Không thể tạo file mẫu lúc này.',
        isError: true,
      });
    } finally {
      setIsExcelBusy(false);
    }
  };

  const handleExportExcel = async () => {
    setMenuOpen(false);
    setIsExcelBusy(true);
    setExcelNotice(null);
    try {
      await exportPhrasesToExcel(phrases);
    } catch (err) {
      setExcelNotice({
        text: err instanceof Error ? err.message : 'Không thể xuất file Excel lúc này.',
        isError: true,
      });
    } finally {
      setIsExcelBusy(false);
    }
  };

  const renderExpandedDetails = (card: NotebookCardData) => {
    const { item, linkedSynonyms, usageHistory } = card;
    const resolvedKind = getItemKind(item);
    const cleanMeaning =
      resolvedKind === 'sentence' && isCommentaryMeaning(item.meaning_vi, item.text)
        ? ''
        : item.meaning_vi.trim();
    const pronunciation = item.pronunciation?.trim() || '';
    const exampleEn = item.example_en?.trim() || '';
    const contextSentence = item.context_sentence.trim();
    const hasDistinctExample =
      exampleEn.length > 0 &&
      exampleEn.toLowerCase() !== item.text.trim().toLowerCase();
    const hasDistinctContext =
      contextSentence.length > 0 &&
      contextSentence.toLowerCase() !== item.text.trim().toLowerCase() &&
      contextSentence.toLowerCase() !== exampleEn.toLowerCase();
    const derivatives = item.derivatives?.trim() || '';
    const similarWords = item.similar_words?.trim() || '';
    const synonymsText = item.synonyms_text?.trim() || '';
    const antonyms = item.antonyms?.trim() || '';

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-2.5 rounded-2xl bg-[#F8F9FD] border border-[#EAEEF6] p-3 space-y-2 text-xs"
      >
        {pronunciation && (
          <div>
            <span className="font-semibold text-[#24114E]">Phát âm: </span>
            <span className="font-mono text-[#35334A]">{pronunciation}</span>
          </div>
        )}

        {cleanMeaning && (
          <div>
            <span className="font-semibold text-[#24114E]">Nghĩa: </span>
            <span className="text-[#19172E]">{cleanMeaning}</span>
            {item.nuance && item.nuance !== cleanMeaning && (
              <p className="mt-0.5 text-[#5E6178] leading-relaxed">{item.nuance}</p>
            )}
          </div>
        )}

        {!cleanMeaning && item.nuance && (
          <p className="text-[#5E6178] leading-relaxed">{item.nuance}</p>
        )}

        {hasDistinctExample && (
          <div>
            <span className="font-semibold text-[#24114E]">Ví dụ: </span>
            <span className="text-[#35334A] leading-relaxed">
              <HighlightedText text={exampleEn} targets={[item.text]} />
            </span>
          </div>
        )}

        {hasDistinctContext && (
          <div>
            <span className="font-semibold text-[#24114E]">Ngữ cảnh gốc: </span>
            <span className="text-[#35334A] leading-relaxed">
              <HighlightedText text={contextSentence} targets={[item.text]} />
            </span>
          </div>
        )}

        {derivatives && (
          <div>
            <span className="font-semibold text-[#24114E]">Phái sinh: </span>
            <span className="text-[#35334A]">{derivatives}</span>
          </div>
        )}

        {similarWords && (
          <div>
            <span className="font-semibold text-[#24114E]">Tương tự: </span>
            <span className="text-[#35334A]">{similarWords}</span>
          </div>
        )}

        {(synonymsText || linkedSynonyms.length > 0) && (
          <div className="space-y-1">
            <p className="font-semibold text-[#24114E]">Từ đồng nghĩa</p>
            {synonymsText && (
              <p className="text-[#35334A]">{synonymsText}</p>
            )}
            {linkedSynonyms.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {linkedSynonyms.map((syn) => (
                  <span
                    key={syn.id}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#E2E6F2] text-[11px] text-[#19172E]"
                  >
                    <span className="font-medium">{syn.text}</span>
                    {syn.meaningVi && (
                      <span className="text-[#6E7187]">· {syn.meaningVi}</span>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {antonyms && (
          <div>
            <span className="font-semibold text-[#24114E]">Từ trái nghĩa: </span>
            <span className="text-[#35334A]">{antonyms}</span>
          </div>
        )}

        {item.starred && (
          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9E4730]">
            <Star className="w-3.5 h-3.5 fill-[#EE7D4D] text-[#EE7D4D]" />
            <span>Đã đánh dấu</span>
          </div>
        )}

        {usageHistory.length > 0 && (
          <div className="space-y-1">
            <p className="font-semibold text-[#24114E]">Lịch sử sử dụng</p>
            <ul className="space-y-1">
              {usageHistory.slice(0, 5).map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#35334A]"
                >
                  <span>
                    {formatReviewEventLabel(log.event)}
                    {log.note ? ` · ${log.note}` : ''}
                  </span>
                  <span className="font-mono tabular-nums text-[#6E7187]">
                    {formatShortDateTime(log.at)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="pt-1 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditItemGroups?.(item.id);
            }}
            aria-label="Sửa nhóm"
            title="Sửa nhóm"
            className="w-9 h-9 rounded-full bg-white border border-[#E2E6F2] text-[#24114E] hover:bg-[#EBE1FE]/60 hover:border-[#9E77ED] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Tag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteItems([item.id]);
            }}
            aria-label="Xóa"
            title="Xóa"
            className="w-9 h-9 rounded-full bg-[#FDE5D8]/80 border border-[#FAD4C2] text-[#9E4730] hover:bg-[#FAD4C2] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  const renderCompactCard = (card: NotebookCardData, allowSelection: boolean) => {
    const { item, groups, exampleSentence } = card;
    const resolvedKind = getItemKind(item);
    const isPlaying = playingPhraseId === item.id;
    const isLoading = loadingAudioId === item.id;
    const isSelectable = allowSelection && selectionMode;
    const isSelected = Boolean(selectedItemIds[item.id]);
    const isExpanded = !isSelectable && Boolean(expandedItemIds[item.id]);

    const posLabel =
      resolvedKind === 'vocab' && item.pos && item.pos !== 'pattern'
        ? POS_BADGE_LABELS[item.pos] || item.pos
        : '';
    const showPatternTag = resolvedKind === 'sentence' && hasPatternTag(item);
    const keyChunks = item.key_chunks?.filter(Boolean) ?? [];

    const visibleGroups = groups.slice(0, 2);
    const extraGroupCount = Math.max(0, groups.length - 2);

    return (
      <div
        key={item.id}
        role={isSelectable ? 'checkbox' : undefined}
        aria-checked={isSelectable ? isSelected : undefined}
        onClick={() => {
          if (isSelectable) {
            toggleItemSelection(item.id);
          } else {
            toggleCardExpand(card);
          }
        }}
        className={`rounded-2xl bg-white/95 border p-3.5 sm:p-4 transition-colors cursor-pointer ${
          isSelectable && isSelected
            ? 'border-[#24114E] ring-1 ring-[#24114E]'
            : 'border-[#EAEEF6] hover:border-[#D5DCF0]'
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {isSelectable && (
              <span
                aria-hidden="true"
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-[#24114E] border-[#24114E] text-white'
                    : 'bg-white border-[#CFD5E6]'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" />}
              </span>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              {/* Row 1: Word or sentence + POS badge (words only) */}
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span className="font-display text-sm sm:text-base font-semibold text-[#19172E] leading-snug break-words select-text">
                  {resolvedKind === 'sentence' ? (
                    <HighlightedText text={item.text} targets={keyChunks} />
                  ) : (
                    item.text
                  )}
                </span>
                {posLabel && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#F4F6FB] border border-[#E2E6F2] text-[10px] font-medium text-[#5E6178] shrink-0">
                    {posLabel}
                  </span>
                )}
                {showPatternTag && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#F4F6FB] border border-[#E2E6F2] text-[10px] font-medium text-[#5E6178] shrink-0">
                    mẫu câu
                  </span>
                )}
              </div>

              {/* Row 2: Example sentence (max 2 lines) */}
              {resolvedKind === 'sentence' ? (
                item.chunk_pattern ? (
                  <p className="text-xs sm:text-[13px] text-[#35334A] leading-snug break-words line-clamp-2">
                    <span className="font-medium text-[#24114E]">Mẫu: </span>
                    <HighlightedText text={item.chunk_pattern} targets={keyChunks} />
                  </p>
                ) : exampleSentence ? (
                  <p className="text-xs sm:text-[13px] text-[#35334A] leading-snug break-words line-clamp-2">
                    <HighlightedText text={exampleSentence} targets={keyChunks} />
                  </p>
                ) : null
              ) : exampleSentence ? (
                <p className="text-xs sm:text-[13px] text-[#35334A] leading-snug break-words line-clamp-2">
                  <HighlightedText text={exampleSentence} targets={[item.text]} />
                </p>
              ) : null}

              {/* Row 3: Up to 2 group chips, +n if more, Sparkles for Spice, usage count */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {visibleGroups.map((groupId) => (
                  <span
                    key={groupId}
                    className="px-2 py-0.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[10px] font-medium text-[#5E6178]"
                  >
                    {GROUP_LABEL_MAP[groupId]}
                  </span>
                ))}
                {extraGroupCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[10px] font-mono font-medium text-[#5E6178]">
                    +{extraGroupCount}
                  </span>
                )}
                {item.is_spice && (
                  <span
                    className="inline-flex items-center text-[#EE7D4D]"
                    title="Spice Box"
                  >
                    <Sparkles className="w-3 h-3" />
                  </span>
                )}
                {item.correct_count > 0 && (
                  <span className="text-[11px] font-medium text-[#5E6178] tabular-nums">
                    · đã dùng {item.correct_count} lần
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right side: 40px speaker button + optional non-interactive chevron indicator */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlayPhrase(item.id, item.text);
              }}
              aria-label={`Nghe ${item.text}`}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
                isPlaying
                  ? 'bg-[#EE7D4D] border-[#EE7D4D] text-white'
                  : 'bg-white border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6]'
              }`}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            {!isSelectable && (
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#8E92A8] pointer-events-none transition-transform duration-150 ${
                  isExpanded ? 'rotate-180 text-[#24114E]' : ''
                }`}
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        {isExpanded && renderExpandedDetails(card)}
      </div>
    );
  };

  const countUnit = subTab === 'vocab' ? 'từ' : 'câu';
  const hasSearchQuery = query.trim().length > 0;
  const activeGroupLabel = activeGroup ? getGroupLabel(activeGroup) : '';

  return (
    <div
      ref={rootRef}
      className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+24px)] md:py-5 space-y-2.5 overflow-x-hidden"
    >
      {/* 1. NOTEBOOK HOME HEADER */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#19172E] tracking-tight whitespace-nowrap truncate">
          Sổ tay
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddVocab((v) => !v)}
            aria-label="Thêm từ mới"
            aria-expanded={showAddVocab}
            title="Thêm từ mới"
            className={`w-9 h-9 rounded-full border flex items-center justify-center active:scale-[0.97] transition-all cursor-pointer ${
              showAddVocab
                ? 'bg-[#24114E] border-[#24114E] text-white'
                : 'bg-white/90 border-[#E2E6F2] text-[#24114E] hover:bg-slate-50'
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              disabled={isExcelBusy}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Tùy chọn sổ tay"
              title="Tùy chọn"
              className="w-9 h-9 rounded-full bg-white/90 border border-[#E2E6F2] text-[#24114E] hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50 flex items-center justify-center transition-all cursor-pointer"
            >
              {isExcelBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MoreHorizontal className="w-4 h-4" />
              )}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Tùy chọn sổ tay"
                className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-white border border-[#E2E6F2] shadow-lg p-1.5 z-30 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setImportSheetMode('file');
                  }}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium text-[#19172E] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#24114E] shrink-0" />
                  <span>Nhập từ file</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setImportSheetMode('sheet');
                  }}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium text-[#19172E] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#24114E] shrink-0" />
                  <span>Nhập từ Google Sheet</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleDownloadTemplate()}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium text-[#19172E] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#24114E] shrink-0" />
                  <span>Tải file mẫu</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleExportExcel()}
                  className="w-full text-left px-3.5 py-2 rounded-xl text-xs font-medium text-[#19172E] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#24114E] shrink-0" />
                  <span>Xuất Excel</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {enrichProgress.active && enrichProgress.total > 0 && (
        <div className="flex items-center gap-2 px-1 text-xs text-[#5E6178]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#24114E] shrink-0" />
          <span className="tabular-nums">
            Đang xử lý {enrichProgress.done}/{enrichProgress.total}
          </span>
        </div>
      )}

      {excelNotice && (
        <div
          className={`rounded-2xl border px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${
            excelNotice.isError
              ? 'border-[#FAD4C2] bg-[#FDE5D8] text-[#7D311B]'
              : 'border-[#BFE8D4] bg-[#E7F8F0] text-[#115E3B]'
          }`}
        >
          <span>{excelNotice.text}</span>
          <button
            type="button"
            onClick={() => setExcelNotice(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-full hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Slim 36px Segmented Control: Từ | Câu */}
      <div
        role="tablist"
        aria-label="Phân loại sổ tay"
        className="w-full grid grid-cols-2 gap-1 h-9 rounded-full bg-white/85 border border-[#E2E6F2] p-0.5"
      >
        {(
          [
            {
              id: 'vocab',
              label: 'Từ',
              count: vocabCards.length,
              Icon: BookMarked,
            },
            {
              id: 'sentences',
              label: 'Câu',
              count: sentenceCards.length,
              Icon: MessageSquare,
            },
          ] as const
        ).map(({ id, label, count, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(id)}
              className={`inline-flex items-center justify-center gap-1.5 h-full px-3 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#24114E] text-white'
                  : 'text-[#5E6178] hover:text-[#19172E]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              <span className="text-[11px] font-mono tabular-nums opacity-80">
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Full-width 40px Search Field */}
      <div className="relative w-full">
        <Search className="w-4 h-4 text-[#8E92A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            subTab === 'vocab'
              ? 'Tìm từ vựng hoặc nghĩa...'
              : 'Tìm câu hoặc nghĩa tiếng Việt...'
          }
          className="w-full h-10 pl-10 pr-10 text-base rounded-full border border-[#E2E6F2] bg-white/90 text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Xóa tìm kiếm"
            className="w-7 h-7 rounded-full text-[#6E7187] hover:bg-[#F4F6FB] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Inline Add Vocabulary Flow (opened by + button) */}
      {showAddVocab && (
        <form
          onSubmit={handleAddVocabSubmit}
          className="rounded-3xl bg-white/95 border border-[#E5E9F3] shadow-[0_10px_28px_rgba(36,17,78,0.05)] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-semibold text-[#19172E]">
              Thêm từ vựng (tự động phân loại chủ đề)
            </p>
            <button
              type="button"
              onClick={() => setShowAddVocab(false)}
              aria-label="Đóng"
              className="w-8 h-8 rounded-full text-[#6E7187] hover:bg-[#F4F6FB] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={newWordEn}
              onChange={(e) => setNewWordEn(e.target.value)}
              placeholder="Từ / cụm tiếng Anh (vd: deadline)"
              required
              className="h-10 rounded-full border border-[#E2E6F2] bg-[#F8F9FD] px-4 text-base text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:border-[#9E77ED]"
            />
            <input
              type="text"
              value={newMeaningVi}
              onChange={(e) => setNewMeaningVi(e.target.value)}
              placeholder="Nghĩa tiếng Việt (vd: hạn chót)"
              required
              className="h-10 rounded-full border border-[#E2E6F2] bg-[#F8F9FD] px-4 text-base text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:border-[#9E77ED]"
            />
            <input
              type="text"
              value={newNoteVi}
              onChange={(e) => setNewNoteVi(e.target.value)}
              placeholder="Ghi chú ngắn (tùy chọn)"
              className="h-10 rounded-full border border-[#E2E6F2] bg-[#F8F9FD] px-4 text-base text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:border-[#9E77ED]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="h-10 px-5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] cursor-pointer"
            >
              Lưu từ vựng
            </button>
          </div>
        </form>
      )}

      {/* Slim Due Review Banner (hidden when 0 due or when searching) */}
      {!hasSearchQuery && activeTabDueCards.length > 0 && (
        <div className="rounded-2xl bg-[#EBE1FE]/75 border border-[#DFCEFD] px-3.5 py-2 flex items-center justify-between gap-2.5">
          <span className="text-xs font-medium text-[#24114E] truncate">
            Hôm nay:{' '}
            <span className="font-mono font-semibold tabular-nums">
              {activeTabDueCards.length}
            </span>{' '}
            mục cần ôn
          </span>
          <button
            type="button"
            onClick={() =>
              handleCreateDialogue(
                activeTabDueCards.slice(0, 8),
                subTab === 'vocab' ? 'Ôn tập từ vựng hôm nay' : 'Ôn tập mẫu câu hôm nay'
              )
            }
            className="h-7 px-3 rounded-full bg-[#24114E] text-white text-[11px] font-medium hover:bg-[#311869] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ôn ngay
          </button>
        </div>
      )}

      {/* Search Flat List OR Group Tiles Grid */}
      {hasSearchQuery ? (
        searchResults.length === 0 ? (
          <div className="rounded-3xl bg-white/85 border border-white/90 p-8 text-center text-sm text-[#5E6178]">
            {subTab === 'vocab'
              ? `Không tìm thấy từ vựng nào khớp với “${query}”.`
              : `Không tìm thấy câu nào khớp với “${query}”.`}
          </div>
        ) : (
          <div className="space-y-2.5">
            {searchResults.map((card) => renderCompactCard(card, false))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          {GROUP_TILE_METAS.map((tile) => {
            const stat = tileStats.get(tile.key) ?? { count: 0, dueCount: 0 };
            const isEmpty = stat.count === 0;
            const TileIcon = tile.Icon;

            if (tile.wide) {
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => openGroupPage(tile.key)}
                  className={`col-span-2 sm:col-span-3 rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-all active:scale-[0.99] cursor-pointer ${
                    isEmpty
                      ? 'bg-white/60 border-[#E5E9F3] text-[#8E92A8]'
                      : `${tile.surfaceClass} hover:brightness-[0.98]`
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        isEmpty
                          ? 'bg-[#F4F6FB] text-[#8E92A8]'
                          : tile.iconBoxClass
                      }`}
                    >
                      <TileIcon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold leading-tight truncate">
                        {tile.label}
                      </p>
                      <p className="text-[11px] font-medium opacity-80 leading-tight mt-0.5">
                        {isEmpty ? 'Chưa có' : `${stat.count} ${countUnit}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {stat.dueCount > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium tabular-nums whitespace-nowrap ${tile.badgeClass}`}
                      >
                        {stat.dueCount} đến hạn
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 opacity-55 shrink-0" />
                  </div>
                </button>
              );
            }

            return (
              <button
                key={tile.key}
                type="button"
                onClick={() => openGroupPage(tile.key)}
                className={`rounded-2xl border p-3 flex flex-col justify-between min-h-[82px] text-left transition-all active:scale-[0.98] cursor-pointer ${
                  isEmpty
                    ? 'bg-white/60 border-[#E5E9F3] text-[#8E92A8]'
                    : `${tile.surfaceClass} hover:brightness-[0.98]`
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 w-full">
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                      isEmpty ? 'bg-[#F4F6FB] text-[#8E92A8]' : tile.iconBoxClass
                    }`}
                  >
                    <TileIcon className="w-3.5 h-3.5" />
                  </span>
                  {stat.dueCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium tabular-nums leading-none whitespace-nowrap ${tile.badgeClass}`}
                    >
                      {stat.dueCount} đến hạn
                    </span>
                  )}
                </div>

                <div className="mt-2 min-w-0">
                  <p className="font-display text-[13.5px] font-semibold leading-tight truncate">
                    {tile.label}
                  </p>
                  <p className="text-[11px] font-medium opacity-80 leading-tight mt-0.5">
                    {isEmpty ? 'Chưa có' : `${stat.count} ${countUnit}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 2. GROUP PAGE (Full-screen sub-page with own history entry) */}
      {activeGroup !== null && (
        <div
          role="region"
          aria-label={activeGroupLabel}
          className="fixed inset-0 z-[35] flex flex-col overflow-hidden bg-[linear-gradient(140deg,#dde3f1_0%,#e9e6f6_48%,#dde5f3_100%)]"
        >
          {/* Sticky Top Bar */}
          <header className="shrink-0 bg-white/85 backdrop-blur-lg border-b border-[#EAEEF6]">
            <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3">
              {selectionMode ? (
                <>
                  <span className="font-display text-base sm:text-lg font-bold text-[#19172E]">
                    Đã chọn {selectedGroupCards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode(false);
                      setSelectedItemIds({});
                    }}
                    className="h-9 px-3.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#EAEEF6] transition-colors cursor-pointer"
                  >
                    Hủy
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleBackToGrid}
                      aria-label="Quay lại Sổ tay"
                      className="w-9 h-9 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center shrink-0 active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <h2 className="font-display text-base sm:text-lg font-bold text-[#19172E] truncate">
                      {activeGroupLabel}
                    </h2>
                  </div>

                  <span className="text-xs font-mono tabular-nums text-[#5E6178] shrink-0">
                    {activeGroupCards.length} {countUnit}
                  </span>
                </>
              )}
            </div>
          </header>

          {/* Group Page Content */}
          <div
            ref={groupScrollRef}
            className={`flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
              selectionMode
                ? 'pb-[calc(env(safe-area-inset-bottom)+164px)] md:pb-24'
                : 'pb-[calc(env(safe-area-inset-bottom)+104px)] md:pb-12'
            }`}
          >
            <div className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-3.5 space-y-3">
              {/* Primary action + Selection toggle */}
              {!selectionMode && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeGroupCards.length === 0}
                    onClick={() =>
                      handleCreateDialogue(activeGroupCards, activeGroupLabel)
                    }
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[#24114E] text-white text-xs sm:text-sm font-medium hover:bg-[#311869] active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Chat từ nhóm này</span>
                  </button>

                  {activeGroupCards.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectionMode(true);
                        setSelectedItemIds({});
                      }}
                      className="h-9 px-3.5 rounded-full bg-white/90 border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#F4F6FB] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      Chọn
                    </button>
                  )}
                </div>
              )}

              {/* Sort Segmented Control: Mới nhất | Đến hạn | A–Z */}
              {activeGroupCards.length > 0 && (
                <div
                  role="tablist"
                  aria-label="Sắp xếp danh sách"
                  className="w-full sm:w-auto sm:inline-grid grid grid-cols-3 gap-1 h-9 rounded-full bg-white/85 border border-[#E2E6F2] p-0.5"
                >
                  {(
                    [
                      { id: 'newest', label: 'Mới nhất' },
                      { id: 'due', label: 'Đến hạn' },
                      { id: 'az', label: 'A–Z' },
                    ] as const
                  ).map(({ id, label }) => {
                    const active = sortMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSortMode(id)}
                        className={`h-full px-3 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#24114E] text-white'
                            : 'text-[#5E6178] hover:text-[#19172E]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Group Card List or Empty State */}
              {activeGroupCards.length === 0 ? (
                <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_12px_32px_rgba(36,17,78,0.05)] p-7 sm:p-9 text-center space-y-3.5">
                  <div className="w-12 h-12 rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center mx-auto">
                    {subTab === 'vocab' ? (
                      <BookMarked className="w-5 h-5" />
                    ) : (
                      <BookOpen className="w-5 h-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-semibold text-[#19172E]">
                      {subTab === 'vocab'
                        ? `Chưa có từ vựng nào trong ${activeGroupLabel}`
                        : `Chưa có câu nào trong ${activeGroupLabel}`}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5E6178] max-w-sm mx-auto">
                      Hãy lưu thêm từ hoặc câu khi trò chuyện và dịch câu, hệ thống sẽ tự phân loại vào nhóm này.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onGoToPractice}
                    className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#24114E] text-white text-xs sm:text-sm font-medium hover:bg-[#311869] active:scale-[0.97] transition-all cursor-pointer"
                  >
                    Quay lại luyện tập
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeGroupCards.map((card) => renderCompactCard(card, true))}
                </div>
              )}
            </div>
          </div>

          {/* 4. SELECTION MODE FIXED BAR ABOVE BOTTOM DOCK */}
          {selectionMode && (
            <div className="fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+80px)] md:bottom-5 z-[38] w-[calc(100%-24px)] max-w-xl">
              <div className="rounded-2xl bg-white/95 backdrop-blur-xl border border-[#E2E6F2] shadow-[0_12px_30px_rgba(25,23,46,0.16)] p-2.5 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={selectedGroupCards.length === 0}
                  onClick={() => {
                    handleCreateDialogue(selectedGroupCards, activeGroupLabel);
                    setSelectionMode(false);
                    setSelectedItemIds({});
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[#24114E] text-white text-xs sm:text-sm font-medium hover:bg-[#311869] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Tạo hội thoại</span>
                </button>
                <button
                  type="button"
                  disabled={selectedGroupCards.length === 0}
                  onClick={() => {
                    const ids = selectedGroupCards.map((c) => c.item.id);
                    handleDeleteItems(ids);
                    setSelectionMode(false);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[#FDE5D8] border border-[#FAD4C2] text-[#7D311B] text-xs sm:text-sm font-medium hover:bg-[#FAD4C2] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ImportNotebookSheet
        isOpen={importSheetMode !== null}
        initialMode={importSheetMode ?? 'file'}
        notebookStore={notebookStore}
        onConfirmImport={onImportRows}
        onClose={() => setImportSheetMode(null)}
      />
    </div>
  );
}
