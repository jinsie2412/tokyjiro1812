import { LevelId } from '../types';

export interface PlacementQuestion {
  id: string;
  level: LevelId;
  weight: number;
  questionEn: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export const PLACEMENT_WEIGHTS: Record<LevelId, number> = {
  A1: 1,
  A2: 1.5,
  B1: 2,
  B2: 2.5,
};

export const PLACEMENT_QUESTION_BANK: readonly PlacementQuestion[] = [
  // A1 (5 questions, weight 1)
  {
    id: 'a1-1',
    level: 'A1',
    weight: 1,
    questionEn: 'She _____ to work by bus every morning.',
    options: ['go', 'goes', 'going', 'is go'],
    correctIndex: 1,
  },
  {
    id: 'a1-2',
    level: 'A1',
    weight: 1,
    questionEn: 'There _____ two apples and a bottle of water on the table.',
    options: ['is', 'are', 'have', 'be'],
    correctIndex: 1,
  },
  {
    id: 'a1-3',
    level: 'A1',
    weight: 1,
    questionEn: 'Our English class starts _____ nine o’clock on Monday.',
    options: ['in', 'on', 'at', 'to'],
    correctIndex: 2,
  },
  {
    id: 'a1-4',
    level: 'A1',
    weight: 1,
    questionEn: '_____ you like some tea or cold water?',
    options: ['Are', 'Does', 'Would', 'Has'],
    correctIndex: 2,
  },
  {
    id: 'a1-5',
    level: 'A1',
    weight: 1,
    questionEn: 'My brother doesn’t _____ coffee after dinner.',
    options: ['drink', 'drinks', 'drinking', 'drank'],
    correctIndex: 0,
  },

  // A2 (5 questions, weight 1.5)
  {
    id: 'a2-1',
    level: 'A2',
    weight: 1.5,
    questionEn: 'We _____ a great documentary about ocean life last night.',
    options: ['watch', 'watched', 'were watch', 'have watching'],
    correctIndex: 1,
  },
  {
    id: 'a2-2',
    level: 'A2',
    weight: 1.5,
    questionEn: 'Taking the train is usually _____ than driving in rush hour.',
    options: ['more fast', 'fastest', 'faster', 'as fast'],
    correctIndex: 2,
  },
  {
    id: 'a2-3',
    level: 'A2',
    weight: 1.5,
    questionEn: 'Please be quiet — the baby _____ in the next room.',
    options: ['sleeps', 'slept', 'is sleeping', 'will sleep'],
    correctIndex: 2,
  },
  {
    id: 'a2-4',
    level: 'A2',
    weight: 1.5,
    questionEn: 'How _____ luggage are you bringing for the weekend trip?',
    options: ['many', 'much', 'few', 'several'],
    correctIndex: 1,
  },
  {
    id: 'a2-5',
    level: 'A2',
    weight: 1.5,
    questionEn: 'I _____ call you as soon as I get off the train.',
    options: ['going to', 'am', 'will', 'did'],
    correctIndex: 2,
  },

  // B1 (5 questions, weight 2)
  {
    id: 'b1-1',
    level: 'B1',
    weight: 2,
    questionEn: 'Lan has worked at that design studio _____ nearly four years.',
    options: ['since', 'for', 'during', 'from'],
    correctIndex: 1,
  },
  {
    id: 'b1-2',
    level: 'B1',
    weight: 2,
    questionEn: 'If I _____ more free time, I would learn how to bake sourdough bread.',
    options: ['have', 'had', 'will have', 'would have'],
    correctIndex: 1,
  },
  {
    id: 'b1-3',
    level: 'B1',
    weight: 2,
    questionEn: 'The broken streetlamp outside our building _____ yesterday afternoon.',
    options: ['repaired', 'was repairing', 'was repaired', 'has repaired'],
    correctIndex: 2,
  },
  {
    id: 'b1-4',
    level: 'B1',
    weight: 2,
    questionEn: 'The colleague _____ sits next to me speaks three languages fluently.',
    options: ['which', 'whom', 'whose', 'who'],
    correctIndex: 3,
  },
  {
    id: 'b1-5',
    level: 'B1',
    weight: 2,
    questionEn: 'You look exhausted; you _____ go to bed early tonight instead of checking emails.',
    options: ['had better', 'would rather', 'used to', 'are supposed'],
    correctIndex: 0,
  },

  // B2 (5 questions, weight 2.5)
  {
    id: 'b2-1',
    level: 'B2',
    weight: 2.5,
    questionEn: 'Had we checked the weather forecast earlier, we _____ caught in that storm.',
    options: [
      'would not get',
      'will not have got',
      'would not have been',
      'had not been',
    ],
    correctIndex: 2,
  },
  {
    id: 'b2-2',
    level: 'B2',
    weight: 2.5,
    questionEn: 'Not only _____ the deadline, but she also fixed several bugs in the report.',
    options: [
      'she met',
      'did she meet',
      'she did meet',
      'had she met',
    ],
    correctIndex: 1,
  },
  {
    id: 'b2-3',
    level: 'B2',
    weight: 2.5,
    questionEn: 'After living in Hanoi for a decade, he is finally used to _____ through heavy traffic.',
    options: ['commute', 'commuting', 'be commuted', 'have commuted'],
    correctIndex: 1,
  },
  {
    id: 'b2-4',
    level: 'B2',
    weight: 2.5,
    questionEn: '_____ the flight delay, the team still managed to arrive before the keynote.',
    options: ['Although', 'Even though', 'Despite', 'However'],
    correctIndex: 2,
  },
  {
    id: 'b2-5',
    level: 'B2',
    weight: 2.5,
    questionEn: 'I regret _____ you that your request for a refund was submitted past the 30-day window.',
    options: ['to inform', 'informing', 'informed', 'to informing'],
    correctIndex: 0,
  },
];

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickPlacementQuestions(): PlacementQuestion[] {
  const levels: LevelId[] = ['A1', 'A2', 'B1', 'B2'];
  const picked: PlacementQuestion[] = [];
  for (const level of levels) {
    const pool = PLACEMENT_QUESTION_BANK.filter((q) => q.level === level);
    picked.push(...shuffleArray(pool).slice(0, 2));
  }
  return picked;
}

export function calculateWeightedGrammarScore(
  questions: PlacementQuestion[],
  selectedAnswers: Record<number, number>
): number {
  let maxWeight = 0;
  let earnedWeight = 0;
  questions.forEach((q, idx) => {
    maxWeight += q.weight;
    if (selectedAnswers[idx] === q.correctIndex) {
      earnedWeight += q.weight;
    }
  });
  if (maxWeight <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((earnedWeight / maxWeight) * 100)));
}

