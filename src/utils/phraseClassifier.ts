import { NotebookItemKind, PhraseKind, SavedPhrase } from '../types';

export const TOPIC_CATEGORIES = [
  'Quán cà phê & Ăn uống',
  'Công sở & Công việc',
  'Du lịch & Di chuyển',
  'Mua sắm & Dịch vụ',
  'Bạn bè & Cuối tuần',
  'Sức khỏe & Thói quen',
  'Giao tiếp hằng ngày',
] as const;

const TOPIC_KEYWORDS: { category: string; keywords: string[] }[] = [
  {
    category: 'Quán cà phê & Ăn uống',
    keywords: [
      'cà phê',
      'ăn uống',
      'bữa',
      'món',
      'nấu',
      'trà',
      'nhà hàng',
      'quán',
      'coffee',
      'latte',
      'brew',
      'tea',
      'food',
      'meal',
      'lunch',
      'dinner',
      'breakfast',
      'cook',
      'hungry',
      'drink',
      'sugar',
      'order',
      'delicious',
      'restaurant',
      'cafe',
      'stir-fry',
      'noodle',
    ],
  },
  {
    category: 'Công sở & Công việc',
    keywords: [
      'công sở',
      'công việc',
      'đồng nghiệp',
      'dự án',
      'họp',
      'deadline',
      'báo cáo',
      'phỏng vấn',
      'sếp',
      'work',
      'office',
      'meeting',
      'project',
      'colleague',
      'team',
      'boss',
      'client',
      'email',
      'report',
      'job',
      'career',
      'task',
      'schedule',
      'coming along',
      'tight',
    ],
  },
  {
    category: 'Du lịch & Di chuyển',
    keywords: [
      'du lịch',
      'di chuyển',
      'khách sạn',
      'sân bay',
      'kẹt xe',
      'đường',
      'chuyến bay',
      'phòng',
      'xe',
      'travel',
      'hotel',
      'airport',
      'flight',
      'check in',
      'reservation',
      'traffic',
      'bus',
      'train',
      'taxi',
      'ticket',
      'trip',
      'luggage',
      'passport',
      'direction',
      'packed',
    ],
  },
  {
    category: 'Mua sắm & Dịch vụ',
    keywords: [
      'mua sắm',
      'dịch vụ',
      'giá',
      'hóa đơn',
      'thanh toán',
      'cửa hàng',
      'giảm giá',
      'shop',
      'store',
      'buy',
      'price',
      'cost',
      'discount',
      'pay',
      'bill',
      'receipt',
      'size',
      'exchange',
      'refund',
      'deliver',
      'shipping',
    ],
  },
  {
    category: 'Bạn bè & Cuối tuần',
    keywords: [
      'bạn bè',
      'gia đình',
      'cuối tuần',
      'giải trí',
      'phim',
      'chơi',
      'tiệc',
      'weekend',
      'friend',
      'family',
      'party',
      'movie',
      'hang out',
      'catch up',
      'lined up',
      'fun',
      'music',
      'concert',
      'game',
      'hobby',
    ],
  },
  {
    category: 'Sức khỏe & Thói quen',
    keywords: [
      'sức khỏe',
      'thói quen',
      'ngủ',
      'mệt',
      'bác sĩ',
      'tập',
      'thể dục',
      'health',
      'sleep',
      'tired',
      'doctor',
      'gym',
      'workout',
      'exercise',
      'sick',
      'headache',
      'rest',
      'habit',
      'routine',
      'wake up',
      'morning',
    ],
  },
];

export interface KindClassifiableItem {
  text?: string;
  phraseEn?: string;
  kind?: NotebookItemKind | PhraseKind;
  pos?: string;
  chunk_pattern?: string;
  chunkPattern?: string;
}

/**
 * Single source of truth for classifying any saved item as `'vocab'` or `'sentence'`.
 * Automatic rules:
 * 1. `'sentence'` if text ends with `.`, `?`, or `!`, has >= 5 words, or `pos` is `'pattern'` / `'sentence'`.
 * 2. Otherwise `'vocab'`. (`pos` never turns a sentence into `'vocab'`.)
 */
export function getItemKind(item: KindClassifiableItem): PhraseKind {
  const rawText = (item.text ?? item.phraseEn ?? '').trim();
  const words = rawText.split(/\s+/).filter(Boolean);
  const endsLikeSentence = /[.?!]$/.test(rawText);
  const posLower = (item.pos || '').trim().toLowerCase();
  const isPatternOrSentencePos =
    posLower === 'pattern' ||
    posLower === 'sentence' ||
    posLower.includes('mẫu câu') ||
    posLower.includes('cấu trúc câu');

  if (endsLikeSentence || words.length >= 5 || isPatternOrSentencePos) {
    return 'sentence';
  }

  return 'vocab';
}

