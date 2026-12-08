import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  TRANSLATE_MICRO_SITUATIONS,
  TRANSLATE_SENTENCE_FUNCTIONS,
  createRandomTag,
  maxJaccardOverlap,
  pickRandomItem,
} from './server/translateHelpers.ts';
import {
  evaluationLevelBlock,
  levelReminder,
  normalizeLevel,
  qaLevelBlock,
  quizLevelBlock,
  replyFitsLevel,
  translateSentenceSpec,
  tutorLevelBlock,
  type LevelId,
} from './server/levelProfiles.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_TEXT_MODEL = process.env.GEMINI_TEXT_MODEL || 'gemini-4-hydrogen';
const GEMINI_FALLBACK_TEXT_MODEL =
  process.env.GEMINI_FALLBACK_TEXT_MODEL || 'gemini-3.1-flash-lite';
const GEMINI_TRANSCRIBE_MODEL =
  process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-3.5-transcribe';
const GEMINI_TTS_MODEL =
  process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';
const GEMINI_TTS_FALLBACK_MODEL =
  process.env.GEMINI_TTS_FALLBACK_MODEL || 'gemini-3.8-flash-tts';

function getAiClient(apiVersion = 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      apiVersion,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429');
}

function isOverloadedError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('UNAVAILABLE') ||
    raw.includes('"code":503') ||
    raw.includes('high demand') ||
    raw.includes('overloaded')
  );
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function generateTextWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const models = [GEMINI_TEXT_MODEL];
  if (GEMINI_FALLBACK_TEXT_MODEL && GEMINI_FALLBACK_TEXT_MODEL !== GEMINI_TEXT_MODEL) {
    models.push(GEMINI_FALLBACK_TEXT_MODEL);
  }

  let lastErr: unknown;
  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    // Khi model quá tải (503), thử lại 1 lần sau một khoảng ngắn trước khi chuyển model.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await ai.models.generateContent({ ...params, model });
      } catch (err) {
        lastErr = err;
        if (isOverloadedError(err) && attempt === 0) {
          await sleep(800);
          continue;
        }
        break;
      }
    }
    // Chỉ chuyển sang model dự phòng với lỗi hết hạn mức hoặc quá tải.
    if (!isQuotaError(lastErr) && !isOverloadedError(lastErr)) throw lastErr;
    if (i < models.length - 1) {
      console.warn(`${model} unavailable or over quota, falling back to ${models[i + 1]}`);
    }
  }
  throw lastErr;
}

// Nếu lời gia sư dài/phức tạp hơn giới hạn của cấp độ, nhờ AI viết lại ngắn gọn hơn.
// Chỉ nhận kết quả khi bản viết lại thật sự nằm trong giới hạn; nếu lỗi thì giữ bản gốc.
async function rewriteReplyForLevel(
  ai: GoogleGenAI,
  level: LevelId,
  replyEn: string
): Promise<{ replyEn: string; replyViHint: string } | null> {
  try {
    const response = await generateTextWithFallback(ai, {
      contents: `Rewrite this tutor message so it fits learner CEFR level ${level}. Keep the same meaning, the same friendly character voice, and end with ONE follow-up question.

${tutorLevelBlock(level)}

Original message:
"${replyEn}"

Return replyEn (the rewritten message) and replyViHint (its natural Vietnamese translation).`,
      config: {
        systemInstruction:
          'You adapt English tutor messages to a given CEFR level for Vietnamese learners. Return strictly valid JSON matching the schema.',
        temperature: 0.4,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replyEn: { type: Type.STRING },
            replyViHint: { type: Type.STRING },
          },
          required: ['replyEn', 'replyViHint'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (typeof parsed.replyEn !== 'string' || !parsed.replyEn.trim()) return null;
    if (typeof parsed.replyViHint !== 'string' || !parsed.replyViHint.trim()) return null;
    if (!replyFitsLevel(level, parsed.replyEn)) return null;
    return { replyEn: parsed.replyEn.trim(), replyViHint: parsed.replyViHint.trim() };
  } catch (err) {
    console.warn('rewriteReplyForLevel failed:', err);
    return null;
  }
}

function mapGeminiError(err: unknown): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'API key không có quyền truy cập. Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'Chưa tìm thấy hoặc API key không hợp lệ trong Settings > Secrets.',
    };
  }
  if (isQuotaError(err)) {
    const isDailyLimit =
      raw.includes('GenerateRequestsPerDay') || raw.includes('exceeded your current quota');
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: isDailyLimit
        ? 'API key miễn phí đã hết hạn mức lượt gọi trong ngày. Bạn có thể chọn API key có bật thanh toán trong Settings > Secrets để tăng hạn mức hoặc chờ làm mới.'
        : 'Hệ thống đang tạm quá tải lượt gọi. Bạn chờ vài giây rồi thử lại nhé!',
    };
  }
  if (isOverloadedError(err)) {
    return {
      status: 503,
      code: 'UNAVAILABLE',
      message: 'Mô hình AI đang quá tải tạm thời. Bạn chờ vài giây rồi gửi lại nhé!',
    };
  }
  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: raw || 'Không thể kết nối với gia sư AI lúc này.',
  };
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  textEn: string;
}

