import {
  EnrichStatus,
  GroupId,
  ItemGroupRow,
  ItemLinkRow,
  LexemeEntry,
  NotebookItem,
  NotebookItemKind,
  NotebookPos,
  NotebookSource,
  NotebookStoreData,
  PhraseKind,
  ReviewLogRow,
  SavedPhrase,
} from '../types';
import {
  getItemKind,
  hasPatternTag,
  inferPhraseKind,
  isCommentaryMeaning,
  resolvePhraseMeta,
  runClassificationSelfCheck,
} from '../utils/phraseClassifier';
import {
  MASTERED_CORRECT_COUNT,
  REVIEW_INCORRECT_PENALTY,
  REVIEW_INTERVAL_DAYS,
  ReviewResultType,
  ReviewScheduleOutcome,
  SchedulableReviewItem,
  applyReviewResult,
  getReviewIntervalDays,
  isItemDue,
  isItemMastered,
} from './reviewScheduling';

export {
  MASTERED_CORRECT_COUNT,
  REVIEW_INCORRECT_PENALTY,
  REVIEW_INTERVAL_DAYS,
  applyReviewResult,
  getItemKind,
  getReviewIntervalDays,
  hasPatternTag,
  isItemDue,
  isItemMastered,
  runClassificationSelfCheck,
};
export type { ReviewResultType, ReviewScheduleOutcome, SchedulableReviewItem };

export const NOTEBOOK_SCHEMA_VERSION = 3;
export const NOTEBOOK_STORE_STORAGE_KEY = 'lingomate_notebook_store_v2';
export const NOTEBOOK_STORE_V2_BACKUP_KEY = 'lingomate_notebook_store_v2_backup';
export const LEGACY_PHRASES_STORAGE_KEY = 'lingomate_saved_phrases_v1';
export const LEGACY_PHRASES_BACKUP_KEY = 'lingomate_saved_phrases_v1_backup';

export const NOTEBOOK_GROUPS: readonly { id: GroupId; label: string }[] = [
  { id: 'daily_life', label: 'Daily Life' },
  { id: 'work', label: 'Work' },
  { id: 'opinions', label: 'Opinions' },
  { id: 'feelings', label: 'Feelings' },
  { id: 'stories', label: 'Stories' },
  { id: 'out_about', label: 'Out & About' },
] as const;

export const GROUP_LABEL_MAP: Record<GroupId, string> = {
  daily_life: 'Daily Life',
  work: 'Work',
  opinions: 'Opinions',
  feelings: 'Feelings',
  stories: 'Stories',
  out_about: 'Out & About',
};

const VALID_GROUP_SET = new Set<GroupId>([
  'daily_life',
  'work',
  'opinions',
  'feelings',
  'stories',
  'out_about',
]);

const VALID_POS_SET = new Set<NotebookPos>([
  'n',
  'v',
  'adj',
  'adv',
  'phrase',
  'idiom',
  'phrasal_verb',
  'pattern',
]);

export interface EnrichResponsePayload {
  lemma: string;
  sense_gloss: string;
  pos: NotebookPos;
  pronunciation?: string;
  meaning_vi: string;
  nuance: string;
  cefr: string;
  example_en: string;
  synonyms: string[];
  collocations: string[];
  is_spice: boolean;
  groups: { group: GroupId; confidence: number }[];
  chunk_pattern: string;
  key_chunks: string[];
}

export interface SaveItemInput {
  text: string;
  meaningVi?: string;
  contextSentence?: string;
  source?: NotebookSource;
  kind?: NotebookItemKind | PhraseKind;
  posHint?: string;
  preserveEmptyPos?: boolean;
  pronunciation?: string;
  exampleEn?: string;
  derivatives?: string;
  similarWords?: string;
  synonymsText?: string;
  antonyms?: string;
  starred?: boolean;
  imageUrl?: string;
  createdAt?: number;
  nuanceHint?: string;
  scenarioTitleVi?: string;
  legacyTopicCategory?: string;
}

export type SaveItemResult =
  | {
      status: 'duplicate';
      existingItem: NotebookItem;
      groups: ItemGroupRow[];
    }
  | {
      status: 'saved';
      item: NotebookItem;
      groups: ItemGroupRow[];
      usedCachedLexeme: boolean;
    };

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function normalizeNotebookText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[“”"'`(\[]+|[”"'`)\].,!?;:]+$/g, '')
    .trim()
    .toLowerCase();
}

