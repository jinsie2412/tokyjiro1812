/**
 * Định nghĩa cụ thể cho từng cấp độ A1 / A2 / B1 / B2.
 * Mọi chức năng gọi AI (chat, dịch, ngữ pháp, giải đáp) dùng chung các hồ sơ này,
 * để mỗi cấp độ khác nhau rõ rệt về độ dài câu, từ vựng, ngữ pháp, kiểu câu hỏi,
 * gợi ý trả lời và cách giải thích lỗi.
 */

export type LevelId = 'A1' | 'A2' | 'B1' | 'B2';

export function normalizeLevel(level: unknown): LevelId {
  return level === 'A1' || level === 'A2' || level === 'B1' || level === 'B2' ? level : 'B1';
}

interface LevelProfile {
  nameVi: string;
  /** Độ dài lời gia sư nói. */
  tutorReply: string;
  vocabulary: string;
  grammar: string;
  avoid: string;
  followUpQuestion: string;
  suggestedReplies: string;
  keyPhrase: string;
  naturalAlternative: string;
  /** Cách giải thích lỗi và ghi chú bằng tiếng Việt. */
  explanations: string;
  /** Mô tả câu tiếng Việt cần dịch ở chế độ luyện dịch. */
  translateSentence: string;
  /** Độ khó câu hỏi trắc nghiệm ngữ pháp. */
  quiz: string;
  /** Mức nghiêm khắc khi chấm bài dịch. */
  strictness: string;
  /** Mức độ của các bản dịch thay thế và ghi chú. */
  alternatives: string;
  limits: { maxSentences: number; maxWordsPerSentence: number; maxWordsTotal: number };
}