/**
 * The "mẫu câu" tag appears ONLY on items of kind `'sentence'`
 * that have a chunk pattern or `pos === 'pattern'`.
 */
export function hasPatternTag(item: KindClassifiableItem): boolean {
  if (getItemKind(item) !== 'sentence') return false;
  const chunkPattern = (item.chunk_pattern ?? item.chunkPattern ?? '').trim();
  const posLower = (item.pos || '').trim().toLowerCase();
  return (
    Boolean(chunkPattern) ||
    posLower === 'pattern' ||
    posLower.includes('mẫu câu')
  );
}

export interface ClassificationSelfCheckResult {
  text: string;
  expected: PhraseKind;
  actual: PhraseKind;
  pass: boolean;
}

const CLASSIFICATION_SELF_CHECK_CASES: readonly {
  text: string;
  expected: PhraseKind;
}[] = [
  { text: 'What are you doing later?', expected: 'sentence' },
  { text: 'My favorite band is playing live tonight.', expected: 'sentence' },
  { text: 'How has your day been going so far?', expected: 'sentence' },
  { text: "I can't help but + V-ing", expected: 'sentence' },
  { text: 'sound', expected: 'vocab' },
  { text: 'so far', expected: 'vocab' },
  { text: 'look forward to', expected: 'vocab' },
  { text: 'take it easy', expected: 'vocab' },
];

let didPrintSelfCheckInDev = false;

export function runClassificationSelfCheck(): ClassificationSelfCheckResult[] {
  const results = CLASSIFICATION_SELF_CHECK_CASES.map(({ text, expected }) => {
    const actual = getItemKind({ text });
    return {
      text,
      expected,
      actual,
      pass: actual === expected,
    };
  });

  if (
    typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { DEV?: boolean } }).env?.DEV &&
    !didPrintSelfCheckInDev
  ) {
    didPrintSelfCheckInDev = true;
    console.log('[LingoMate] getItemKind self-check:', results);
  }

  return results;
}

export function inferPhraseKind(
  phraseEn: string,
  explicitKind?: PhraseKind,
  pos?: string
): PhraseKind {
  return getItemKind({
    text: phraseEn,
    kind: explicitKind,
    pos,
  });
}

export function inferTopicCategory(
  phraseEn: string,
  meaningVi: string,
  scenarioTitleVi = '',
  noteVi = '',
  explicitCategory?: string
): string {
  if (explicitCategory && explicitCategory.trim()) {
    return explicitCategory.trim();
  }

  const haystack = `${scenarioTitleVi} ${phraseEn} ${meaningVi} ${noteVi}`.toLowerCase();

  for (const rule of TOPIC_KEYWORDS) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.category;
    }
  }

  return 'Giao tiếp hằng ngày';
}

export function resolvePhraseMeta(item: SavedPhrase): {
  kind: PhraseKind;
  topicCategory: string;
} {
  return {
    kind: getItemKind(item),
    topicCategory: inferTopicCategory(
      item.phraseEn,
      item.meaningVi,
      item.scenarioTitleVi,
      item.noteVi || '',
      item.topicCategory
    ),
  };
}

const COMMENTARY_PREFIXES = [
  'tốt lắm',
  'rất tốt',
  'tuyệt vời',
  'xuất sắc',
  'khá ổn',
  'chuẩn tự nhiên',
  'ghi nhận ý',
  'câu của bạn',
  'bạn nói',
  'bạn đã',
  'bạn nên',
  'bạn có thể',
  'bạn dùng',
  'gợi ý nâng cấp',
  'sửa nhẹ',
  'rất rõ ràng',
  'câu này rất',
  'cách nói này',
  'chính xác!',
  'hay lắm',
  'làm tốt lắm',
];

export function isCommentaryMeaning(meaningVi: string, phraseEn = ''): boolean {
  const clean = (meaningVi || '').trim();
  if (!clean) return true;
  if (phraseEn && clean.toLowerCase() === phraseEn.trim().toLowerCase()) {
    return true;
  }
  const lower = clean.toLowerCase();
  if (COMMENTARY_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return true;
  }
  if (
    lower.includes('câu của bạn') ||
    lower.includes('bạn có thể nâng cấp') ||
    lower.includes('rất rõ ràng và dễ hiểu') ||
    lower.includes('áp dụng từ vựng') ||
    lower.includes('người bản xứ')
  ) {
    return true;
  }
  return false;
}