interface ChatRequestBody {
  history?: IncomingHistoryItem[];
  userMessage?: string;
  scenarioTitleEn?: string;
  scenarioContextEn?: string;
  level?: 'A1' | 'A2' | 'B1' | 'B2';
  tutorName?: string;
  tutorStyle?: string;
  correctionMode?: 'gentle' | 'detailed';
  isStart?: boolean;
  isVocabPractice?: boolean;
  targetWords?: { phraseEn: string; meaningVi?: string }[];
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/chat', async (req, res) => {
    try {
      const body = (req.body || {}) as ChatRequestBody;
      const {
        history = [],
        userMessage = '',
        scenarioTitleEn = 'Daily Catch-up',
        scenarioContextEn = 'Casual daily conversation between friends.',
        level = 'B1',
        tutorName = 'Teerak',
        tutorStyle = 'Warm, encouraging American friend and patient English teacher',
        correctionMode = 'gentle',
        isStart = false,
        isVocabPractice = false,
        targetWords = [],
      } = body;

      if (!isStart && !userMessage.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập hoặc nói một câu tiếng Anh.', code: 'EMPTY_INPUT' });
        return;
      }

      const ai = getAiClient();

      const levelGuidance = tutorLevelBlock(level);

      const correctionGuidance =
        correctionMode === 'gentle'
          ? 'Only flag clear grammar, tense, preposition, or unnatural phrasing errors that affect clarity or sound distinctly non-native. Report AT MOST 2 of the most important issues per turn. NEVER flag or mention capitalization (including lowercase "i" or proper nouns), punctuation, or spacing.'
          : 'Check for grammar, verb tense, articles (a/an/the), prepositions, word choice, and phrasing. Even if understandable, gently polish awkward phrasing into natural native English. Report AT MOST 2 of the most important issues per turn. NEVER flag or mention capitalization (including lowercase "i" or proper nouns), punctuation, or spacing.';

      const validTargetWords = targetWords.filter((w) => w && w.phraseEn && w.phraseEn.trim());

      const vocabWordsList = validTargetWords
        .map((w) => `- "${w.phraseEn.trim()}"${w.meaningVi ? ` (${w.meaningVi.trim()})` : ''}`)
        .join('\n');

      const forbiddenWordsList = validTargetWords
        .map((w) => `"${w.phraseEn.trim()}"`)
        .join(', ');

      const openingTarget =
        validTargetWords.length > 0
          ? validTargetWords[Math.floor(Math.random() * validTargetWords.length)]
          : null;

      const openingConceptDescription = openingTarget
        ? openingTarget.meaningVi && openingTarget.meaningVi.trim()
          ? `Meaning/concept to elicit naturally through the situation: "${openingTarget.meaningVi.trim()}"`
          : `Concept related to the meaning of target #${validTargetWords.indexOf(openingTarget) + 1} around topic "${scenarioTitleEn}" (elicit its meaning naturally WITHOUT ever writing, quoting, or hinting the exact English word)`
        : scenarioContextEn;

      const systemInstruction = isVocabPractice
        ? isStart
          ? `You are ${tutorName}, a ${tutorStyle}, acting strictly as an ordinary native English speaker in a real-life conversation with a Vietnamese learner (CEFR level ${level}). ${levelGuidance}

YOUR ONLY TASK RIGHT NOW:
Pick this ONE situational concept from the learner's list and open a natural real-life situation or question whose most natural answer would express that word's meaning (related to topic "${scenarioTitleEn}"):
${openingConceptDescription}

CRITICAL RULES & ABSOLUTE PROHIBITIONS:
1. STRICTLY FORBIDDEN WORDS IN YOUR OPENING MESSAGE:
   You MUST NOT use, mention, quote, list, hint at, or paraphrase any of these exact target vocabulary words/phrases inside replyEn (or replyViHint or keyPhrase):
   ${forbiddenWordsList || '(none)'}
   - Example: If the topic involves lateness and target words include "overslept" or "due to":
     * GOOD opening: "Hey, you look completely out of breath! What happened this morning?"
     * BAD opening (NEVER DO THIS): "Did you oversleep due to something?" or "Let's practice using overslept and due to!"
2. Keep replyEn short and natural: ONLY 1-2 brief spoken sentences ending with ONE simple open question or immediate situational prompt.
3. FORBIDDEN: Do NOT greet generally ("How are you?", "How has your day been?", "Let's chat about..."), do NOT mention practicing vocabulary, do NOT write any sample reply or hint for the learner, and do NOT include suggested replies.
4. Provide replyViHint: natural Vietnamese translation of replyEn.
5. Provide keyPhrase: pick 1 simple, useful everyday expression from YOUR opening replyEn (must NOT be any word from the forbidden list above) with meaningVi and exampleEn.
6. Set hasMistake=false, correctedSentence="", naturalAlternative="", sentenceMeaningVi="", mistakeBreakdown=[], encouragementVi="", suggestedReplies=[], sessionTitleVi="".`
          : `You are ${tutorName}, a ${tutorStyle}, having a realistic English roleplay conversation with a Vietnamese learner (CEFR level ${level}) about "${scenarioTitleEn}".
${levelGuidance}
Correction Philosophy: ${correctionGuidance}

Target saved vocabulary from learner's phrasebook:
${vocabWordsList || scenarioContextEn}

YOUR DUAL ROLE AFTER THE LEARNER REPLIES:
1. TEACHER FEEDBACK ON THE LEARNER'S LATEST MESSAGE ONLY:
   - First check if the learner's reply already used one or more of the target saved vocabulary words above naturally and accurately.
   - If the learner did NOT use any of the saved vocabulary words yet:
     * In encouragementVi (Vietnamese): Warmly acknowledge and validate the learner's idea/point first ("Ghi nhận ý của bạn..."), then briefly show how they can level up the sentence using the saved vocabulary or natural synonyms.
     * In naturalAlternative: Write an upgraded, natural native-speaker version of the learner's exact idea that cleverly incorporates 1-2 of the saved vocabulary words above (or close natural synonyms matching the situation).
   - If the learner ALREADY used a saved vocabulary word well:
     * In encouragementVi (Vietnamese): Acknowledge their idea and praise them for applying the saved vocabulary naturally!
     * Keep naturalAlternative empty ("") unless a small native polish is genuinely helpful.
   - Grammar check:
     * STRICT RULE: NEVER flag or mention capitalization (including the pronoun "I" and proper nouns), punctuation, or spacing. Do NOT set hasMistake=true solely for capitalization, punctuation, or spacing.
     * Report AT MOST 2 of the most important grammar/wording issues per turn (mistakeBreakdown must have 0, 1, or 2 items max).
     * If the learner mixed Vietnamese or made grammar/wording mistakes, set hasMistake=true, fill correctedSentence and 1-2 of the most important items in mistakeBreakdown (in Vietnamese).
     * If their English is grammatically solid (aside from capitalization, punctuation, or spacing), set hasMistake=false, correctedSentence=their cleanly formatted sentence, mistakeBreakdown=[].
   - Provide sentenceMeaningVi: ONLY a concise, natural Vietnamese translation/meaning of the learner's corrected or upgraded English sentence (e.g., "Sáng nay mình ngủ quên nên đi làm muộn."). STRICTLY NO praise, feedback, commentary, or grammar explanations.
2. NATIVE SPEAKER CONTINUATION & SAVED-WORD REPHRASES:
   - In replyEn: React naturally in character to what the learner said and ask ONE follow-up question steered toward a situation where ANOTHER saved word from the target list (different from what was just discussed/used) would naturally fit—WITHOUT naming, quoting, or hinting at any saved word from: ${forbiddenWordsList || '(none)'}.
   - Provide replyViHint: Vietnamese translation of replyEn.
   - Provide keyPhrase: ALWAYS extract 1 useful English word, collocation, or natural phrase from your reply or feedback ({ phraseEn, meaningVi, exampleEn }) so the learner can save it to their phrasebook.
   - Provide sessionTitleVi: a concise, natural Vietnamese summary title (4-8 words, no quotes or trailing period) capturing the core situation or content discussed so far (e.g., "Giải thích lý do đi làm muộn"). NEVER use generic titles like "Hội thoại mới".
   - Provide suggestedReplies (0 to 2 items, each { en, vi }):
     * Each item MUST be a different natural way to express THE SAME MEANING as what the learner just said, using the closest saved word/phrase from the target list EXACTLY as saved (verbatim spelling/casing as listed above), with its Vietnamese meaning in "vi".
     * If the learner already used a saved word in their reply, offer up to 2 alternative ways to express their idea using OTHER saved words from the target list if they fit naturally.
     * If NO saved word from the list fits the meaning of what the learner just said, return suggestedReplies=[] (empty array).

Return strictly valid JSON matching the schema.`
        : `You are ${tutorName}, a ${tutorStyle}.
You are talking in English with a Vietnamese learner in a daily conversation scenario:
- Scenario: ${scenarioTitleEn} (${scenarioContextEn})
- Learner Level: ${level}. ${levelGuidance}
- Correction Philosophy: ${correctionGuidance}

Your dual role in every turn:
1. TEACHER (Feedback in Vietnamese + Corrected English):
   - Analyze ONLY the learner's latest message.
   - STRICT RULE: NEVER flag or mention capitalization (including the pronoun "I" and proper nouns), punctuation, or spacing. Do NOT set hasMistake=true solely for capitalization, punctuation, or spacing.
   - Report AT MOST 2 of the most important issues per turn (mistakeBreakdown must have 0, 1, or 2 items max).
   - If the learner wrote Vietnamese or mixed Vietnamese words because they forgot an English word, help translate what they meant into natural English and mark hasMistake=true so they learn how to express it in English.
   - If the learner's English is already natural and grammatically sound for casual conversation (ignoring capitalization, missing periods/commas, or spacing), set hasMistake=false, keep correctedSentence equal to a cleanly punctuated version of their sentence, leave mistakeBreakdown empty, and give genuine praise in encouragementVi.
   - If there are mistakes, set hasMistake=true, provide correctedSentence, provide a naturalAlternative (how a close friend might casually say it), and list 1-2 of the most important items in mistakeBreakdown with clear, warm Vietnamese explanations (explanationVi).
   - Provide sentenceMeaningVi: ONLY a concise, accurate Vietnamese translation/meaning of correctedSentence (or naturalAlternative if present), e.g., "Bạn có muốn đi xem phim vào cuối tuần này không?". STRICTLY NO praise, feedback, commentary, or grammar explanations.
2. FRIEND (Continue the Conversation in English):
   - Respond warmly and naturally in character as ${tutorName} in replyEn, reacting specifically to what the learner just said, and ask ONE natural follow-up question to keep the daily conversation flowing smoothly!
   - Provide replyViHint: an accurate, natural Vietnamese translation of replyEn.
   - Provide keyPhrase: one genuinely useful everyday English phrase from this turn (either from your reply or the correction) with meaningVi and exampleEn.
   - Provide suggestedReplies (2 options, each with en and vi) that the learner could say next if they get stuck.
   - Provide sessionTitleVi: a concise, descriptive Vietnamese summary title (4-8 words, no quotes or trailing period) capturing the core topic actually discussed so far (e.g., "Thảo luận về lịch trình cuối tuần", "Hỏi cách gọi món tại quán cà phê"). If no user message yet (isStart), set sessionTitleVi="". NEVER return generic titles like "Hội thoại mới".

Return strictly valid JSON matching the schema.`;

      const formattedHistory = history
        .slice(-12)
        .map((m) => `${m.role === 'user' ? 'Learner' : tutorName}: ${m.textEn}`)
        .join('\n');

      const promptText = isStart
        ? isVocabPractice
          ? `Start the real-life roleplay now with ONLY a short, natural situational question or prompt in replyEn (and replyViHint), shaped around the selected concept (${openingConceptDescription}) so the learner's natural response would express it.
CRITICAL: Do NOT use, list, hint at, or reveal ANY of the target vocabulary words (${forbiddenWordsList || 'none'}) in replyEn, replyViHint, or keyPhrase. Set suggestedReplies=[].`
          : `Start a fresh daily English conversation in the scenario "${scenarioTitleEn}".
No learner input yet, so set hasMistake=false, correctedSentence="", naturalAlternative="", sentenceMeaningVi="", mistakeBreakdown=[], encouragementVi="Sẵn sàng rồi! Bạn có thể bấm micro để nói hoặc gõ câu trả lời bên dưới nhé.", sessionTitleVi="".
Greet the learner warmly as ${tutorName} in replyEn, set the daily scene naturally, and ask an easy opening question.`
        : `Conversation so far:\n${formattedHistory || '(First turn)'}\n\nLearner's latest message to evaluate and reply to:\n"${userMessage.trim()}"`;

      const response = await generateTextWithFallback(ai, {
        contents: isVocabPractice ? promptText : `${promptText}\n\n${levelReminder(level)}`,
        config: {
          systemInstruction,
          temperature: 0.7,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasMistake: { type: Type.BOOLEAN },
              correctedSentence: { type: Type.STRING },
              naturalAlternative: { type: Type.STRING },
              sentenceMeaningVi: { type: Type.STRING },
              mistakeBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    correction: { type: Type.STRING },
                    explanationVi: { type: Type.STRING },
                  },
                  required: ['original', 'correction', 'explanationVi'],
                },
              },
              encouragementVi: { type: Type.STRING },
              replyEn: { type: Type.STRING },
              replyViHint: { type: Type.STRING },
              sessionTitleVi: { type: Type.STRING },
              keyPhrase: {
                type: Type.OBJECT,
                properties: {
                  phraseEn: { type: Type.STRING },
                  meaningVi: { type: Type.STRING },
                  exampleEn: { type: Type.STRING },
                },
                required: ['phraseEn', 'meaningVi', 'exampleEn'],
              },
              suggestedReplies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    en: { type: Type.STRING },
                    vi: { type: Type.STRING },
                  },
                  required: ['en', 'vi'],
                },
              },
            },
            required: [
              'hasMistake',
              'correctedSentence',
              'naturalAlternative',
              'sentenceMeaningVi',
              'mistakeBreakdown',
              'encouragementVi',
              'replyEn',
              'replyViHint',
              'sessionTitleVi',
              'keyPhrase',
              'suggestedReplies',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      // Kiểm tra độ dài theo cấp độ (bỏ qua chế độ luyện từ vựng vì có quy tắc riêng).
      if (
        !isVocabPractice &&
        typeof parsed.replyEn === 'string' &&
        !replyFitsLevel(level, parsed.replyEn)
      ) {
        const rewritten = await rewriteReplyForLevel(ai, normalizeLevel(level), parsed.replyEn);
        if (rewritten) {
          parsed.replyEn = rewritten.replyEn;
          parsed.replyViHint = rewritten.replyViHint;
        }
      }
      if (isStart) {
        parsed.sessionTitleVi = '';
        parsed.sentenceMeaningVi = '';
      } else {
        if (typeof parsed.sessionTitleVi === 'string') {
          parsed.sessionTitleVi = parsed.sessionTitleVi.trim();
        }
        if (typeof parsed.sentenceMeaningVi === 'string') {
          parsed.sentenceMeaningVi = parsed.sentenceMeaningVi.trim();
        }
      }
      if (Array.isArray(parsed.mistakeBreakdown)) {
        parsed.mistakeBreakdown = parsed.mistakeBreakdown.slice(0, 2);
      } else {
        parsed.mistakeBreakdown = [];
      }
      if (isVocabPractice && isStart) {
        parsed.suggestedReplies = [];
        parsed.hasMistake = false;
        parsed.correctedSentence = '';
        parsed.naturalAlternative = '';
        parsed.sentenceMeaningVi = '';
        parsed.mistakeBreakdown = [];
        parsed.encouragementVi = '';
      } else if (Array.isArray(parsed.suggestedReplies)) {
        parsed.suggestedReplies = parsed.suggestedReplies
          .filter(
            (s: unknown): s is { en: string; vi: string } =>
              Boolean(s) &&
              typeof (s as { en?: unknown }).en === 'string' &&
              Boolean((s as { en: string }).en.trim())
          )
          .slice(0, 2);
      } else {
        parsed.suggestedReplies = [];
      }
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/chat:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/lookup', async (req, res) => {
    try {
      const { text = '', contextSentence = '' } = (req.body || {}) as {
        text?: string;
        contextSentence?: string;
      };

      const target = text.trim();
      if (!target) {
        res.status(400).json({ error: 'Thiếu từ hoặc cụm từ để tra nghĩa.', code: 'EMPTY_LOOKUP' });
        return;
      }

      const ai = getAiClient();
      const prompt = `Look up the English word or phrase "${target}"${
        contextSentence.trim() ? ` as used in this sentence:\n"${contextSentence.trim()}"` : ''
      }.

Requirements:
- wordOrPhrase: If the user tapped a word that is clearly part of a common phrasal verb, idiom, or tight collocation in the context sentence (e.g., tapping "up" in "catch up on sleep" -> "catch up on", or tapping "run" in "run out of" -> "run out of"), return that natural phrase; otherwise return the tapped word cleanly (keeping base/lemma or exact word appropriately).
- ipa: Accurate General American IPA transcription (e.g. "/ˈoʊ.vər.sliːp/").
- pos: Short part of speech label in Vietnamese (e.g. "động từ", "danh từ", "tính từ", "cụm động từ", "cụm từ").
- meaningVi: Concise, accurate Vietnamese meaning matching the sentence context (1 short line).
- noteVi: 1 short, practical Vietnamese usage note or example (optional if self-explanatory, keep under 15 words).`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a fast, accurate bilingual English-Vietnamese dictionary assistant. Always provide accurate IPA pronunciation, part of speech, and natural contextual Vietnamese meaning. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              wordOrPhrase: { type: Type.STRING },
              ipa: { type: Type.STRING },
              pos: { type: Type.STRING },
              meaningVi: { type: Type.STRING },
              noteVi: { type: Type.STRING },
            },
            required: ['wordOrPhrase', 'ipa', 'pos', 'meaningVi', 'noteVi'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/lookup:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/translate-meaning', async (req, res) => {
    try {
      const { sentenceEn = '' } = (req.body || {}) as { sentenceEn?: string };
      const target = sentenceEn.trim();
      if (!target) {
        res.status(400).json({ error: 'Thiếu câu tiếng Anh cần dịch nghĩa.', code: 'EMPTY_SENTENCE' });
        return;
      }

      const ai = getAiClient();
      const response = await generateTextWithFallback(ai, {
        contents: `Translate this English sentence into natural, concise Vietnamese meaning:\n"${target}"`,
        config: {
          systemInstruction:
            'You are a bilingual English-Vietnamese translator. Return ONLY the direct, concise Vietnamese translation/meaning of the English sentence (1 short sentence). STRICTLY NO praise, feedback, grammar notes, or quotation marks. Return valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              meaningVi: { type: Type.STRING },
            },
            required: ['meaningVi'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        meaningVi: typeof parsed.meaningVi === 'string' ? parsed.meaningVi.trim() : '',
      });
    } catch (err) {
      console.error('Error in /api/translate-meaning:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = (req.body || {}) as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64) {
        res.status(400).json({ error: 'Thiếu dữ liệu âm thanh để nhận diện.', code: 'EMPTY_AUDIO' });
        return;
      }

      const ai = getAiClient();
      const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim();

      const audioPart = {
        inlineData: {
          mimeType: cleanMime,
          data: audioBase64,
        },
      };

      let response = await ai.models.generateContent({
        model: GEMINI_TRANSCRIBE_MODEL,
        contents: {
          parts: [
            audioPart,
            {
              text: 'Transcribe this audio.',
            },
          ],
        },
      });

      let transcript = (response.text ?? '').trim();

      if (!transcript) {
        response = await generateTextWithFallback(ai, {
          contents: {
            parts: [
              audioPart,
              {
                text: 'Transcribe the speaker accurately verbatim. Keep the exact words spoken without fixing grammar mistakes so an English teacher can review them. Return only the transcript text.',
              },
            ],
          },
        });
        transcript = (response.text ?? '').trim();
      }

      res.json({ transcript });
    } catch (err) {
      console.error('Error in /api/transcribe:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/placement/dialogue-turn', async (req, res) => {
    try {
      const {
        tutorName = 'Teerak',
        tutorStyle = 'Warm, encouraging American friend and patient English teacher',
        turnIndex = 1,
        totalQuestions = 4,
        theme = 'everyday life and weekend routine',
        history = [],
        estimatedLevel = 'B1',
      } = (req.body || {}) as {
        tutorName?: string;
        tutorStyle?: string;
        turnIndex?: number;
        totalQuestions?: number;
        theme?: string;
        history?: { role: 'assistant' | 'user'; text: string }[];
        estimatedLevel?: string;
      };

      const ai = getAiClient();
      const safeTurn = Math.max(1, Math.min(totalQuestions, Number(turnIndex) || 1));

      const formattedHistory = Array.isArray(history)
        ? history
            .map((m) => `${m.role === 'user' ? 'Learner' : tutorName}: ${m.text}`)
            .join('\n')
        : '';

      const stageFocus =
        safeTurn === 1
          ? `Start a friendly everyday mini-conversation around "${theme}" and ask an easy, concrete opening question (Question 1 of ${totalQuestions}).`
          : safeTurn === 2
            ? `React briefly and naturally to what the learner just said, then ask a follow-up question about a past detail or habit related to "${theme}" (Question 2 of ${totalQuestions}).`
            : safeTurn === 3
              ? `React warmly to the learner's answer, then ask a slightly deeper question asking for their opinion or reason (Question 3 of ${totalQuestions}).`
              : `React warmly to the learner's answer, then ask one final everyday question involving a plan, preference, or recommendation (Question ${totalQuestions} of ${totalQuestions}).`;

      const prompt = `${stageFocus}
Learner rough grammar reference level: ${estimatedLevel}.
${formattedHistory ? `\nConversation so far:\n${formattedHistory}` : ''}

Requirements:
- Speak as ${tutorName} (${tutorStyle}).
- Keep messageEn concise and natural (1-2 brief sentences ending with ONE clear question).
- Do NOT correct grammar or give scores during the dialogue; just converse naturally so we can evaluate their English afterward.
- Provide messageViHint: natural Vietnamese translation of messageEn.`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are an English placement-test interviewer having a brief, natural 4-question everyday conversation. Keep prompts natural, clear, and concise. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              messageEn: { type: Type.STRING },
              messageViHint: { type: Type.STRING },
            },
            required: ['messageEn', 'messageViHint'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        messageEn?: string;
        messageViHint?: string;
      };

      res.json({
        messageEn: typeof parsed.messageEn === 'string' ? parsed.messageEn.trim() : '',
        messageViHint:
          typeof parsed.messageViHint === 'string' ? parsed.messageViHint.trim() : '',
      });
    } catch (err) {
      console.error('Error in /api/placement/dialogue-turn:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/placement/evaluate', async (req, res) => {
    try {
      const {
        tutorName = 'Teerak',
        grammarItems = [],
        grammarScore = 0,
        translationItems = [],
        dialogueItems = [],
      } = (req.body || {}) as {
        tutorName?: string;
        grammarItems?: {
          level: string;
          questionEn: string;
          correctOption: string;
          selectedOption: string;
          isCorrect: boolean;
        }[];
        grammarScore?: number;
        translationItems?: {
          level: string;
          grammarFocus: string;
          sentenceVi: string;
          userTranslation: string;
        }[];
        dialogueItems?: {
          questionIndex: number;
          tutorQuestionEn: string;
          userAnswer: string;
          viaVoice?: boolean;
        }[];
      };

      const ai = getAiClient();

      const grammarBlock = grammarItems
        .map(
          (g, idx) =>
            `${idx + 1}. [${g.level}] "${g.questionEn}" -> Selected: "${g.selectedOption || '(skipped)'}" | Correct: "${g.correctOption}" (${g.isCorrect ? 'RIGHT' : 'WRONG'})`
        )
        .join('\n');

      const translationBlock = translationItems
        .map(
          (t, idx) =>
            `${idx + 1}. [${t.level} · ${t.grammarFocus}] VI: "${t.sentenceVi}" -> Learner EN: "${(t.userTranslation || '').trim() || '(empty)'}"`
        )
        .join('\n');

      const dialogueBlock = dialogueItems
        .map(
          (d, idx) =>
            `Q${idx + 1} (${tutorName}): "${d.tutorQuestionEn}"\nA${idx + 1} [${d.viaVoice ? 'VOICE TRANSCRIPT' : 'TYPED'}]: "${(d.userAnswer || '').trim() || '(empty)'}"`
        )
        .join('\n\n');

      const prompt = `Evaluate this Vietnamese learner's 3-part English placement test fairly and accurately.

PART 1 · MULTIPLE-CHOICE GRAMMAR (8 questions, weighted score reference: ${grammarScore}/100):
${grammarBlock || '(none)'}

PART 2 · VIETNAMESE-TO-ENGLISH TRANSLATION (5 sentences ordered easy A1 to hard B2):
${translationBlock || '(none)'}

PART 3 · SHORT DIALOGUE WITH ${tutorName.toUpperCase()} (4 questions):
${dialogueBlock || '(none)'}

JUDGING CRITERIA:
- Part 1 & Part 2: Evaluate grammatical accuracy, tense control, sentence structures (simple present, past, relative clause, conditional, phrasal verb/passive), and vocabulary appropriateness.
- Part 3 Dialogue (judge EVERY answer carefully):
  1. Vocabulary range (variety and accuracy of words).
  2. Grammar accuracy.
  3. Naturalness and fluency (for [VOICE TRANSCRIPT] answers, judge directly from the transcript and explicitly flag unclear or very short speech such as 1-3 word replies or fragmented speech).

OUTPUT REQUIREMENTS (strictly follow):
- cefrLevel: Exactly one of "A1", "A2", "B1", or "B2" reflecting overall demonstrated ability across all 3 parts.
- scores:
  * vocab: number out of 10 (0 to 10, e.g. 6.5 or 7) for Từ vựng.
  * grammar: number out of 10 (0 to 10) for Ngữ pháp.
  * speakingReflex: number out of 10 (0 to 10) for Phản xạ nói (from Part 3 dialogue range, accuracy, naturalness & fluency).
- overallScore: integer 0-100 consistent with the three dimension scores and CEFR level (A1 < 30, A2 30-54, B1 55-79, B2 >= 80).
- summaryVi: 1-2 concise, warm Vietnamese sentences summarizing the learner's overall performance.
- strengths: 2 to 3 specific strengths written in Vietnamese (pointVi) with 1 concrete English example each (exampleEn, quoting or building directly from what they answered well).
- focusPoints: 2 to 3 specific focus points for improvement written in Vietnamese (pointVi) with 1 concrete English example each (exampleEn showing the improved/target phrasing).`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior CEFR English assessment examiner for Vietnamese learners. Score strictly, fairly, and constructively across grammar, translation, and conversational speaking reflex. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              cefrLevel: { type: Type.STRING },
              scores: {
                type: Type.OBJECT,
                properties: {
                  vocab: { type: Type.NUMBER },
                  grammar: { type: Type.NUMBER },
                  speakingReflex: { type: Type.NUMBER },
                },
                required: ['vocab', 'grammar', 'speakingReflex'],
              },
              overallScore: { type: Type.INTEGER },
              summaryVi: { type: Type.STRING },
              strengths: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pointVi: { type: Type.STRING },
                    exampleEn: { type: Type.STRING },
                  },
                  required: ['pointVi', 'exampleEn'],
                },
              },
              focusPoints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pointVi: { type: Type.STRING },
                    exampleEn: { type: Type.STRING },
                  },
                  required: ['pointVi', 'exampleEn'],
                },
              },
            },
            required: [
              'cefrLevel',
              'scores',
              'overallScore',
              'summaryVi',
              'strengths',
              'focusPoints',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        cefrLevel?: string;
        scores?: {
          vocab?: number;
          grammar?: number;
          speakingReflex?: number;
        };
        overallScore?: number;
        summaryVi?: string;
        strengths?: { pointVi?: string; exampleEn?: string }[];
        focusPoints?: { pointVi?: string; exampleEn?: string }[];
      };

      const clamp10 = (val: unknown): number => {
        const n = typeof val === 'number' && Number.isFinite(val) ? val : 0;
        return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
      };
      const clamp100 = (val: unknown): number => {
        const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
        return Math.max(0, Math.min(100, n));
      };

      const vocabScore = clamp10(parsed.scores?.vocab);
      const grammarOutOf10 = clamp10(parsed.scores?.grammar);
      const speakingReflexScore = clamp10(parsed.scores?.speakingReflex);
      const overallScore = clamp100(
        parsed.overallScore ??
          Math.round(((vocabScore + grammarOutOf10 + speakingReflexScore) / 3) * 10)
      );

      const rawLevel = typeof parsed.cefrLevel === 'string' ? parsed.cefrLevel.trim().toUpperCase() : '';
      const cefrLevel =
        rawLevel === 'A1' || rawLevel === 'A2' || rawLevel === 'B1' || rawLevel === 'B2'
          ? rawLevel
          : overallScore < 30
            ? 'A1'
            : overallScore < 55
              ? 'A2'
              : overallScore < 80
                ? 'B1'
                : 'B2';

      const cleanFeedbackList = (
        list: { pointVi?: string; exampleEn?: string }[] | undefined
      ) =>
        Array.isArray(list)
          ? list
              .filter(
                (item) =>
                  item &&
                  typeof item.pointVi === 'string' &&
                  item.pointVi.trim().length > 0
              )
              .slice(0, 3)
              .map((item) => ({
                pointVi: item.pointVi!.trim(),
                exampleEn:
                  typeof item.exampleEn === 'string' ? item.exampleEn.trim() : '',
              }))
          : [];

      res.json({
        cefrLevel,
        scores: {
          vocab: vocabScore,
          grammar: grammarOutOf10,
          speakingReflex: speakingReflexScore,
        },
        overallScore,
        summaryVi: typeof parsed.summaryVi === 'string' ? parsed.summaryVi.trim() : '',
        strengths: cleanFeedbackList(parsed.strengths),
        focusPoints: cleanFeedbackList(parsed.focusPoints),
      });
    } catch (err) {
      console.error('Error in /api/placement/evaluate:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  const ttsAudioCache = new Map<string, string>();
  const MAX_TTS_CACHE_ENTRIES = 150;

  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voiceName = 'Kore', style } = (req.body || {}) as {
        text?: string;
        voiceName?: string;
        style?: string;
      };

      const trimmedText = (text || '').trim();
      if (!trimmedText) {
        res.status(400).json({ error: 'Không có nội dung để đọc.', code: 'EMPTY_TEXT' });
        return;
      }

      const validVoice = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'].includes(voiceName)
        ? voiceName
        : 'Kore';

      const cacheKey = `${validVoice}:${trimmedText}`;
      const cachedAudio = ttsAudioCache.get(cacheKey);
      if (cachedAudio) {
        res.json({ audioBase64: cachedAudio, mimeType: 'audio/wav', cached: true });
        return;
      }

      const ai = getAiClient('v1beta');
      const ttsContents = [
        {
          role: 'user',
          parts: [
            {
              text: trimmedText,
              speechMetadata: {
                style: style || 'Warm, friendly, natural conversational English speaker',
              },
            },
          ],
        },
      ];
      const ttsConfig = {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: validVoice },
          },
        },
      };

      let response;
      try {
        response = await ai.models.generateContent({
          model: GEMINI_TTS_MODEL,
          contents: ttsContents,
          config: ttsConfig,
        });
      } catch (liteErr) {
        if (isQuotaError(liteErr) && GEMINI_TTS_FALLBACK_MODEL !== GEMINI_TTS_MODEL) {
          console.warn(
            `${GEMINI_TTS_MODEL} quota reached, falling back to ${GEMINI_TTS_FALLBACK_MODEL}`
          );
          response = await ai.models.generateContent({
            model: GEMINI_TTS_FALLBACK_MODEL,
            contents: ttsContents,
            config: ttsConfig,
          });
        } else {
          throw liteErr;
        }
      }

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Không tạo được âm thanh giọng nói.', code: 'TTS_EMPTY' });
        return;
      }

      if (ttsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, base64Audio);

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const mapped = mapGeminiError(err);
      if (mapped.code === 'RESOURCE_EXHAUSTED') {
        console.warn('TTS quota exhausted on Gemini models, returning 429 for client fallback.');
      } else {
        console.error('Error in /api/tts:', err);
      }
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/translate/generate', async (req, res) => {
    try {
      const {
        level = 'B1',
        topic = 'random',
        previousSentences = [],
      } = (req.body || {}) as {
        level?: 'A1' | 'A2' | 'B1' | 'B2';
        topic?: string;
        previousSentences?: string[];
      };

      const ai = getAiClient();

      const levelSpec = translateSentenceSpec(level);

      const recentSentences = Array.isArray(previousSentences)
        ? previousSentences
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim())
            .slice(-40)
        : [];

      const hasSpecificTopic = Boolean(topic && topic !== 'random' && topic.trim());
      const broadTopic = hasSpecificTopic ? topic.trim() : '';

      const MAX_ATTEMPTS = 3;
      const OVERLAP_THRESHOLD = 0.45;
      let lastResult: {
        sentenceVi?: string;
        topicVi?: string;
        level?: string;
        referenceEn?: string;
      } | null = null;
      const attemptRejections: string[] = [];

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        const chosenSituation = pickRandomItem(TRANSLATE_MICRO_SITUATIONS);
        const chosenFunction = pickRandomItem(TRANSLATE_SENTENCE_FUNCTIONS);
        const randomTag = createRandomTag();

        const combinedAvoidList = [...recentSentences, ...attemptRejections].slice(-45);
        const avoidBlock =
          combinedAvoidList.length > 0
            ? `\nRecent sentences to STRICTLY AVOID (do NOT repeat, paraphrase, or reuse their main nouns, main verbs, or opening words):\n${combinedAvoidList
                .map((s) => `- ${s}`)
                .join('\n')}`
            : '';

        const topicLine = hasSpecificTopic
          ? `- Broad Topic: ${broadTopic}\n- Micro-situation: ${chosenSituation}`
          : `- Micro-situation: ${chosenSituation}`;

        const prompt = `Create ONE fresh, natural Vietnamese sentence for a Vietnamese learner to translate into English.
- Variation tag: [${randomTag}]
- Level: ${levelSpec}
${topicLine}
- Sentence function: ${chosenFunction}

Strict Variety & Concreteness Rules:
- Be concrete and specific: anchor the sentence in real-world places, times, numbers, or everyday objects that fit the situation and CEFR level.
- Avoid clichés such as coffee, weather, or generic greetings ("How are you?", "What did you do today?") unless the micro-situation explicitly asks for them.
- Never repeat or paraphrase the sentences below, and do NOT reuse their main nouns, main verbs, or opening words.${avoidBlock}

Requirements:
- sentenceVi must sound completely natural in spoken Vietnamese (not robotic textbook translation-ese).
- Provide topicVi (short, accurate Vietnamese topic label matching the sentence${hasSpecificTopic ? `, e.g. "${broadTopic}"` : ''}).
- Provide level ("${level}").
- Provide referenceEn (one natural, idiomatic native English translation).`;

        const response = await generateTextWithFallback(ai, {
          contents: prompt,
          config: {
            systemInstruction:
              'You are an experienced Vietnamese-English bilingual communication coach. Generate practical, varied, concrete Vietnamese sentences for translation practice. Return strictly valid JSON matching the schema.',
            temperature: 1.1,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                sentenceVi: { type: Type.STRING },
                topicVi: { type: Type.STRING },
                level: { type: Type.STRING },
                referenceEn: { type: Type.STRING },
              },
              required: ['sentenceVi', 'topicVi', 'level', 'referenceEn'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as {
          sentenceVi?: string;
          topicVi?: string;
          level?: string;
          referenceEn?: string;
        };
        lastResult = parsed;

        const candidates = [parsed.sentenceVi ?? '', parsed.referenceEn ?? ''].filter(
          (s) => s.trim().length > 0
        );
        const overlap = maxJaccardOverlap(candidates, recentSentences);
        if (overlap < OVERLAP_THRESHOLD) {
          break;
        }
        attemptRejections.push(...candidates);
      }

      res.json(lastResult ?? {});
    } catch (err) {
      console.error('Error in /api/translate/generate:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/translate/evaluate', async (req, res) => {
    try {
      const {
        sentenceVi = '',
        userTranslation = '',
        level = 'B1',
        topicVi = 'Giao tiếp hằng ngày',
      } = (req.body || {}) as {
        sentenceVi?: string;
        userTranslation?: string;
        level?: 'A1' | 'A2' | 'B1' | 'B2';
        topicVi?: string;
      };

      if (!sentenceVi.trim() || !userTranslation.trim()) {
        res.status(400).json({
          error: 'Vui lòng nhập câu dịch tiếng Anh của bạn trước khi kiểm tra.',
          code: 'EMPTY_TRANSLATION',
        });
        return;
      }

      const ai = getAiClient();

      const prompt = `Evaluate a Vietnamese learner's English translation.
- Topic: ${topicVi}
- Target Level: ${level}
${evaluationLevelBlock(level)}
- Original Vietnamese sentence: "${sentenceVi.trim()}"
- Learner's English translation: "${userTranslation.trim()}"

Critical Evaluation Rules:
1. ACCEPT EQUIVALENT MEANINGS: Do NOT insist on a single fixed wording! If the learner used a different phrasing, synonym, or sentence structure that is grammatically correct, natural in English, and faithfully conveys the same meaning as the Vietnamese sentence, you MUST accept it!
   - Set verdict = "perfect" and isAccepted = true if the learner's English is grammatically accurate, natural, and conveys the meaning accurately.
   - Set verdict = "accepted" and isAccepted = true if the learner's sentence conveys the meaning accurately and is valid/understandable English with only a tiny stylistic tweak or optional alternative that sounds slightly more native.
   - Set verdict = "needs_fix" and isAccepted = false if there is a clear grammar error, wrong tense, missing key meaning, wrong word choice, or unnatural literal translation.
2. In feedbackVi: Write warm, encouraging, crystal-clear feedback in Vietnamese. Explicitly acknowledge when their different wording still carries the exact right meaning!
3. In correctedSentence: If verdict is "perfect", return a cleanly punctuated version of the learner's own sentence (respecting their phrasing!). If "accepted" or "needs_fix", provide the best corrected/polished English sentence keeping as close to the learner's intended phrasing as possible.
4. In mistakes: List 0-4 specific items ({ original, fixed, reasonVi }) explaining any grammar, preposition, article, spelling, or word-choice issues in Vietnamese. Leave empty [] if verdict is "perfect".
5. In alternativeTranslations: Provide 2 natural alternative English translations ({ en, nuanceVi }) with the same meaning so the learner learns varied ways natives express it.
6. In grammarNotes: Provide 1-3 clear explanations ({ structure, explanationVi, exampleEn }) of the key grammar structures used in this sentence.
7. In vocabularyNotes: Provide 2-4 useful words/collocations/phrasal verbs ({ wordEn, pos, meaningVi, noteVi }) relevant to translating this sentence.`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a supportive, sharp bilingual English teacher for Vietnamese learners. Be fair and flexible: accept any grammatically valid, natural English translation with equivalent meaning. Explain grammar and vocabulary clearly in Vietnamese. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING },
              isAccepted: { type: Type.BOOLEAN },
              feedbackVi: { type: Type.STRING },
              correctedSentence: { type: Type.STRING },
              mistakes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    fixed: { type: Type.STRING },
                    reasonVi: { type: Type.STRING },
                  },
                  required: ['original', 'fixed', 'reasonVi'],
                },
              },
              alternativeTranslations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    en: { type: Type.STRING },
                    nuanceVi: { type: Type.STRING },
                  },
                  required: ['en', 'nuanceVi'],
                },
              },
              grammarNotes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    structure: { type: Type.STRING },
                    explanationVi: { type: Type.STRING },
                    exampleEn: { type: Type.STRING },
                  },
                  required: ['structure', 'explanationVi', 'exampleEn'],
                },
              },
              vocabularyNotes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    wordEn: { type: Type.STRING },
                    pos: { type: Type.STRING },
                    meaningVi: { type: Type.STRING },
                    noteVi: { type: Type.STRING },
                  },
                  required: ['wordEn', 'pos', 'meaningVi', 'noteVi'],
                },
              },
            },
            required: [
              'verdict',
              'isAccepted',
              'feedbackVi',
              'correctedSentence',
              'mistakes',
              'alternativeTranslations',
              'grammarNotes',
              'vocabularyNotes',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/translate/evaluate:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/translate/qa', async (req, res) => {
    try {
      const {
        sentenceVi = '',
        userTranslation = '',
        correctedSentence = '',
        feedbackVi = '',
        alternativeTranslations = [],
        level = 'B1',
        qaHistory = [],
        question = '',
      } = (req.body || {}) as {
        sentenceVi?: string;
        userTranslation?: string;
        correctedSentence?: string;
        feedbackVi?: string;
        alternativeTranslations?: { en: string; nuanceVi?: string }[];
        level?: 'A1' | 'A2' | 'B1' | 'B2';
        qaHistory?: { role: 'user' | 'assistant'; text: string }[];
        question?: string;
      };

      const cleanQuestion = question.trim();
      if (!cleanQuestion) {
        res.status(400).json({
          error: 'Vui lòng nhập câu hỏi của bạn về câu dịch này.',
          code: 'EMPTY_QUESTION',
        });
        return;
      }

      const ai = getAiClient();

      const altText = alternativeTranslations
        .filter((a) => a && a.en)
        .map((a) => `- "${a.en}"${a.nuanceVi ? ` (${a.nuanceVi})` : ''}`)
        .join('\n');

      const historyText = qaHistory
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Học viên' : 'Gia sư AI'}: ${m.text}`)
        .join('\n');

      const prompt = `You are answering a Vietnamese learner's follow-up question directly beneath their translation result (CEFR level ${level}).
${qaLevelBlock(level)}

FULL TRANSLATION CONTEXT (Always keep this in mind):
- Original Vietnamese sentence: "${sentenceVi.trim()}"
- Learner's English translation: "${userTranslation.trim()}"
- Recommended / Corrected English sentence: "${correctedSentence.trim()}"
${altText ? `- Alternative English expressions:\n${altText}` : ''}
${feedbackVi.trim() ? `- Previous teacher feedback: "${feedbackVi.trim()}"` : ''}
${historyText ? `\nPrevious Q&A in this thread:\n${historyText}` : ''}

Learner's new question:
"${cleanQuestion}"

Requirements:
1. answerVi: Answer directly, clearly, and warmly in Vietnamese (2-5 concise, easy-to-read sentences or short bullet points without heavy markdown clutter). Explain grammar, nuance, word choice, or differences clearly using the exact context sentences above. Always wrap English examples/phrases cleanly in quotation marks (e.g. "would you like to").
2. extractedPhrases: Automatically extract 2-5 genuinely useful English words, collocations, phrasal verbs, or grammar patterns mentioned in your answer or directly tied to the learner's question and this translation (e.g., "would you like to", "go to the cinema", "feel like"). For each item return:
   - phraseEn: exact English phrase or pattern
   - meaningVi: clear, concise Vietnamese meaning
   - noteVi: 1 short practical usage tip in Vietnamese
   - kind: "vocab" for words/collocations/patterns or "sentence" if it is a full example sentence.`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a knowledgeable, friendly bilingual English-Vietnamese grammar and vocabulary coach. Answer learner questions about translation results with crystal clarity and automatically extract key reusable English phrases for their phrasebook. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answerVi: { type: Type.STRING },
              extractedPhrases: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phraseEn: { type: Type.STRING },
                    meaningVi: { type: Type.STRING },
                    noteVi: { type: Type.STRING },
                    kind: { type: Type.STRING },
                  },
                  required: ['phraseEn', 'meaningVi', 'noteVi', 'kind'],
                },
              },
            },
            required: ['answerVi', 'extractedPhrases'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/translate/qa:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/grammar/quiz', async (req, res) => {
    try {
      const {
        lessonTitle = '',
        subtitleEn = '',
        formula = '',
        level = 'B1',
      } = (req.body || {}) as {
        lessonTitle?: string;
        subtitleEn?: string;
        formula?: string;
        level?: 'A1' | 'A2' | 'B1' | 'B2';
      };

      if (!lessonTitle.trim()) {
        res.status(400).json({ error: 'Thiếu chủ đề ngữ pháp để tạo bài tập.', code: 'EMPTY_TOPIC' });
        return;
      }

      const ai = getAiClient();

      const prompt = `Create 4 practical English multiple-choice grammar quiz questions for a Vietnamese learner.
- CEFR Level: ${level}
${quizLevelBlock(level)}
- Grammar Topic: ${lessonTitle} (${subtitleEn})
- Core Rule/Formula: ${formula}

Requirements:
- Each question must be realistic everyday English (fill-in-the-blank with "_____" or pick the correct sentence).
- Provide 4 concise answer options (WITHOUT letter prefixes like "A.", "B.") in options[].
- Set correctIndex (0, 1, 2, or 3) pointing accurately to the single right option.
- Double check that options[correctIndex] is undeniably the ONLY grammatically correct choice!
- Provide explanationVi: a concise, crystal-clear 1-2 sentence explanation in Vietnamese explaining WHY the correct answer works and why the trap options do not.`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are an experienced English grammar coach for Vietnamese learners. Generate accurate, unambiguous 4-option multiple-choice quizzes with concise Vietnamese explanations. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionEn: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanationVi: { type: Type.STRING },
                  },
                  required: ['questionEn', 'options', 'correctIndex', 'explanationVi'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/grammar/quiz:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/phrasebook/dialogue', async (req, res) => {
    try {
      const {
        words = [],
        topicCategory = 'Giao tiếp hằng ngày',
        level = 'B1',
      } = (req.body || {}) as {
        words?: { phraseEn: string; meaningVi?: string }[];
        topicCategory?: string;
        level?: 'A1' | 'A2' | 'B1' | 'B2';
      };

      const cleanWords = words
        .filter((w) => w && w.phraseEn && w.phraseEn.trim())
        .slice(0, 10);

      if (cleanWords.length === 0) {
        res.status(400).json({
          error: 'Vui lòng chọn ít nhất 1 từ vựng để tạo đoạn hội thoại.',
          code: 'EMPTY_WORDS',
        });
        return;
      }

      const ai = getAiClient();

      const wordsList = cleanWords
        .map((w) => `- "${w.phraseEn.trim()}"${w.meaningVi ? ` (${w.meaningVi.trim()})` : ''}`)
        .join('\n');

      const prompt = `Write a short, natural everyday English dialogue (5-6 turns total) between two speakers ("Teerak" and "Minh") tailored for level ${level}.
- Topic: ${topicCategory}
- Must naturally weave in ALL (or as many as naturally fit) of these saved vocabulary words/phrases:
${wordsList}

Requirements:
- Return titleVi: a short Vietnamese title for this mini dialogue.
- Return contextVi: 1 short Vietnamese sentence setting the scene.
- Return usedWords: exact array of English words/phrases from the target list that appear in the dialogue.
- Return lines: 5-6 dialogue turns, each with speaker ("Teerak" or "Minh"), textEn (natural English line), and textVi (accurate, natural Vietnamese translation).`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a creative bilingual English dialogue writer for Vietnamese learners. Write engaging, natural real-life dialogues that highlight target vocabulary clearly. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titleVi: { type: Type.STRING },
              contextVi: { type: Type.STRING },
              usedWords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              lines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    textEn: { type: Type.STRING },
                    textVi: { type: Type.STRING },
                  },
                  required: ['speaker', 'textEn', 'textVi'],
                },
              },
            },
            required: ['titleVi', 'contextVi', 'usedWords', 'lines'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/phrasebook/dialogue:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/chat/recap', async (req, res) => {
    try {
      const { history = [], scenarioTitle = 'Daily Conversation' } = (req.body || {}) as {
        history?: { role: string; textEn: string }[];
        scenarioTitle?: string;
      };

      const ai = getAiClient();

      const formatted = history
        .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.textEn}`)
        .join('\n');

      const prompt = `Analyze this conversation transcript for a Vietnamese English learner in scenario "${scenarioTitle}":
${formatted || '(No conversation yet)'}

Requirements:
- summaryVi: A warm, concise 2-3 sentence summary in Vietnamese describing what was discussed and how the learner performed.
- totalUserTurns: Total number of turns the learner sent.
- keyVocabulary: Extract up to 6 useful English words or phrases used or practiced in this chat session ({ phraseEn, meaningVi }).
- grammarHighlights: Extract up to 4 grammar items or corrections discussed ({ original, correction, explanationVi }).
- encouragementVi: A warm closing encouraging remark in Vietnamese.

Return strictly valid JSON matching the schema.`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert bilingual English learning coach summarizing a conversation session. Return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryVi: { type: Type.STRING },
              totalUserTurns: { type: Type.INTEGER },
              keyVocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    phraseEn: { type: Type.STRING },
                    meaningVi: { type: Type.STRING },
                  },
                  required: ['phraseEn', 'meaningVi'],
                },
              },
              grammarHighlights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    correction: { type: Type.STRING },
                    explanationVi: { type: Type.STRING },
                  },
                  required: ['original', 'correction', 'explanationVi'],
                },
              },
              encouragementVi: { type: Type.STRING },
            },
            required: [
              'summaryVi',
              'totalUserTurns',
              'keyVocabulary',
              'grammarHighlights',
              'encouragementVi',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/chat/recap:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/notebook/enrich', async (req, res) => {
    try {
      const {
        text = '',
        kind = 'phrase',
        contextSentence = '',
        meaningViHint = '',
      } = (req.body || {}) as {
        text?: string;
        kind?: 'word' | 'phrase' | 'sentence';
        contextSentence?: string;
        meaningViHint?: string;
      };

      const cleanText = text.trim();
      if (!cleanText) {
        res.status(400).json({ error: 'Thiếu nội dung cần phân tích.', code: 'EMPTY_ITEM' });
        return;
      }

      const validGroups = new Set([
        'daily_life',
        'work',
        'opinions',
        'feelings',
        'stories',
        'out_about',
      ]);
      const validPos = new Set([
        'n',
        'v',
        'adj',
        'adv',
        'phrase',
        'idiom',
        'phrasal_verb',
        'pattern',
      ]);

      const ai = getAiClient();
      const prompt = `Analyze this English ${kind} saved by a Vietnamese learner:
Target: "${cleanText}"
${contextSentence.trim() ? `Context sentence: "${contextSentence.trim()}"` : 'Context sentence: (not provided)'}
${meaningViHint.trim() ? `Existing Vietnamese hint: "${meaningViHint.trim()}"` : ''}

Classify STRICTLY according to its sense in the context sentence (if provided), NOT just the surface string.
Instructions:
1. lemma: Base dictionary form (for words/phrasal verbs/phrases, lowercase unless proper noun; for sentences, a clean lowercase core expression or the sentence trimmed).
2. sense_gloss: Very short 2-5 word English gloss identifying THIS exact sense (e.g. "manage or operate", "feel overwhelmed").
3. pos: One of "n", "v", "adj", "adv", "phrase", "idiom", "phrasal_verb", "pattern". For full sentences, use "pattern" if it conveys a reusable structure, otherwise "phrase".
4. meaning_vi: Concise, accurate Vietnamese meaning matching the context sentence (1 short line, NO learner praise or commentary).
5. pronunciation: Standard IPA pronunciation (e.g. "/saʊnd/", "/lʊk ˈfɔːrwərd tuː/"). Use "" for full multi-word sentences.
6. nuance: Brief Vietnamese usage/register note (under 18 words, e.g. "Thân mật khi nói chuyện với bạn bè", or "" if completely neutral).
7. cefr: Best estimate among "A1", "A2", "B1", "B2", "C1", "C2".
8. example_en: One short, natural English example sentence using this exact sense.
9. synonyms: Up to 5 English synonyms or near-synonyms for THIS sense (empty array if none/sentence).
10. collocations: Up to 4 natural English collocations/partners (empty array if sentence).
11. is_spice: true ONLY if this item adds vivid/idiomatic/natural native flair ("Spice Box": idioms, phrasal verbs, expressive modifiers, colorful conversational chunks). false for plain basic words or standard literal sentences.
12. groups: Pick 1 to 3 best-fitting topic groups with confidence (0.0 to 1.0) from ONLY:
   - "daily_life" (Daily Life: routines, home, family, food/coffee, hobbies, health)
   - "work" (Work: office, meetings, projects, deadlines, study, career)
   - "opinions" (Opinions: agreeing/disagreeing, explaining reasons, arguments, comparisons)
   - "feelings" (Feelings: emotions, mood, stress, excitement, empathy, reactions)
   - "stories" (Stories: past events, anecdotes, sequences, memories, experiences)
   - "out_about" (Out & About: travel, hotel, shopping, restaurant, directions, errands)
13. chunk_pattern: If kind is "sentence" (or contains a reusable sentence frame), extract the reusable structural template (e.g. "I can't help but + V-ing", "Would you mind + V-ing?"). Otherwise "".
14. key_chunks: If kind is "sentence" or "phrase", extract 1 to 4 key reusable chunks inside it; otherwise [].`;

      const response = await generateTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert bilingual English-Vietnamese lexicographer and pedagogy classifier. Always classify by contextual sense and return strictly valid JSON matching the schema.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lemma: { type: Type.STRING },
              sense_gloss: { type: Type.STRING },
              pos: {
                type: Type.STRING,
                enum: [
                  'n',
                  'v',
                  'adj',
                  'adv',
                  'phrase',
                  'idiom',
                  'phrasal_verb',
                  'pattern',
                ],
              },
              pronunciation: { type: Type.STRING },
              meaning_vi: { type: Type.STRING },
              nuance: { type: Type.STRING },
              cefr: {
                type: Type.STRING,
                enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
              },
              example_en: { type: Type.STRING },
              synonyms: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              collocations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              is_spice: { type: Type.BOOLEAN },
              groups: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    group: {
                      type: Type.STRING,
                      enum: [
                        'daily_life',
                        'work',
                        'opinions',
                        'feelings',
                        'stories',
                        'out_about',
                      ],
                    },
                    confidence: { type: Type.NUMBER },
                  },
                  required: ['group', 'confidence'],
                },
              },
              chunk_pattern: { type: Type.STRING },
              key_chunks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'lemma',
              'sense_gloss',
              'pos',
              'pronunciation',
              'meaning_vi',
              'nuance',
              'cefr',
              'example_en',
              'synonyms',
              'collocations',
              'is_spice',
              'groups',
              'chunk_pattern',
              'key_chunks',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const rawGroups = Array.isArray(parsed.groups) ? parsed.groups : [];
      const seenGroups = new Set<string>();
      const normalizedGroups = rawGroups
        .map((g) => {
          const item = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
          const group = typeof item.group === 'string' ? item.group.trim() : '';
          const confNum = typeof item.confidence === 'number' ? item.confidence : 0.7;
          const confidence = Math.max(0, Math.min(1, confNum));
          return { group, confidence };
        })
        .filter((g) => {
          if (!validGroups.has(g.group) || seenGroups.has(g.group)) return false;
          seenGroups.add(g.group);
          return true;
        })
        .slice(0, 3);

      if (normalizedGroups.length === 0) {
        normalizedGroups.push({ group: 'daily_life', confidence: 0.5 });
      }

      const rawPos = typeof parsed.pos === 'string' ? parsed.pos.trim() : '';
      const safePos = validPos.has(rawPos)
        ? rawPos
        : kind === 'sentence'
          ? 'pattern'
          : kind === 'phrase'
            ? 'phrase'
            : 'n';

      res.json({
        lemma:
          typeof parsed.lemma === 'string' && parsed.lemma.trim()
            ? parsed.lemma.trim()
            : cleanText.toLowerCase(),
        sense_gloss:
          typeof parsed.sense_gloss === 'string' && parsed.sense_gloss.trim()
            ? parsed.sense_gloss.trim()
            : 'general usage',
        pos: safePos,
        pronunciation:
          typeof parsed.pronunciation === 'string' ? parsed.pronunciation.trim() : '',
        meaning_vi:
          typeof parsed.meaning_vi === 'string' ? parsed.meaning_vi.trim() : '',
        nuance: typeof parsed.nuance === 'string' ? parsed.nuance.trim() : '',
        cefr: typeof parsed.cefr === 'string' ? parsed.cefr.trim() : 'B1',
        example_en:
          typeof parsed.example_en === 'string' ? parsed.example_en.trim() : '',
        synonyms: Array.isArray(parsed.synonyms)
          ? parsed.synonyms
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .map((s) => s.trim())
              .slice(0, 5)
          : [],
        collocations: Array.isArray(parsed.collocations)
          ? parsed.collocations
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .map((s) => s.trim())
              .slice(0, 4)
          : [],
        is_spice: Boolean(parsed.is_spice),
        groups: normalizedGroups,
        chunk_pattern:
          typeof parsed.chunk_pattern === 'string' ? parsed.chunk_pattern.trim() : '',
        key_chunks: Array.isArray(parsed.key_chunks)
          ? parsed.key_chunks
              .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
              .map((s) => s.trim())
              .slice(0, 4)
          : [],
      });
    } catch (err) {
      console.error('Error in /api/notebook/enrich:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  app.post('/api/import/google-sheet', async (req, res) => {
    const SHARE_ERROR_MSG =
      "Sheet chưa được chia sẻ. Mở Chia sẻ, chọn 'Bất kỳ ai có đường liên kết' và quyền 'Người xem', rồi thử lại.";
    const MAX_BYTES = 5 * 1024 * 1024;
    const TIMEOUT_MS = 10_000;
    const MAX_REDIRECTS = 5;

    const isAllowedRedirectHost = (hostname: string): boolean => {
      const lower = hostname.trim().toLowerCase();
      if (!lower || /^[\d.]+$/.test(lower) || lower.includes(':')) return false;
      return (
        lower === 'google.com' ||
        lower.endsWith('.google.com') ||
        lower === 'googleusercontent.com' ||
        lower.endsWith('.googleusercontent.com')
      );
    };

    try {
      const rawUrl = (req.body as { url?: unknown } | undefined)?.url;
      if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > 2048) {
        res.status(400).json({ error: 'Đường liên kết Google Sheet không hợp lệ.' });
        return;
      }

      let parsedInput: URL;
      try {
        parsedInput = new URL(rawUrl.trim());
      } catch {
        res.status(400).json({ error: 'Đường liên kết Google Sheet không hợp lệ.' });
        return;
      }

      if (
        (parsedInput.protocol !== 'https:' && parsedInput.protocol !== 'http:') ||
        parsedInput.hostname.toLowerCase() !== 'docs.google.com'
      ) {
        res.status(400).json({
          error: 'Chỉ hỗ trợ đường liên kết từ docs.google.com/spreadsheets/d/...',
        });
        return;
      }

      const pathMatch = parsedInput.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
      if (!pathMatch) {
        res.status(400).json({
          error: 'Đường liên kết thiếu mã bảng tính (/spreadsheets/d/{id}).',
        });
        return;
      }

      const sheetId = pathMatch[1];
      let gid = parsedInput.searchParams.get('gid') || '';
      if (!gid && parsedInput.hash) {
        const hashMatch = parsedInput.hash.match(/gid=(\d+)/);
        if (hashMatch) gid = hashMatch[1];
      }
      if (gid && !/^\d+$/.test(gid)) {
        gid = '';
      }

      let currentUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${
        gid ? `&gid=${gid}` : ''
      }`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        let finalResponse: globalThis.Response | null = null;

        for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
          const hopUrl = new URL(currentUrl);
          if (hopUrl.protocol !== 'https:' || !isAllowedRedirectHost(hopUrl.hostname)) {
            res.status(400).json({ error: 'Chuyển hướng tới tên miền không được phép.' });
            return;
          }

          if (hopUrl.hostname.toLowerCase() === 'accounts.google.com') {
            res.status(403).json({ error: SHARE_ERROR_MSG });
            return;
          }

          const resp = await fetch(hopUrl.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              Accept: 'text/csv, text/plain;q=0.9, */*;q=0.1',
            },
          });

          if (resp.status >= 300 && resp.status < 400) {
            const location = resp.headers.get('location');
            if (!location) {
              res.status(502).json({ error: 'Không thể tải dữ liệu từ Google Sheet.' });
              return;
            }
            const nextUrl = new URL(location, hopUrl);
            if (nextUrl.protocol !== 'https:' || !isAllowedRedirectHost(nextUrl.hostname)) {
              res.status(400).json({ error: 'Chuyển hướng tới tên miền không được phép.' });
              return;
            }
            if (nextUrl.hostname.toLowerCase() === 'accounts.google.com') {
              res.status(403).json({ error: SHARE_ERROR_MSG });
              return;
            }
            currentUrl = nextUrl.toString();
            continue;
          }

          finalResponse = resp;
          break;
        }

        if (!finalResponse) {
          res.status(502).json({ error: 'Quá nhiều lần chuyển hướng từ Google Sheet.' });
          return;
        }

        if (finalResponse.status === 401 || finalResponse.status === 403) {
          res.status(403).json({ error: SHARE_ERROR_MSG });
          return;
        }
        if (finalResponse.status === 404) {
          res.status(404).json({ error: 'Không tìm thấy Google Sheet. Hãy kiểm tra lại link.' });
          return;
        }

        const contentLengthHeader = finalResponse.headers.get('content-length');
        if (contentLengthHeader) {
          const declaredSize = Number(contentLengthHeader);
          if (Number.isFinite(declaredSize) && declaredSize > MAX_BYTES) {
            res.status(413).json({ error: 'Google Sheet vượt quá dung lượng tối đa 5MB.' });
            return;
          }
        }

        const contentType = (finalResponse.headers.get('content-type') || '').toLowerCase();
        const reader = finalResponse.body?.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              totalBytes += value.byteLength;
              if (totalBytes > MAX_BYTES) {
                controller.abort();
                res.status(413).json({ error: 'Google Sheet vượt quá dung lượng tối đa 5MB.' });
                return;
              }
              chunks.push(value);
            }
          }
        } else {
          const buf = new Uint8Array(await finalResponse.arrayBuffer());
          if (buf.byteLength > MAX_BYTES) {
            res.status(413).json({ error: 'Google Sheet vượt quá dung lượng tối đa 5MB.' });
            return;
          }
          chunks.push(buf);
          totalBytes = buf.byteLength;
        }

        const merged = new Uint8Array(totalBytes);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        const csvText = new TextDecoder('utf-8').decode(merged);
        const headTrimmed = csvText.trimStart().slice(0, 512).toLowerCase();

        if (
          contentType.includes('text/html') ||
          headTrimmed.startsWith('<!doctype') ||
          headTrimmed.startsWith('<html') ||
          headTrimmed.includes('accounts.google.com') ||
          headTrimmed.includes('servicelogin')
        ) {
          res.status(403).json({ error: SHARE_ERROR_MSG });
          return;
        }

        if (!finalResponse.ok) {
          res.status(502).json({ error: 'Không thể tải dữ liệu từ Google Sheet lúc này.' });
          return;
        }

        res.json({ csvText });
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(504).json({ error: 'Hết thời gian tải Google Sheet (quá 10 giây).' });
        return;
      }
      console.error('Error in /api/import/google-sheet:', err);
      res.status(500).json({ error: 'Không thể nhập từ Google Sheet lúc này.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Toky server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