const PROFILES: Record<LevelId, LevelProfile> = {
  A1: {
    nameVi: 'Mới bắt đầu',
    tutorReply:
      'Exactly 1 short sentence (2 at most), about 5-10 words each. Speak slowly and clearly, as to a true beginner.',
    vocabulary:
      'ONLY the ~700 most common English words (family, food, time, numbers, colours, daily objects, basic verbs such as be, have, go, like, want, eat, work). If a harder word seems needed, choose a simpler one.',
    grammar:
      'Present simple and "to be" only, plus "can", "there is/are", "would you like" and simple imperatives. NO past, future or perfect tenses, conditionals, passive, or relative clauses.',
    avoid:
      'NO idioms, NO phrasal verbs, NO slang, NO figurative language, NO sentence with more than one clause.',
    followUpQuestion:
      'Ask ONE very easy question that can be answered with one or two words (yes/no, either-or, or a simple What/Where/Who), e.g. "Do you like coffee?".',
    suggestedReplies:
      'Each suggestion is ONE sentence of 3-7 words in present simple, using only A1 words.',
    keyPhrase:
      'A very basic everyday word or a 2-3 word chunk (e.g. "a cup of tea", "I like ..."). exampleEn: at most 7 words.',
    naturalAlternative:
      'Stay at A1-A2: simple words, simple grammar, no idioms, no phrasal verbs. If the learner\'s sentence is already fine, leave it empty.',
    explanations:
      'Explain each mistake in very simple Vietnamese: one short idea plus one tiny example. Avoid grammar jargon; say the rule plainly (e.g. "sau he/she thêm -s").',
    translateSentence:
      'A1 (Mới bắt đầu): a VERY short, basic sentence, 4-8 words in English. Only present simple, "to be", "can", "there is/are" or "would like"; only the ~700 most common words; one single idea; no idioms or phrasal verbs.',
    quiz:
      'A1: use only A1 words and present simple / "to be"; every sentence at most 8 words. The wrong options differ by ONE clear basic error (a/an, is/are, -s, word order). No tricky traps.',
    strictness:
      'Be lenient: only flag errors that block meaning or are basic grammar (word order, "to be", -s, a/an, plural). Do NOT penalise simple wording and do NOT demand idiomatic English.',
    alternatives:
      'Give alternatives at the SAME A1-A2 level: short, simple words, no idioms. 1 grammar note and 2-3 basic vocabulary notes, each in 1-2 short Vietnamese sentences.',
    limits: { maxSentences: 2, maxWordsPerSentence: 12, maxWordsTotal: 22 },
  },
  A2: {
    nameVi: 'Cơ bản',
    tutorReply: '1-2 short sentences (3 at most), about 8-12 words each.',
    vocabulary:
      'Common everyday words (~1,500 most frequent): shopping, travel, work, hobbies, plans, feelings.',
    grammar:
      'Present simple/continuous, past simple, "going to", can/could, "would like", comparatives, and simple linkers (and, but, so, because, when). Avoid present perfect, conditionals, passive and long relative clauses.',
    avoid:
      'NO idioms or slang. At most ONE very common phrasal verb (e.g. "pick up", "turn on") per reply.',
    followUpQuestion:
      'Ask ONE simple question; it may ask for a short reason or a plan (Why / What / When / Who with).',
    suggestedReplies:
      'Each suggestion is 5-10 words, simple sentences; "because" or "and" is fine.',
    keyPhrase:
      'A common everyday word or short collocation (e.g. "on my way", "a bit tired"). exampleEn: at most 10 words.',
    naturalAlternative:
      'Natural but simple; stay within A2 grammar and vocabulary; at most one very common phrasal verb.',
    explanations:
      'Explain in simple Vietnamese with minimal jargon and one short example per point.',
    translateSentence:
      'A2 (Cơ bản): a short, practical sentence, 7-12 words in English. Present/past simple, "going to", comparatives, can/could; common words; at most one simple connector (and/but/so/because).',
    quiz:
      'A2: use A2 vocabulary, sentences at most 12 words. Wrong options target common errors (past simple vs present, much/many, comparatives, prepositions of time).',
    strictness:
      'Be fairly lenient: flag clear grammar errors (tense, articles, prepositions, word order) but accept any simple, correct wording; do not demand idioms.',
    alternatives:
      'Give alternatives at A2 (at most one small step up). 1-2 grammar notes and 2-3 common vocabulary notes, explained in simple Vietnamese.',
    limits: { maxSentences: 3, maxWordsPerSentence: 16, maxWordsTotal: 36 },
  },
  B1: {
    nameVi: 'Trung cấp',
    tutorReply: '2-3 sentences, about 10-18 words each.',
    vocabulary:
      'General everyday and workplace vocabulary (~2,500-3,000 words); an occasional less common word is fine when the context makes it clear.',
    grammar:
      'Present perfect, past continuous, first conditional, modals (should, might, have to), comparatives/superlatives, relative clauses (who/which/that), simple passive, linkers (although, however, so that).',
    avoid: 'Rare idioms, advanced phrasal verbs, literary or technical vocabulary.',
    followUpQuestion:
      'Ask ONE natural follow-up that invites a 1-3 sentence answer with an opinion, a reason or a short story (e.g. "What made you decide to ...?").',
    suggestedReplies:
      'Each suggestion is 8-16 words, natural everyday sentences, ideally with a connector (because, but, so).',
    keyPhrase:
      'A useful collocation, phrasal verb or everyday expression. exampleEn: 8-14 words.',
    naturalAlternative:
      'How a friendly native speaker would say it casually, but still B1-friendly: no rare idioms.',
    explanations:
      'Clear Vietnamese; basic grammar terms are fine (thì hiện tại hoàn thành, mạo từ, giới từ).',
    translateSentence:
      'B1 (Trung cấp): a natural daily or work sentence, 10-16 words in English. Present perfect, modals (should, have to, might), first conditional or a relative clause; may include one common phrasal verb or collocation.',
    quiz:
      'B1: use B1 vocabulary, sentences of 8-16 words in realistic work/travel contexts. Wrong options are plausible near-misses (present perfect vs past simple, gerund vs infinitive, modals).',
    strictness:
      'Be balanced: flag clear grammar errors and unnatural literal translations; accept equivalent natural wording.',
    alternatives:
      'Give alternatives at B1 or at most one step up (B2). 1-3 grammar notes and 2-4 useful collocations or phrasal verbs.',
    limits: { maxSentences: 4, maxWordsPerSentence: 24, maxWordsTotal: 55 },
  },
  B2: {
    nameVi: 'Nâng cao',
    tutorReply:
      '2-4 sentences, about 15-25 words each; natural, expressive, fluent spoken English.',
    vocabulary:
      'Broad everyday, work and abstract vocabulary (~4,000+ words): natural collocations, idioms, phrasal verbs and discourse markers (actually, to be honest, as far as I\'m concerned).',
    grammar:
      'Full range: second/third conditionals, passive, reported speech, perfect continuous, "wish / if only", relative clauses with prepositions, participle clauses; natural contractions.',
    avoid: 'Textbook-stiff or academic phrasing; keep it natural spoken English.',
    followUpQuestion:
      'Ask ONE follow-up that invites reflection, comparison, a hypothetical or an opinion with reasons (e.g. "If you could change one thing, what would it be?"). Include at least one natural idiom, phrasal verb or collocation in the reply when it fits.',
    suggestedReplies:
      'Each suggestion is 12-25 words, richer sentences with collocations, idioms or hedging.',
    keyPhrase:
      'An idiom, collocation, phrasal verb or nuance expression a B2 learner wants (e.g. "it slipped my mind"). exampleEn: 10-20 words.',
    naturalAlternative:
      'Native-like and idiomatic, with natural phrasal verbs and collocations.',
    explanations:
      'Detailed Vietnamese: nuance, register, collocation, and why the alternative sounds more natural; grammar terms are fine.',
    translateSentence:
      'B2 (Nâng cao): an expressive conversational or workplace sentence, 15-24 words in English. Use second/third conditionals, passive, reported speech, wish-clauses or contrast linkers, with natural collocations or phrasal verbs and a nuanced meaning.',
    quiz:
      'B2: use B2 vocabulary, sentences of 12-22 words in nuanced contexts. Wrong options are subtle (tense/aspect, conditionals, passive, reported speech, prepositions after abstract nouns); several may sound acceptable in speech but exactly one is correct.',
    strictness:
      'Be demanding: flag collocation, register, article and preposition errors and stiff literal phrasing; praise natural idiomatic choices.',
    alternatives:
      'Give idiomatic native-like alternatives with nuance and register notes. 2-3 grammar notes and 3-4 collocations, phrasal verbs or idioms.',
    limits: { maxSentences: 5, maxWordsPerSentence: 36, maxWordsTotal: 100 },
  },
};