function normalizeMeaningVi(meaning: string): string {
  return meaning
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function meaningsMatchOrOverlap(a: string, b: string): boolean {
  const na = normalizeMeaningVi(a);
  const nb = normalizeMeaningVi(b);
  if (!na || !nb) return true;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const tokensA = new Set(na.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return false;
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared += 1;
  }
  const minSize = Math.min(tokensA.size, tokensB.size);
  return shared / minSize >= 0.5;
}

function stripDiacriticsLower(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizePosOptional(rawPos: string | undefined): NotebookPos | '' {
  const raw = (rawPos || '').trim().toLowerCase();
  if (!raw) return '';
  if (VALID_POS_SET.has(raw as NotebookPos)) {
    return raw as NotebookPos;
  }
  const ascii = stripDiacriticsLower(raw);
  if (ascii === 'n' || ascii === 'noun' || ascii === 'danh tu') return 'n';
  if (ascii === 'v' || ascii === 'verb' || ascii === 'dong tu') return 'v';
  if (ascii === 'adj' || ascii === 'adjective' || ascii === 'tinh tu') return 'adj';
  if (ascii === 'adv' || ascii === 'adverb' || ascii === 'trang tu') return 'adv';
  if (ascii === 'phrasal_verb' || ascii === 'phrasal verb' || ascii.includes('cum dong tu')) {
    return 'phrasal_verb';
  }
  if (ascii === 'idiom' || ascii.includes('thanh ngu')) return 'idiom';
  if (ascii === 'pattern' || ascii.includes('mau cau') || ascii.includes('cau truc')) {
    return 'pattern';
  }
  if (ascii === 'phrase' || ascii === 'cum tu' || ascii.includes('cum tu')) return 'phrase';
  return '';
}

export function normalizePos(
  rawPos: string | undefined,
  kind: NotebookItemKind
): NotebookPos {
  const mapped = normalizePosOptional(rawPos);
  if (mapped) return mapped;
  if (kind === 'sentence') return 'pattern';
  if (kind === 'phrase') return 'phrase';
  return 'n';
}

export function resolveItemKind(
  text: string,
  explicitKind?: NotebookItemKind | PhraseKind,
  pos?: string
): NotebookItemKind {
  const trimmed = text.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const resolved = getItemKind({
    text: trimmed,
    kind: explicitKind,
    pos,
  });

  if (resolved === 'sentence') {
    return 'sentence';
  }
  return words.length >= 2 ? 'phrase' : 'word';
}

const PROVISIONAL_GROUP_RULES: { group: GroupId; keywords: string[] }[] = [
  {
    group: 'work',
    keywords: [
      'work', 'office', 'meeting', 'project', 'deadline', 'colleague', 'boss',
      'client', 'report', 'email', 'job', 'career', 'task', 'schedule', 'interview',
      'công sở', 'công việc', 'đồng nghiệp', 'dự án', 'họp', 'báo cáo', 'sếp',
    ],
  },
  {
    group: 'out_about',
    keywords: [
      'travel', 'hotel', 'airport', 'flight', 'check in', 'reservation', 'traffic',
      'bus', 'train', 'taxi', 'ticket', 'trip', 'luggage', 'passport', 'direction',
      'shop', 'store', 'buy', 'price', 'bill', 'receipt', 'refund', 'order', 'menu',
      'du lịch', 'di chuyển', 'khách sạn', 'sân bay', 'mua sắm', 'dịch vụ', 'hóa đơn',
    ],
  },
  {
    group: 'feelings',
    keywords: [
      'feel', 'happy', 'sad', 'stressed', 'stressful', 'excited', 'worried', 'tired',
      'anxious', 'angry', 'grateful', 'proud', 'nervous', 'mood', 'emotion',
      'cảm xúc', 'vui', 'buồn', 'mệt', 'lo lắng', 'hào hứng', 'căng thẳng',
    ],
  },
  {
    group: 'opinions',
    keywords: [
      'think', 'believe', 'opinion', 'agree', 'disagree', 'prefer', 'rather',
      'honestly', 'actually', 'point', 'reason', 'because', 'suggest', 'recommend',
      'nghĩ', 'quan điểm', 'đồng ý', 'ý kiến', 'nên', 'theo mình',
    ],
  },
  {
    group: 'stories',
    keywords: [
      'yesterday', 'last week', 'last night', 'ago', 'remember', 'happened', 'used to',
      'suddenly', 'eventually', 'experience', 'memory', 'story',
      'hôm qua', 'tuần trước', 'kỷ niệm', 'từng', 'đã xảy ra', 'câu chuyện',
    ],
  },
];

export function inferInitialGroups(
  text: string,
  meaningVi = '',
  contextSentence = '',
  legacyTopic = ''
): { group: GroupId; confidence: number }[] {
  const legacy = legacyTopic.trim().toLowerCase();
  if (legacy.includes('công sở') || legacy.includes('công việc')) {
    return [{ group: 'work', confidence: 0.55 }];
  }
  if (legacy.includes('du lịch') || legacy.includes('mua sắm')) {
    return [{ group: 'out_about', confidence: 0.55 }];
  }
  if (
    legacy.includes('quán cà phê') ||
    legacy.includes('sức khỏe') ||
    legacy.includes('bạn bè') ||
    legacy.includes('giao tiếp')
  ) {
    return [{ group: 'daily_life', confidence: 0.5 }];
  }

  const haystack = `${text} ${meaningVi} ${contextSentence} ${legacyTopic}`.toLowerCase();
  const matched: { group: GroupId; confidence: number }[] = [];

  for (const rule of PROVISIONAL_GROUP_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      matched.push({ group: rule.group, confidence: 0.45 });
      if (matched.length >= 2) break;
    }
  }

  if (matched.length === 0) {
    matched.push({ group: 'daily_life', confidence: 0.35 });
  }
  return matched;
}

function createEmptyStore(): NotebookStoreData {
  return {
    schema_version: NOTEBOOK_SCHEMA_VERSION,
    items: [],
    lexemes: [],
    item_groups: [],
    item_links: [],
    review_log: [],
  };
}

function sanitizeStore(raw: unknown): NotebookStoreData {
  const empty = createEmptyStore();
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Record<string, unknown>;

  const items: NotebookItem[] = Array.isArray(obj.items)
    ? obj.items
        .filter((item): item is NotebookItem => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const kind = resolveItemKind(
            item.text || '',
            item.kind,
            item.pos
          );
          const enrichStatus =
            item.enrich_status === 'done' ||
            item.enrich_status === 'failed' ||
            item.enrich_status === 'pending'
              ? item.enrich_status
              : 'pending';
          const rawPosStr = typeof item.pos === 'string' ? item.pos.trim() : '';
          const sanitizedPos: NotebookPos | '' =
            rawPosStr === '' && enrichStatus === 'pending'
              ? ''
              : normalizePos(rawPosStr, kind);

          return {
            id: String(item.id || `item-${Date.now()}`),
            kind,
            text: String(item.text || '').trim(),
            lexeme_id: typeof item.lexeme_id === 'string' ? item.lexeme_id : null,
            context_sentence: String(item.context_sentence || ''),
            source:
              item.source === 'chat' ||
              item.source === 'translate' ||
              item.source === 'manual' ||
              item.source === 'long_press'
                ? item.source
                : 'chat',
            meaning_vi: String(item.meaning_vi || ''),
            pos: sanitizedPos,
            pronunciation:
              typeof item.pronunciation === 'string' ? item.pronunciation.trim() : undefined,
            example_en:
              typeof item.example_en === 'string' ? item.example_en.trim() : undefined,
            derivatives:
              typeof item.derivatives === 'string' ? item.derivatives.trim() : undefined,
            similar_words:
              typeof item.similar_words === 'string' ? item.similar_words.trim() : undefined,
            synonyms_text:
              typeof item.synonyms_text === 'string' ? item.synonyms_text.trim() : undefined,
            antonyms:
              typeof item.antonyms === 'string' ? item.antonyms.trim() : undefined,
            starred: typeof item.starred === 'boolean' ? item.starred : undefined,
            image_url:
              typeof item.image_url === 'string' ? item.image_url.trim() : undefined,
            nuance: String(item.nuance || ''),
            cefr: String(item.cefr || ''),
            is_spice: Boolean(item.is_spice),
            chunk_pattern: String(item.chunk_pattern || ''),
            key_chunks: Array.isArray(item.key_chunks)
              ? item.key_chunks.filter((c): c is string => typeof c === 'string')
              : undefined,
            enrich_status: enrichStatus,
            correct_count:
              typeof item.correct_count === 'number' && Number.isFinite(item.correct_count)
                ? Math.max(0, item.correct_count)
                : 0,
            last_correct_at:
              typeof item.last_correct_at === 'number' ? item.last_correct_at : null,
            next_due_at: typeof item.next_due_at === 'number' ? item.next_due_at : null,
            times_seen:
              typeof item.times_seen === 'number' && Number.isFinite(item.times_seen)
                ? Math.max(0, item.times_seen)
                : 0,
            created_at:
              typeof item.created_at === 'number' ? item.created_at : Date.now(),
            updated_at:
              typeof item.updated_at === 'number' ? item.updated_at : Date.now(),
          };
        })
        .filter((item) => item.text.length > 0)
    : [];

  const validItemIds = new Set(items.map((i) => i.id));

  const lexemes: LexemeEntry[] = Array.isArray(obj.lexemes)
    ? obj.lexemes.filter((l): l is LexemeEntry => Boolean(l && typeof l === 'object'))
    : [];

  const item_groups: ItemGroupRow[] = Array.isArray(obj.item_groups)
    ? obj.item_groups.filter(
        (g): g is ItemGroupRow =>
          Boolean(
            g &&
              typeof g === 'object' &&
              validItemIds.has(g.item_id) &&
              VALID_GROUP_SET.has(g.group)
          )
      )
    : [];

  const item_links: ItemLinkRow[] = Array.isArray(obj.item_links)
    ? obj.item_links.filter(
        (l): l is ItemLinkRow =>
          Boolean(
            l &&
              typeof l === 'object' &&
              validItemIds.has(l.item_id) &&
              validItemIds.has(l.linked_item_id) &&
              l.item_id !== l.linked_item_id
          )
      )
    : [];

  const review_log: ReviewLogRow[] = Array.isArray(obj.review_log)
    ? obj.review_log.filter((r): r is ReviewLogRow => Boolean(r && typeof r === 'object'))
    : [];

  return {
    schema_version: NOTEBOOK_SCHEMA_VERSION,
    items,
    lexemes,
    item_groups,
    item_links,
    review_log,
  };
}

