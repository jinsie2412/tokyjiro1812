export type LevelId = 'A1' | 'A2' | 'B1' | 'B2';
export type CorrectionMode = 'gentle' | 'detailed';
export type TutorId = 'maya' | 'leo';

export interface TutorProfile {
  id: TutorId;
  name: string;
  roleVi: string;
  personalityVi: string;
  voiceName: 'Kore' | 'Puck';
  avatarUrl: string;
  accentStyle: string;
}

export interface DailyScenario {
  id: string;
  titleVi: string;
  titleEn: string;
  contextVi: string;
  contextEn: string;
  category: 'daily' | 'work' | 'social' | 'travel';
  starterPromptEn: string;
}

export interface MistakeItem {
  original: string;
  correction: string;
  explanationVi: string;
}

export interface KeyPhrase {
  phraseEn: string;
  meaningVi: string;
  exampleEn: string;
}

export interface SuggestedReply {
  en: string;
  vi: string;
}

export interface TurnCorrection {
  hasMistake: boolean;
  correctedSentence: string;
  naturalAlternative: string;
  sentenceMeaningVi?: string;
  mistakeBreakdown: MistakeItem[];
  encouragementVi: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  textEn: string;
  textViHint?: string;
  timestamp: number;
  correction?: TurnCorrection;
  keyPhrase?: KeyPhrase;
  suggestedReplies?: SuggestedReply[];
  audioBase64?: string;
  viaVoice?: boolean;
  sendStatus?: 'sending' | 'failed' | 'retrying';
}

export type PhraseKind = 'vocab' | 'sentence';

export type NotebookItemKind = 'word' | 'phrase' | 'sentence';
export type NotebookSource = 'chat' | 'translate' | 'manual' | 'long_press';
export type NotebookPos =
  | 'n'
  | 'v'
  | 'adj'
  | 'adv'
  | 'phrase'
  | 'idiom'
  | 'phrasal_verb'
  | 'pattern';
export type EnrichStatus = 'pending' | 'done' | 'failed';
export type GroupId =
  | 'daily_life'
  | 'work'
  | 'opinions'
  | 'feelings'
  | 'stories'
  | 'out_about';

export interface NotebookItem {
  id: string;
  kind: NotebookItemKind;
  text: string;
  lexeme_id: string | null;
  context_sentence: string;
  source: NotebookSource;
  meaning_vi: string;
  pos: NotebookPos | '';
  pronunciation?: string;
  example_en?: string;
  derivatives?: string;
  similar_words?: string;
  synonyms_text?: string;
  antonyms?: string;
  starred?: boolean;
  image_url?: string;
  nuance: string;
  cefr: string;
  is_spice: boolean;
  chunk_pattern: string;
  key_chunks?: string[];
  enrich_status: EnrichStatus;
  correct_count: number;
  last_correct_at: number | null;
  next_due_at: number | null;
  times_seen: number;
  created_at: number;
  updated_at: number;
}

export interface LexemeEntry {
  id: string;
  lemma: string;
  sense_key: string;
  pos: NotebookPos;
  meaning_vi: string;
  nuance: string;
  cefr: string;
  example_en: string;
  synonyms: string[];
  collocations: string[];
  is_spice_default: boolean;
  groups_default?: { group: GroupId; confidence: number }[];
  chunk_pattern?: string;
  key_chunks?: string[];
  enriched_at: number;
}

export interface ItemGroupRow {
  item_id: string;
  group: GroupId;
  confidence: number;
  source: 'auto' | 'user';
}

export interface ItemLinkRow {
  item_id: string;
  linked_item_id: string;
  relation: 'synonym';
}

export interface ReviewLogRow {
  id: string;
  item_id: string;
  session_id: string;
  at: number;
  event: 'used_correct' | 'used_incorrect' | 'used_correct_hinted' | 'seen';
  note: string;
}

export interface NotebookStoreData {
  schema_version: number;
  items: NotebookItem[];
  lexemes: LexemeEntry[];
  item_groups: ItemGroupRow[];
  item_links: ItemLinkRow[];
  review_log: ReviewLogRow[];
}

export interface SavedPhrase {
  id: string;
  phraseEn: string;
  meaningVi: string;
  originalWrong?: string;
  noteVi?: string;
  scenarioTitleVi: string;
  savedAt: number;
  kind?: PhraseKind;
  topicCategory?: string;
  pos?: string;
  itemKind?: NotebookItemKind;
  groups?: GroupId[];
  isSpice?: boolean;
  cefr?: string;
  enrichStatus?: EnrichStatus;
  chunkPattern?: string;
  synonymTexts?: string[];
  pronunciation?: string;
  exampleEn?: string;
  derivatives?: string;
  similarWords?: string;
  synonymsText?: string;
  antonyms?: string;
  starred?: boolean;
  imageUrl?: string;
}

export interface GrammarExample {
  en: string;
  vi: string;
}

export interface GrammarLesson {
  id: string;
  level: LevelId;
  titleVi: string;
  subtitleEn: string;
  formula: string;
  summaryVi: string;
  keyPointsVi: string[];
  examples: GrammarExample[];
  commonMistakeVi: string;
}

export interface GrammarQuizQuestion {
  questionEn: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

export interface DialogueLine {
  speaker: string;
  textEn: string;
  textVi: string;
}

export interface GeneratedDialogue {
  titleVi: string;
  contextVi: string;
  usedWords: string[];
  lines: DialogueLine[];
}

export interface SessionRecapItem {
  phraseEn: string;
  meaningVi: string;
}

export interface SessionGrammarItem {
  original: string;
  correction: string;
  explanationVi: string;
}

export interface SessionRecap {
  summaryVi: string;
  totalUserTurns: number;
  keyVocabulary: SessionRecapItem[];
  grammarHighlights: SessionGrammarItem[];
  encouragementVi: string;
}

export interface TranslationPrompt {
  sentenceVi: string;
  topicVi: string;
  level: LevelId;
  referenceEn: string;
}

export interface TranslationMistake {
  original: string;
  fixed: string;
  reasonVi: string;
}

export interface TranslationAlternative {
  en: string;
  nuanceVi: string;
}

export interface GrammarNote {
  structure: string;
  explanationVi: string;
  exampleEn: string;
}

export interface VocabularyNote {
  wordEn: string;
  pos: string;
  meaningVi: string;
  noteVi: string;
}

export interface TranslationEvaluation {
  verdict: 'perfect' | 'accepted' | 'needs_fix';
  isAccepted: boolean;
  feedbackVi: string;
  correctedSentence: string;
  mistakes: TranslationMistake[];
  alternativeTranslations: TranslationAlternative[];
  grammarNotes: GrammarNote[];
  vocabularyNotes: VocabularyNote[];
}

export interface TranslationQaPhrase {
  phraseEn: string;
  meaningVi: string;
  noteVi: string;
  kind?: PhraseKind;
}

export interface TranslationQaMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  extractedPhrases?: TranslationQaPhrase[];
  timestamp: number;
}