/** Khối quy định bắt buộc cho gia sư trò chuyện. */
export function tutorLevelBlock(level: unknown): string {
  const lv = normalizeLevel(level);
  const p = PROFILES[lv];
  return `LEVEL CONTRACT: the learner is CEFR ${lv} (${p.nameVi}). These limits are MANDATORY for replyEn, keyPhrase, naturalAlternative and suggestedReplies, and override your natural style:
- Reply length: ${p.tutorReply}
- Vocabulary: ${p.vocabulary}
- Grammar: ${p.grammar}
- Avoid: ${p.avoid}
- Follow-up question: ${p.followUpQuestion}
- suggestedReplies: ${p.suggestedReplies}
- keyPhrase: ${p.keyPhrase}
- naturalAlternative / correctedSentence: ${p.naturalAlternative}
- Vietnamese explanations (encouragementVi, mistakeBreakdown): ${p.explanations}`;
}

/** Nhắc ngắn đặt ở cuối yêu cầu mỗi lượt, vì mô hình chú ý phần cuối nhất. */
export function levelReminder(level: unknown): string {
  const lv = normalizeLevel(level);
  const p = PROFILES[lv];
  return `LEVEL ${lv} REMINDER (mandatory): reply length: ${p.tutorReply} Vocabulary: ${p.vocabulary} Avoid: ${p.avoid} suggestedReplies: ${p.suggestedReplies}`;
}

export function translateSentenceSpec(level: unknown): string {
  return PROFILES[normalizeLevel(level)].translateSentence;
}

export function quizLevelBlock(level: unknown): string {
  const lv = normalizeLevel(level);
  return `- Difficulty for ${lv}: ${PROFILES[lv].quiz}`;
}

/** Dùng khi chấm bài dịch. */
export function evaluationLevelBlock(level: unknown): string {
  const lv = normalizeLevel(level);
  const p = PROFILES[lv];
  return `- Level calibration (${lv}): ${p.strictness} ${p.alternatives} Explanations: ${p.explanations}`;
}

/** Dùng khi giải đáp câu hỏi bên dưới bài dịch. */
export function qaLevelBlock(level: unknown): string {
  const lv = normalizeLevel(level);
  const p = PROFILES[lv];
  return `Level calibration (${lv}): keep every English example sentence at this level. Vocabulary: ${p.vocabulary} Grammar: ${p.grammar} Explanation style: ${p.explanations}`;
}

/** Kiểm tra nhanh lời gia sư có nằm trong giới hạn độ dài của cấp độ không. */
export function replyFitsLevel(level: unknown, text: string): boolean {
  const { maxSentences, maxWordsPerSentence, maxWordsTotal } = PROFILES[normalizeLevel(level)].limits;
  const sentences = text
    .split(/[.!?…]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length === 0) return true;
  const counts = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    sentences.length <= maxSentences &&
    Math.max(...counts) <= maxWordsPerSentence &&
    total <= maxWordsTotal
  );
}

/** Chỉ dùng cho kiểm thử. */
export const __LEVEL_IDS: LevelId[] = ['A1', 'A2', 'B1', 'B2'];
export const __PROFILES = PROFILES;