export function mapScoreToLevel(score: number): LevelId {
  if (score < 30) return 'A1';
  if (score < 55) return 'A2';
  if (score < 80) return 'B1';
  return 'B2';
}

export interface PlacementTranslationPrompt {
  id: string;
  level: LevelId;
  grammarFocus: string;
  sentenceVi: string;
}

const TRANSLATION_SLOTS: readonly (readonly PlacementTranslationPrompt[])[] = [
  // Slot 1 (A1 · Hiện tại đơn)
  [
    {
      id: 'tr-a1-1',
      level: 'A1',
      grammarFocus: 'Hiện tại đơn',
      sentenceVi: 'Tôi thường đi làm bằng xe buýt lúc bảy giờ sáng.',
    },
    {
      id: 'tr-a1-2',
      level: 'A1',
      grammarFocus: 'Hiện tại đơn',
      sentenceVi: 'Chị gái tôi làm việc tại một cửa hàng sách gần nhà ga.',
    },
    {
      id: 'tr-a1-3',
      level: 'A1',
      grammarFocus: 'Hiện tại đơn',
      sentenceVi: 'Mỗi tối tôi đều nghe nhạc nhẹ trước khi đi ngủ.',
    },
  ],
  // Slot 2 (A2 · Quá khứ đơn)
  [
    {
      id: 'tr-a2-1',
      level: 'A2',
      grammarFocus: 'Thì quá khứ đơn',
      sentenceVi: 'Tối qua chúng tôi đã nấu bữa tối ở nhà và xem một bộ phim cũ.',
    },
    {
      id: 'tr-a2-2',
      level: 'A2',
      grammarFocus: 'Thì quá khứ đơn',
      sentenceVi: 'Tuần trước anh ấy quên mang ô nên bị ướt mưa trên đường về.',
    },
    {
      id: 'tr-a2-3',
      level: 'A2',
      grammarFocus: 'Thì quá khứ đơn',
      sentenceVi: 'Sáng thứ Bảy tôi dậy sớm để đi chợ cùng mẹ.',
    },
  ],
  // Slot 3 (B1 · Mệnh đề quan hệ)
  [
    {
      id: 'tr-b1-rel-1',
      level: 'B1',
      grammarFocus: 'Mệnh đề quan hệ',
      sentenceVi: 'Người đồng nghiệp mà tôi nói chuyện hôm qua mới chuyển từ Đà Nẵng vào.',
    },
    {
      id: 'tr-b1-rel-2',
      level: 'B1',
      grammarFocus: 'Mệnh đề quan hệ',
      sentenceVi: 'Cuốn sách mà bạn giới thiệu cho tôi tuần trước thật sự rất hữu ích.',
    },
    {
      id: 'tr-b1-rel-3',
      level: 'B1',
      grammarFocus: 'Mệnh đề quan hệ',
      sentenceVi: 'Nhà hàng nơi chúng tôi ăn trưa hôm Chủ Nhật có món phở rất ngon.',
    },
  ],
  // Slot 4 (B1 · Câu điều kiện)
  [
    {
      id: 'tr-b1-cond-1',
      level: 'B1',
      grammarFocus: 'Câu điều kiện',
      sentenceVi: 'Nếu ngày mai trời không mưa, chúng ta có thể đạp xe quanh công viên.',
    },
    {
      id: 'tr-b1-cond-2',
      level: 'B1',
      grammarFocus: 'Câu điều kiện',
      sentenceVi: 'Nếu tôi có thêm thời gian rảnh, tôi sẽ tham gia một lớp học nấu ăn.',
    },
    {
      id: 'tr-b1-cond-3',
      level: 'B1',
      grammarFocus: 'Câu điều kiện',
      sentenceVi: 'Nếu bạn khởi hành sớm hơn 15 phút, bạn sẽ không bị lỡ chuyến tàu.',
    },
  ],
  // Slot 5 (B2 · Cụm động từ / Câu bị động)
  [
    {
      id: 'tr-b2-1',
      level: 'B2',
      grammarFocus: 'Cụm động từ & Bị động',
      sentenceVi: 'Cuộc họp sáng nay đã bị hoãn lại đến thứ Năm vì sếp bị kẹt ở sân bay.',
    },
    {
      id: 'tr-b2-2',
      level: 'B2',
      grammarFocus: 'Cụm động từ & Bị động',
      sentenceVi: 'Cây cầu cũ gần bến xe đang được sửa chữa để giảm ùn tắc giờ cao điểm.',
    },
    {
      id: 'tr-b2-3',
      level: 'B2',
      grammarFocus: 'Cụm động từ & Bị động',
      sentenceVi: 'Tôi tình cờ gặp lại người bạn cũ khi đang tìm chỗ đỗ xe gần siêu thị.',
    },
  ],
];

export function pickPlacementTranslationPrompts(): PlacementTranslationPrompt[] {
  return TRANSLATION_SLOTS.map((slot) => {
    const idx = Math.floor(Math.random() * slot.length);
    return slot[idx];
  });
}

export const PLACEMENT_DIALOGUE_THEMES: readonly string[] = [
  'daily routine and how you unwind after work or school',
  'a recent weekend trip, meal, or memorable day out',
  'your hobbies, favorite movies or music, and free time',
  'food, cooking at home, or eating out with friends',
];

export function pickRandomDialogueTheme(): string {
  return PLACEMENT_DIALOGUE_THEMES[
    Math.floor(Math.random() * PLACEMENT_DIALOGUE_THEMES.length)
  ];
}