function convertLegacyPhrase(legacy: SavedPhrase): {
  item: NotebookItem;
  groups: ItemGroupRow[];
} {
  const meta = resolvePhraseMeta(legacy);
  const kind = resolveItemKind(
    legacy.phraseEn,
    legacy.kind,
    legacy.pos
  );
  const text = legacy.phraseEn.trim();
  const rawMeaning = (legacy.meaningVi || '').trim();
  const cleanMeaning =
    kind === 'sentence' && isCommentaryMeaning(rawMeaning, text) ? '' : rawMeaning;
  const scenarioTitle = (legacy.scenarioTitleVi || '').trim();
  const isManual =
    scenarioTitle.toLowerCase().includes('tự thêm') ||
    scenarioTitle.toLowerCase().includes('excel');
  const isTranslate = scenarioTitle.toLowerCase().includes('dịch');
  const source: NotebookSource = isManual
    ? 'manual'
    : isTranslate
      ? 'translate'
      : 'chat';
  const nuance = kind === 'sentence' ? '' : (legacy.noteVi || '').trim();
  const created = typeof legacy.savedAt === 'number' && legacy.savedAt > 0 ? legacy.savedAt : Date.now();

  const item: NotebookItem = {
    id: legacy.id || `item-${created}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    text,
    lexeme_id: null,
    context_sentence: legacy.exampleEn || (kind === 'sentence' ? text : nuance || scenarioTitle),
    source,
    meaning_vi: cleanMeaning,
    pos: normalizePosOptional(legacy.pos),
    pronunciation: legacy.pronunciation?.trim() || undefined,
    example_en: legacy.exampleEn?.trim() || undefined,
    derivatives: legacy.derivatives?.trim() || undefined,
    similar_words: legacy.similarWords?.trim() || undefined,
    synonyms_text: legacy.synonymsText?.trim() || undefined,
    antonyms: legacy.antonyms?.trim() || undefined,
    starred: legacy.starred || undefined,
    image_url: legacy.imageUrl?.trim() || undefined,
    nuance,
    cefr: legacy.cefr || '',
    is_spice: Boolean(legacy.isSpice),
    chunk_pattern: legacy.chunkPattern || '',
    enrich_status: 'pending',
    correct_count: 0,
    last_correct_at: null,
    next_due_at: null,
    times_seen: 0,
    created_at: created,
    updated_at: created,
  };

  const initialGroups = inferInitialGroups(
    text,
    cleanMeaning,
    item.context_sentence,
    legacy.topicCategory || meta.topicCategory || scenarioTitle
  );
  const groups: ItemGroupRow[] = initialGroups.slice(0, 3).map((g) => ({
    item_id: item.id,
    group: g.group,
    confidence: g.confidence,
    source: 'auto',
  }));

  return { item, groups };
}

function migrateLegacyIfNeeded(): NotebookStoreData {
  const store = createEmptyStore();
  const legacyRaw = safeStorageGet(LEGACY_PHRASES_STORAGE_KEY);
  if (!legacyRaw) {
    safeStorageSet(NOTEBOOK_STORE_STORAGE_KEY, JSON.stringify(store));
    return store;
  }

  // Keep backup of old data under a separate localStorage key
  if (!safeStorageGet(LEGACY_PHRASES_BACKUP_KEY)) {
    safeStorageSet(LEGACY_PHRASES_BACKUP_KEY, legacyRaw);
  }

  try {
    const parsed = JSON.parse(legacyRaw);
    if (Array.isArray(parsed)) {
      const seenNormalized = new Set<string>();
      for (const rawEntry of parsed) {
        if (!rawEntry || typeof rawEntry !== 'object') continue;
        const legacy = rawEntry as SavedPhrase;
        if (typeof legacy.phraseEn !== 'string' || !legacy.phraseEn.trim()) continue;

        const norm = normalizeNotebookText(legacy.phraseEn);
        if (!norm || seenNormalized.has(norm)) continue;
        seenNormalized.add(norm);

        const converted = convertLegacyPhrase(legacy);
        store.items.push(converted.item);
        store.item_groups.push(...converted.groups);
      }
    }
  } catch {
    // Keep empty migrated store if old JSON was corrupted
  }

  safeStorageSet(NOTEBOOK_STORE_STORAGE_KEY, JSON.stringify(store));
  return store;
}

let cachedStore: NotebookStoreData | null = null;
const storeListeners = new Set<(store: NotebookStoreData) => void>();

function notifyListeners(store: NotebookStoreData) {
  for (const listener of storeListeners) {
    try {
      listener(store);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function loadNotebookStore(): NotebookStoreData {
  if (cachedStore) return cachedStore;

  const raw = safeStorageGet(NOTEBOOK_STORE_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && parsed.schema_version === NOTEBOOK_SCHEMA_VERSION) {
        cachedStore = sanitizeStore(parsed);
        return cachedStore;
      }

      // One-time v2 -> v3 classification migration with backup
      if (parsed && typeof parsed.schema_version === 'number' && parsed.schema_version < NOTEBOOK_SCHEMA_VERSION) {
        if (!safeStorageGet(NOTEBOOK_STORE_V2_BACKUP_KEY)) {
          safeStorageSet(NOTEBOOK_STORE_V2_BACKUP_KEY, raw);
        }
        const migrated = sanitizeStore(parsed);
        safeStorageSet(NOTEBOOK_STORE_STORAGE_KEY, JSON.stringify(migrated));
        cachedStore = migrated;
        return cachedStore;
      }
    } catch {
      // Fall through to migration/reset
    }
  }

  cachedStore = migrateLegacyIfNeeded();
  return cachedStore;
}

function commitStore(nextStore: NotebookStoreData): NotebookStoreData {
  cachedStore = nextStore;
  safeStorageSet(NOTEBOOK_STORE_STORAGE_KEY, JSON.stringify(nextStore));
  notifyListeners(nextStore);
  return nextStore;
}

export function subscribeNotebookStore(
  listener: (store: NotebookStoreData) => void
): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

export function getGroupsForItem(
  store: NotebookStoreData,
  itemId: string
): ItemGroupRow[] {
  return store.item_groups
    .filter((g) => g.item_id === itemId)
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 3);
}

export function findCachedLexeme(
  store: NotebookStoreData,
  text: string,
  meaningViHint = '',
  contextSentence = ''
): LexemeEntry | null {
  const normText = normalizeNotebookText(text);
  if (!normText) return null;

  const candidates = store.lexemes.filter(
    (lex) => normalizeNotebookText(lex.lemma) === normText
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) {
    const only = candidates[0];
    if (!meaningViHint.trim() || meaningsMatchOrOverlap(only.meaning_vi, meaningViHint)) {
      return only;
    }
    return null;
  }

  const byMeaning = meaningViHint.trim()
    ? candidates.find((c) => meaningsMatchOrOverlap(c.meaning_vi, meaningViHint))
    : undefined;
  if (byMeaning) return byMeaning;

  const ctxNorm = normalizeNotebookText(contextSentence);
  if (ctxNorm) {
    const byExample = candidates.find(
      (c) => normalizeNotebookText(c.example_en) === ctxNorm
    );
    if (byExample) return byExample;
  }

  return null;
}

export function findDuplicateSense(
  store: NotebookStoreData,
  text: string,
  meaningVi = '',
  contextSentence = '',
  posHint = ''
): NotebookItem | null {
  const normText = normalizeNotebookText(text);
  if (!normText) return null;

  const normPosHint = normalizePosOptional(posHint);

  const normCtx = normalizeNotebookText(contextSentence);
  for (const item of store.items) {
    if (normalizeNotebookText(item.text) !== normText) continue;

    if (item.kind === 'sentence' || getItemKind(item) === 'sentence') {
      return item;
    }
    if (normPosHint && item.pos && normPosHint === item.pos) {
      return item;
    }
    if (!meaningVi.trim() || !item.meaning_vi.trim()) {
      return item;
    }
    if (meaningsMatchOrOverlap(item.meaning_vi, meaningVi)) {
      return item;
    }
    if (normCtx && normalizeNotebookText(item.context_sentence) === normCtx) {
      return item;
    }
  }

  const cachedLex = findCachedLexeme(store, text, meaningVi, contextSentence);
  if (cachedLex) {
    const byLexeme = store.items.find((item) => item.lexeme_id === cachedLex.id);
    if (byLexeme) return byLexeme;
  }

  return null;
}

function buildSynonymLinksForItem(
  store: NotebookStoreData,
  targetItem: NotebookItem,
  targetSynonyms: string[]
): ItemLinkRow[] {
  const lexById = new Map(store.lexemes.map((l) => [l.id, l]));
  const targetTokens = new Set<string>([
    normalizeNotebookText(targetItem.text),
    ...(targetItem.lexeme_id && lexById.get(targetItem.lexeme_id)
      ? [normalizeNotebookText(lexById.get(targetItem.lexeme_id)!.lemma)]
      : []),
  ]);
  const targetSynSet = new Set(
    targetSynonyms.map((s) => normalizeNotebookText(s)).filter(Boolean)
  );

  const existingPairs = new Set(
    store.item_links.map((l) => `${l.item_id}::${l.linked_item_id}`)
  );
  const nextLinks = [...store.item_links];

  const addBidirectional = (aId: string, bId: string) => {
    if (aId === bId) return;
    if (!existingPairs.has(`${aId}::${bId}`)) {
      existingPairs.add(`${aId}::${bId}`);
      nextLinks.push({ item_id: aId, linked_item_id: bId, relation: 'synonym' });
    }
    if (!existingPairs.has(`${bId}::${aId}`)) {
      existingPairs.add(`${bId}::${aId}`);
      nextLinks.push({ item_id: bId, linked_item_id: aId, relation: 'synonym' });
    }
  };

  for (const other of store.items) {
    if (other.id === targetItem.id) continue;
    const otherLex = other.lexeme_id ? lexById.get(other.lexeme_id) : undefined;
    const otherNormText = normalizeNotebookText(other.text);
    const otherNormLemma = otherLex ? normalizeNotebookText(otherLex.lemma) : '';

    const matchesTargetSynonyms =
      targetSynSet.has(otherNormText) ||
      (otherNormLemma && targetSynSet.has(otherNormLemma));

    const otherSynMatchesTarget =
      otherLex?.synonyms?.some((s) => targetTokens.has(normalizeNotebookText(s))) ?? false;

    if (matchesTargetSynonyms || otherSynMatchesTarget) {
      addBidirectional(targetItem.id, other.id);
    }
  }

  return nextLinks;
}

export function saveItemToStore(input: SaveItemInput): SaveItemResult {
  const store = loadNotebookStore();
  const cleanText = input.text.trim();
  const kind = resolveItemKind(cleanText, input.kind, input.posHint);
  const rawMeaning = (input.meaningVi || '').trim();
  const cleanMeaning =
    kind === 'sentence' && isCommentaryMeaning(rawMeaning, cleanText) ? '' : rawMeaning;
  const cleanExample = (input.exampleEn || '').trim();
  const contextSentence =
    (input.contextSentence || '').trim() ||
    cleanExample ||
    (kind === 'sentence' ? cleanText : '');

  const duplicate = findDuplicateSense(
    store,
    cleanText,
    cleanMeaning,
    contextSentence,
    input.posHint
  );
  if (duplicate) {
    return {
      status: 'duplicate',
      existingItem: duplicate,
      groups: getGroupsForItem(store, duplicate.id),
    };
  }

  const now =
    typeof input.createdAt === 'number' && Number.isFinite(input.createdAt)
      ? input.createdAt
      : Date.now();
  const itemId = `item-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const cachedLexeme = findCachedLexeme(store, cleanText, cleanMeaning, contextSentence);
  const parsedPos = input.preserveEmptyPos
    ? normalizePosOptional(input.posHint)
    : normalizePos(input.posHint, kind);

  if (cachedLexeme) {
    const finalPos = parsedPos || cachedLexeme.pos;
    const resolvedKind = resolveItemKind(cleanText, input.kind, finalPos);
    const item: NotebookItem = {
      id: itemId,
      kind: resolvedKind,
      text: cleanText,
      lexeme_id: cachedLexeme.id,
      context_sentence: contextSentence,
      source: input.source || 'chat',
      meaning_vi: cleanMeaning || cachedLexeme.meaning_vi,
      pos: finalPos,
      pronunciation: (input.pronunciation || '').trim() || undefined,
      example_en: cleanExample || cachedLexeme.example_en || undefined,
      derivatives: (input.derivatives || '').trim() || undefined,
      similar_words: (input.similarWords || '').trim() || undefined,
      synonyms_text: (input.synonymsText || '').trim() || undefined,
      antonyms: (input.antonyms || '').trim() || undefined,
      starred: input.starred || undefined,
      image_url: (input.imageUrl || '').trim() || undefined,
      nuance: (input.nuanceHint || '').trim() || cachedLexeme.nuance,
      cefr: cachedLexeme.cefr,
      is_spice: cachedLexeme.is_spice_default,
      chunk_pattern: cachedLexeme.chunk_pattern || '',
      key_chunks: cachedLexeme.key_chunks,
      enrich_status: 'done',
      correct_count: 0,
      last_correct_at: null,
      next_due_at: null,
      times_seen: 0,
      created_at: now,
      updated_at: Date.now(),
    };

    const cachedGroups =
      cachedLexeme.groups_default && cachedLexeme.groups_default.length > 0
        ? cachedLexeme.groups_default.slice(0, 3)
        : inferInitialGroups(
            cleanText,
            item.meaning_vi,
            contextSentence,
            input.legacyTopicCategory || input.scenarioTitleVi || ''
          );

    const newGroupRows: ItemGroupRow[] = cachedGroups.map((g) => ({
      item_id: item.id,
      group: g.group,
      confidence: g.confidence,
      source: 'auto',
    }));

    const intermediateStore: NotebookStoreData = {
      ...store,
      items: [item, ...store.items],
      item_groups: [...store.item_groups, ...newGroupRows],
    };
    const nextLinks = buildSynonymLinksForItem(
      intermediateStore,
      item,
      cachedLexeme.synonyms
    );
    commitStore({
      ...intermediateStore,
      item_links: nextLinks,
    });

    return {
      status: 'saved',
      item,
      groups: newGroupRows,
      usedCachedLexeme: true,
    };
  }

  const item: NotebookItem = {
    id: itemId,
    kind,
    text: cleanText,
    lexeme_id: null,
    context_sentence: contextSentence,
    source: input.source || 'chat',
    meaning_vi: cleanMeaning,
    pos: parsedPos,
    pronunciation: (input.pronunciation || '').trim() || undefined,
    example_en: cleanExample || undefined,
    derivatives: (input.derivatives || '').trim() || undefined,
    similar_words: (input.similarWords || '').trim() || undefined,
    synonyms_text: (input.synonymsText || '').trim() || undefined,
    antonyms: (input.antonyms || '').trim() || undefined,
    starred: input.starred || undefined,
    image_url: (input.imageUrl || '').trim() || undefined,
    nuance:
      input.nuanceHint !== undefined
        ? input.nuanceHint.trim()
        : kind === 'sentence'
          ? ''
          : '',
    cefr: '',
    is_spice: false,
    chunk_pattern: '',
    enrich_status: 'pending',
    correct_count: 0,
    last_correct_at: null,
    next_due_at: null,
    times_seen: 0,
    created_at: now,
    updated_at: Date.now(),
  };

  const initialGroups = inferInitialGroups(
    cleanText,
    cleanMeaning,
    contextSentence,
    input.legacyTopicCategory || input.scenarioTitleVi || ''
  );
  const newGroupRows: ItemGroupRow[] = initialGroups.slice(0, 3).map((g) => ({
    item_id: item.id,
    group: g.group,
    confidence: g.confidence,
    source: 'auto',
  }));

  commitStore({
    ...store,
    items: [item, ...store.items],
    item_groups: [...store.item_groups, ...newGroupRows],
  });

  return {
    status: 'saved',
    item,
    groups: newGroupRows,
    usedCachedLexeme: false,
  };
}

export interface DeletedNotebookSnapshot {
  items: NotebookItem[];
  item_groups: ItemGroupRow[];
  item_links: ItemLinkRow[];
  review_log: ReviewLogRow[];
}

export function undoSaveItem(itemId: string): void {
  removeItemFromStore(itemId);
}

export function removeItemsFromStore(itemIds: string[]): DeletedNotebookSnapshot {
  const emptySnapshot: DeletedNotebookSnapshot = {
    items: [],
    item_groups: [],
    item_links: [],
    review_log: [],
  };
  const idSet = new Set(itemIds.filter(Boolean));
  if (idSet.size === 0) return emptySnapshot;

  const store = loadNotebookStore();
  const removedItems = store.items.filter((i) => idSet.has(i.id));
  if (removedItems.length === 0) return emptySnapshot;

  const snapshot: DeletedNotebookSnapshot = {
    items: removedItems,
    item_groups: store.item_groups.filter((g) => idSet.has(g.item_id)),
    item_links: store.item_links.filter(
      (l) => idSet.has(l.item_id) || idSet.has(l.linked_item_id)
    ),
    review_log: store.review_log.filter((r) => idSet.has(r.item_id)),
  };

  commitStore({
    ...store,
    items: store.items.filter((i) => !idSet.has(i.id)),
    item_groups: store.item_groups.filter((g) => !idSet.has(g.item_id)),
    item_links: store.item_links.filter(
      (l) => !idSet.has(l.item_id) && !idSet.has(l.linked_item_id)
    ),
    review_log: store.review_log.filter((r) => !idSet.has(r.item_id)),
  });

  return snapshot;
}

export function restoreItemsToStore(snapshot: DeletedNotebookSnapshot): void {
  if (!snapshot || snapshot.items.length === 0) return;
  const store = loadNotebookStore();
  const existingItemIds = new Set(store.items.map((i) => i.id));
  const itemsToRestore = snapshot.items.filter((i) => !existingItemIds.has(i.id));
  if (itemsToRestore.length === 0) return;

  const restoredIds = new Set(itemsToRestore.map((i) => i.id));
  const allValidIds = new Set([
    ...store.items.map((i) => i.id),
    ...itemsToRestore.map((i) => i.id),
  ]);

  const existingGroupKeys = new Set(
    store.item_groups.map((g) => `${g.item_id}::${g.group}`)
  );
  const groupsToRestore = snapshot.item_groups.filter(
    (g) => restoredIds.has(g.item_id) && !existingGroupKeys.has(`${g.item_id}::${g.group}`)
  );

  const existingLinkKeys = new Set(
    store.item_links.map((l) => `${l.item_id}::${l.linked_item_id}`)
  );
  const linksToRestore = snapshot.item_links.filter(
    (l) =>
      allValidIds.has(l.item_id) &&
      allValidIds.has(l.linked_item_id) &&
      !existingLinkKeys.has(`${l.item_id}::${l.linked_item_id}`)
  );

  const existingReviewIds = new Set(store.review_log.map((r) => r.id));
  const reviewsToRestore = snapshot.review_log.filter(
    (r) => restoredIds.has(r.item_id) && !existingReviewIds.has(r.id)
  );

  const mergedItems = [...itemsToRestore, ...store.items].sort(
    (a, b) => b.created_at - a.created_at
  );

  commitStore({
    ...store,
    items: mergedItems,
    item_groups: [...store.item_groups, ...groupsToRestore],
    item_links: [...store.item_links, ...linksToRestore],
    review_log: [...reviewsToRestore, ...store.review_log].sort((a, b) => b.at - a.at),
  });
}

export function removeItemFromStore(itemId: string): void {
  removeItemsFromStore([itemId]);
}

export function setItemGroupsAndSpice(
  itemId: string,
  groups: GroupId[],
  isSpice: boolean
): void {
  const store = loadNotebookStore();
  const target = store.items.find((i) => i.id === itemId);
  if (!target) return;

  const uniqueGroups: GroupId[] = [];
  for (const g of groups) {
    if (VALID_GROUP_SET.has(g) && !uniqueGroups.includes(g)) {
      uniqueGroups.push(g);
      if (uniqueGroups.length >= 3) break;
    }
  }

  const nextItems = store.items.map((item) =>
    item.id === itemId
      ? { ...item, is_spice: isSpice, updated_at: Date.now() }
      : item
  );

  const preservedOtherGroups = store.item_groups.filter((g) => g.item_id !== itemId);
  const userRows: ItemGroupRow[] = uniqueGroups.map((group) => ({
    item_id: itemId,
    group,
    confidence: 1,
    source: 'user',
  }));

  commitStore({
    ...store,
    items: nextItems,
    item_groups: [...preservedOtherGroups, ...userRows],
  });
}


export function updateItemMeaningManual(itemId: string, meaningVi: string): void {
  const clean = meaningVi.trim();
  if (!clean) return;
  const store = loadNotebookStore();
  const target = store.items.find((i) => i.id === itemId);
  if (!target) return;

  commitStore({
    ...store,
    items: store.items.map((item) =>
      item.id === itemId
        ? { ...item, meaning_vi: clean, updated_at: Date.now() }
        : item
    ),
  });
}

export function importLegacyPhrasesToStore(legacyItems: SavedPhrase[]): number {
  if (legacyItems.length === 0) return 0;
  const store = loadNotebookStore();
  const newItems: NotebookItem[] = [];
  const newGroups: ItemGroupRow[] = [];

  for (const legacy of legacyItems) {
    if (!legacy.phraseEn || !legacy.phraseEn.trim()) continue;
    const dup = findDuplicateSense(
      { ...store, items: [...newItems, ...store.items] },
      legacy.phraseEn,
      legacy.meaningVi,
      legacy.noteVi || legacy.scenarioTitleVi || ''
    );
    if (dup) continue;

    const converted = convertLegacyPhrase(legacy);
    converted.item.source = 'manual';
    newItems.push(converted.item);
    newGroups.push(...converted.groups);
  }

  if (newItems.length === 0) return 0;

  commitStore({
    ...store,
    items: [...newItems, ...store.items],
    item_groups: [...store.item_groups, ...newGroups],
  });
  return newItems.length;
}

export function applyEnrichmentSuccess(
  itemId: string,
  payload: EnrichResponsePayload
): void {
  const store = loadNotebookStore();
  const target = store.items.find((i) => i.id === itemId);
  if (!target) return;

  const lemmaNorm = normalizeNotebookText(payload.lemma || target.text) || normalizeNotebookText(target.text);
  const senseGlossNorm = (payload.sense_gloss || 'general').trim().toLowerCase().replace(/\s+/g, ' ');
  const senseKey = `${lemmaNorm}::${senseGlossNorm}`;

  let lexeme = store.lexemes.find((l) => l.sense_key === senseKey);
  const now = Date.now();

  if (!lexeme) {
    lexeme = {
      id: `lex-${now}-${Math.random().toString(36).slice(2, 7)}`,
      lemma: payload.lemma.trim() || target.text,
      sense_key: senseKey,
      pos: normalizePos(payload.pos, target.kind),
      meaning_vi: payload.meaning_vi.trim() || target.meaning_vi,
      nuance: payload.nuance.trim(),
      cefr: payload.cefr.trim(),
      example_en: payload.example_en.trim(),
      synonyms: payload.synonyms,
      collocations: payload.collocations,
      is_spice_default: payload.is_spice,
      groups_default: payload.groups.slice(0, 3),
      chunk_pattern: payload.chunk_pattern,
      key_chunks: payload.key_chunks,
      enriched_at: now,
    };
  }

  const nextLexemes = store.lexemes.some((l) => l.id === lexeme!.id)
    ? store.lexemes.map((l) => (l.id === lexeme!.id ? lexeme! : l))
    : [lexeme, ...store.lexemes];

  const existingItemGroups = store.item_groups.filter((g) => g.item_id === itemId);
  const hasUserGroups = existingItemGroups.some((g) => g.source === 'user');

  const nextItemGroups = hasUserGroups
    ? store.item_groups
    : [
        ...store.item_groups.filter((g) => g.item_id !== itemId),
        ...payload.groups.slice(0, 3).map((g) => ({
          item_id: itemId,
          group: g.group,
          confidence: g.confidence,
          source: 'auto' as const,
        })),
      ];

  const normalizedPos = normalizePos(payload.pos, target.kind);
  const finalPos: NotebookPos = target.pos ? target.pos : normalizedPos;
  const nextKind = resolveItemKind(target.text, undefined, finalPos);

  const resolvedMeaning =
    target.meaning_vi.trim() &&
    !(nextKind === 'sentence' && isCommentaryMeaning(target.meaning_vi, target.text))
      ? target.meaning_vi
      : payload.meaning_vi.trim() || lexeme.meaning_vi;

  const updatedItem: NotebookItem = {
    ...target,
    kind: nextKind,
    lexeme_id: lexeme.id,
    pos: finalPos,
    pronunciation:
      target.pronunciation ||
      (typeof payload.pronunciation === 'string' ? payload.pronunciation.trim() : '') ||
      undefined,
    example_en: target.example_en || payload.example_en.trim() || undefined,
    meaning_vi: resolvedMeaning,
    nuance: target.nuance || payload.nuance.trim(),
    cefr: target.cefr || payload.cefr.trim(),
    is_spice: hasUserGroups ? target.is_spice : target.is_spice || payload.is_spice,
    chunk_pattern: target.chunk_pattern || payload.chunk_pattern.trim(),
    key_chunks:
      target.key_chunks && target.key_chunks.length > 0
        ? target.key_chunks
        : payload.key_chunks,
    enrich_status: 'done',
    updated_at: now,
  };

  const nextItems = store.items.map((i) => (i.id === itemId ? updatedItem : i));
  const intermediateStore: NotebookStoreData = {
    ...store,
    items: nextItems,
    lexemes: nextLexemes,
    item_groups: nextItemGroups,
  };

  const nextLinks = buildSynonymLinksForItem(
    intermediateStore,
    updatedItem,
    payload.synonyms
  );

  commitStore({
    ...intermediateStore,
    item_links: nextLinks,
  });
}

export function getPendingEnrichmentItems(limit = 3): NotebookItem[] {
  const store = loadNotebookStore();
  return store.items
    .filter((i) => i.enrich_status === 'pending')
    .sort((a, b) => b.created_at - a.created_at)
    .slice(0, limit);
}

export function getItemById(itemId: string): NotebookItem | undefined {
  return loadNotebookStore().items.find((i) => i.id === itemId);
}

export function isTextSavedInStore(text: string): boolean {
  const norm = normalizeNotebookText(text);
  if (!norm) return false;
  return loadNotebookStore().items.some(
    (item) => normalizeNotebookText(item.text) === norm
  );
}

export function toSavedPhrases(store: NotebookStoreData): SavedPhrase[] {
  const itemById = new Map(store.items.map((i) => [i.id, i]));
  const groupsByItem = new Map<string, ItemGroupRow[]>();

  for (const row of store.item_groups) {
    const list = groupsByItem.get(row.item_id) ?? [];
    list.push(row);
    groupsByItem.set(row.item_id, list);
  }

  const synonymsByItem = new Map<string, string[]>();
  for (const link of store.item_links) {
    if (link.relation !== 'synonym') continue;
    const linked = itemById.get(link.linked_item_id);
    if (!linked) continue;
    const list = synonymsByItem.get(link.item_id) ?? [];
    if (!list.includes(linked.text)) {
      list.push(linked.text);
    }
    synonymsByItem.set(link.item_id, list);
  }

  return store.items.map((item) => {
    const rows = (groupsByItem.get(item.id) ?? [])
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 3);
    const groupIds = rows.map((r) => r.group);
    const primaryLabel =
      groupIds.length > 0 ? GROUP_LABEL_MAP[groupIds[0]] : 'Daily Life';

    return {
      id: item.id,
      phraseEn: item.text,
      meaningVi: item.meaning_vi,
      noteVi: getItemKind(item) === 'sentence' ? undefined : item.nuance || undefined,
      scenarioTitleVi: item.context_sentence,
      savedAt: item.created_at,
      kind: getItemKind(item),
      itemKind: item.kind,
      topicCategory: primaryLabel,
      pos: item.pos,
      groups: groupIds,
      isSpice: item.is_spice,
      cefr: item.cefr,
      enrichStatus: item.enrich_status,
      chunkPattern: item.chunk_pattern,
      synonymTexts: synonymsByItem.get(item.id),
      pronunciation: item.pronunciation,
      exampleEn: item.example_en || lexemeExampleForExport(store, item),
      derivatives: item.derivatives,
      similarWords: item.similar_words,
      synonymsText: item.synonyms_text,
      antonyms: item.antonyms,
      starred: item.starred,
      imageUrl: item.image_url,
    };
  });
}

function lexemeExampleForExport(store: NotebookStoreData, item: NotebookItem): string | undefined {
  if (item.lexeme_id) {
    const lex = store.lexemes.find((l) => l.id === item.lexeme_id);
    if (lex?.example_en?.trim()) return lex.example_en.trim();
  }
  const ctx = item.context_sentence.trim();
  if (ctx && normalizeNotebookText(ctx) !== normalizeNotebookText(item.text)) {
    return ctx;
  }
  return undefined;
}

export interface LinkedSynonymInfo {
  id: string;
  text: string;
  meaningVi: string;
}

export interface NotebookCardData {
  item: NotebookItem;
  groups: GroupId[];
  primaryGroup: GroupId;
  exampleSentence: string;
  linkedSynonyms: LinkedSynonymInfo[];
  usageHistory: ReviewLogRow[];
  isDue: boolean;
  isMastered: boolean;
}

export function selectNotebookCards(
  store: NotebookStoreData,
  now = Date.now()
): NotebookCardData[] {
  const itemById = new Map(store.items.map((item) => [item.id, item]));
  const lexemeById = new Map(store.lexemes.map((lex) => [lex.id, lex]));

  const groupsByItem = new Map<string, ItemGroupRow[]>();
  for (const row of store.item_groups) {
    const list = groupsByItem.get(row.item_id) ?? [];
    list.push(row);
    groupsByItem.set(row.item_id, list);
  }

  const synonymsByItem = new Map<string, LinkedSynonymInfo[]>();
  for (const link of store.item_links) {
    if (link.relation !== 'synonym') continue;
    const linked = itemById.get(link.linked_item_id);
    if (!linked) continue;
    const list = synonymsByItem.get(link.item_id) ?? [];
    if (!list.some((s) => s.id === linked.id)) {
      list.push({
        id: linked.id,
        text: linked.text,
        meaningVi: linked.meaning_vi,
      });
    }
    synonymsByItem.set(link.item_id, list);
  }

  const reviewsByItem = new Map<string, ReviewLogRow[]>();
  for (const log of store.review_log) {
    const list = reviewsByItem.get(log.item_id) ?? [];
    list.push(log);
    reviewsByItem.set(log.item_id, list);
  }

  return store.items.map((item) => {
    const lex = item.lexeme_id ? lexemeById.get(item.lexeme_id) : undefined;
    const groupRows = (groupsByItem.get(item.id) ?? [])
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 3);
    const groups: GroupId[] =
      groupRows.length > 0 ? groupRows.map((g) => g.group) : ['daily_life'];

    const itemExample = (item.example_en || '').trim();
    const lexExample = (lex?.example_en || '').trim();
    const ctx = item.context_sentence.trim();
    let exampleSentence = '';
    if (itemExample && normalizeNotebookText(itemExample) !== normalizeNotebookText(item.text)) {
      exampleSentence = itemExample;
    } else if (lexExample && normalizeNotebookText(lexExample) !== normalizeNotebookText(item.text)) {
      exampleSentence = lexExample;
    } else if (
      item.kind !== 'sentence' &&
      ctx &&
      normalizeNotebookText(ctx) !== normalizeNotebookText(item.text) &&
      ctx.split(/\s+/).filter(Boolean).length >= 3
    ) {
      exampleSentence = ctx;
    }

    const usageHistory = (reviewsByItem.get(item.id) ?? [])
      .slice()
      .sort((a, b) => b.at - a.at);

    return {
      item,
      groups,
      primaryGroup: groups[0],
      exampleSentence,
      linkedSynonyms: synonymsByItem.get(item.id) ?? [],
      usageHistory,
      isDue: isItemDue(item, now),
      isMastered: isItemMastered(item),
    };
  });
}

export function recordItemReview(
  itemId: string,
  result: ReviewResultType,
  now = Date.now(),
  sessionId = 'review',
  note = ''
): ReviewScheduleOutcome<NotebookItem> | null {
  const store = loadNotebookStore();
  const target = store.items.find((item) => item.id === itemId);
  if (!target) return null;

  const outcome = applyReviewResult(target, result, now, sessionId, note);
  const nextItems =
    result === 'correct_hinted'
      ? store.items
      : store.items.map((item) =>
          item.id === itemId ? { ...outcome.item, updated_at: now } : item
        );

  commitStore({
    ...store,
    items: nextItems,
    review_log: [outcome.reviewLog, ...store.review_log],
  });

  return outcome;
}

export function getMasteredProgress(store: NotebookStoreData): {
  masteredCount: number;
  totalCount: number;
} {
  const totalCount = store.items.length;
  let masteredCount = 0;
  for (const item of store.items) {
    if (isItemMastered(item)) {
      masteredCount += 1;
    }
  }
  return { masteredCount, totalCount };
}

export function ensureLegacyVocabKind(phrase: string, explicit?: 'vocab' | 'sentence', pos?: string) {
  return inferPhraseKind(phrase, explicit, pos);
}
