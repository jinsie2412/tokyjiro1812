import { GrammarLesson } from '../types';

export const GRAMMAR_LESSONS: GrammarLesson[] = [
  // A1 - Mới bắt đầu (Căn bản)
  {
    id: 'a1-to-be',
    level: 'A1',
    titleVi: 'Động từ To Be (am / is / are)',
    subtitleEn: 'To Be & Basic Introductions',
    formula: 'I + am | He/She/It + is | You/We/They + are',
    summaryVi:
      'Dùng để giới thiệu tên, nghề nghiệp, cảm xúc, trạng thái hoặc vị trí ở hiện tại khi trong câu không có động từ hành động.',
    keyPointsVi: [
      'Dạng phủ định: thêm "not" ngay sau am / is / are (is not = isn’t, are not = aren’t).',
      'Dạng câu hỏi: đảo Am / Is / Are lên đầu câu trước chủ ngữ.',
      'Tránh lỗi tiếng Việt hay bỏ mất động từ to be trước tính từ (ví dụ phải nói "I am tired", không nói "I tired").',
    ],
    examples: [
      {
        en: 'I am a designer, and this is my colleague Minh.',
        vi: 'Mình là nhà thiết kế, còn đây là đồng nghiệp Minh của mình.',
      },
      {
        en: 'Are you ready to order yet?',
        vi: 'Bạn đã sẵn sàng gọi món chưa?',
      },
    ],
    commonMistakeVi: 'Hay quên động từ to be trước tính từ: "She very busy today" → Đúng: "She is very busy today."',
  },
  {
    id: 'a1-present-simple',
    level: 'A1',
    titleVi: 'Thì Hiện tại đơn (Present Simple)',
    subtitleEn: 'Daily Routines & Habits',
    formula: 'I/You/We/They + V | He/She/It + V-s/es',
    summaryVi:
      'Diễn tả thói quen lặp lại hằng ngày, lịch trình cố định hoặc sự thật hiển nhiên.',
    keyPointsVi: [
      'Với chủ ngữ số ít (he, she, it, tên riêng 1 người), động từ khẳng định phải thêm -s hoặc -es.',
      'Phủ định và câu hỏi dùng trợ động từ "do / does", lúc này động từ chính trở về nguyên mẫu.',
      'Thường đi kèm trạng từ tần suất: always, usually, often, sometimes, every day.',
    ],
    examples: [
      {
        en: 'I usually drink iced coffee before work.',
        vi: 'Mình thường uống cà phê đá trước giờ làm.',
      },
      {
        en: 'Does she live near the office?',
        vi: 'Cô ấy có sống gần văn phòng không?',
      },
    ],
    commonMistakeVi: 'Quên chia -s ở ngôi thứ 3 số ít hoặc chia 2 lần: "Does she works here?" → Đúng: "Does she work here?"',
  },
  {
    id: 'a1-articles-nouns',
    level: 'A1',
    titleVi: 'Mạo từ a / an / the & Danh từ số nhiều',
    subtitleEn: 'Articles & Plural Nouns',
    formula: 'a + phụ âm | an + nguyên âm (u, e, o, a, i) | the + xác định',
    summaryVi:
      'Dùng mạo từ đúng giúp câu tiếng Anh tự nhiên khi nhắc tới đồ vật, người hoặc địa điểm.',
    keyPointsVi: [
      'Dùng "a / an" cho danh từ đếm được số ít nhắc đến lần đầu (dựa vào âm đọc đầu tiên: an hour, a university).',
      'Dùng "the" khi cả người nói và người nghe đều biết rõ đang nói về cái gì.',
      'Danh từ số nhiều thường thêm -s / -es; một số trường hợp bất quy tắc phổ biến: person → people, child → children.',
    ],
    examples: [
      {
        en: 'Can I have an umbrella and a bottle of water?',
        vi: 'Cho mình một chiếc ô và một chai nước được không?',
      },
      {
        en: 'The coffee shop across the street is very cozy.',
        vi: 'Quán cà phê bên kia đường rất ấm cúng.',
      },
    ],
    commonMistakeVi: 'Bỏ trống mạo từ trước danh từ đếm được số ít: "I need pen" → Đúng: "I need a pen."',
  },
  {
    id: 'a1-prepositions-basic',
    level: 'A1',
    titleVi: 'Giới từ cơ bản in / on / at',
    subtitleEn: 'Prepositions of Time & Place',
    formula: 'at (giờ, điểm cụ thể) | on (ngày, bề mặt) | in (tháng, năm, không gian kín)',
    summaryVi:
      'Ba giới từ quen thuộc nhất để nói về thời gian và vị trí trong giao tiếp mỗi ngày.',
    keyPointsVi: [
      'Thời gian: at 7:30, at noon | on Monday, on May 5th | in the morning, in 2026, in June.',
      'Địa điểm: at home, at work, at the bus stop | on the table, on the second floor | in Vietnam, in the room.',
      'Lưu ý: nói "at night" nhưng lại nói "in the morning / afternoon / evening".',
    ],
    examples: [
      {
        en: 'Let’s meet at the cafe on Friday morning.',
        vi: 'Mình gặp nhau ở quán cà phê vào sáng thứ Sáu nhé.',
      },
      {
        en: 'My keys are on the desk in the living room.',
        vi: 'Chìa khóa của mình đang ở trên bàn trong phòng khách.',
      },
    ],
    commonMistakeVi: 'Nhầm lẫn giữa "in Monday" và "on Monday", hoặc nói "in the night" thay vì "at night".',
  },

  // A2 - Cơ bản
  {
    id: 'a2-past-simple',
    level: 'A2',
    titleVi: 'Thì Quá khứ đơn (Past Simple)',
    subtitleEn: 'Talking About Completed Events',
    formula: 'S + V2/V-ed | S + did not + V | Did + S + V?',
    summaryVi:
      'Dùng để kể lại hành động hoặc sự việc đã xảy ra và kết thúc hoàn toàn trong quá khứ.',
    keyPointsVi: [
      'Động từ có quy tắc thêm -ed (worked, visited); động từ bất quy tắc phải nhớ dạng V2 (go → went, buy → bought, see → saw).',
      'Khi đã mượn "did / didn’t", động từ chính luôn quay về dạng nguyên mẫu.',
      'Dấu hiệu thường gặp: yesterday, last night, two days ago, in 2022.',
    ],
    examples: [
      {
        en: 'I missed the bus yesterday, so I took a taxi to work.',
        vi: 'Hôm qua mình bị lỡ xe buýt nên đã bắt taxi đi làm.',
      },
      {
        en: 'Did you enjoy the movie last night?',
        vi: 'Tối qua bạn xem phim có thích không?',
      },
    ],
    commonMistakeVi: 'Quên chia quá khứ khi kể chuyện hôm qua: "Yesterday I go to the market" → Đúng: "Yesterday I went to the market."',
  },
  {
    id: 'a2-future-will-going-to',
    level: 'A2',
    titleVi: 'Tương lai với Will & Be going to',
    subtitleEn: 'Plans vs Instant Decisions',
    formula: 'S + will + V | S + am/is/are + going to + V',
    summaryVi:
      'Phân biệt giữa việc đã có kế hoạch từ trước và quyết định bộc phát ngay tại thời điểm nói.',
    keyPointsVi: [
      'Be going to: dùng cho dự định đã lên kế hoạch sẵn (I’m going to visit Da Nang next month).',
      'Will: dùng cho quyết định ngay lúc nói, lời hứa hoặc đề nghị giúp đỡ (I’ll help you carry that).',
      'Trong văn nói, "going to" thường rút gọn thành "gonna" khi giao tiếp thân mật.',
    ],
    examples: [
      {
        en: 'We are going to try a new ramen place this weekend.',
        vi: 'Cuối tuần này tụi mình định đi thử một quán mì ramen mới.',
      },
      {
        en: 'Oh, it’s raining! I’ll grab an umbrella for you.',
        vi: 'Ồ, trời mưa rồi! Để mình lấy ô cho bạn nhé.',
      },
    ],
    commonMistakeVi: 'Dùng "will" cho mọi kế hoạch cố định hoặc quên "be" trước "going to" ("I going to travel").',
  },
  {
    id: 'a2-comparatives',
    level: 'A2',
    titleVi: 'So sánh hơn & So sánh nhất',
    subtitleEn: 'Comparatives & Superlatives',
    formula: 'adj-er / more + adj + than | the + adj-est / the most + adj',
    summaryVi:
      'Giúp bạn so sánh giá cả, chất lượng, thời tiết hoặc lựa chọn giữa hai hay nhiều thứ.',
    keyPointsVi: [
      'Tính từ ngắn (1 âm tiết hoặc 2 âm tiết kết thúc bằng -y): thêm -er / -est (faster, busier, the cheapest).',
      'Tính từ dài (2+ âm tiết): dùng more / the most (more comfortable, the most popular).',
      'Bất quy tắc hay gặp: good → better → the best; bad → worse → the worst.',
    ],
    examples: [
      {
        en: 'The subway is faster than driving during rush hour.',
        vi: 'Đi tàu điện ngầm nhanh hơn lái xe vào giờ cao điểm.',
      },
      {
        en: 'This is the most relaxing cafe in the neighborhood.',
        vi: 'Đây là quán cà phê thư giãn nhất trong khu này.',
      },
    ],
    commonMistakeVi: 'Dùng cả "more" lẫn "-er" cùng lúc ("more cheaper") hoặc quên "the" trước so sánh nhất.',
  },
  {
    id: 'a2-modals-daily',
    level: 'A2',
    titleVi: 'Động từ khuyết thiếu (can / could / should)',
    subtitleEn: 'Polite Requests & Advice',
    formula: 'S + can / could / should / must + V (nguyên mẫu)',
    summaryVi:
      'Rất quan trọng trong giao tiếp lịch sự hằng ngày để nhờ vả, xin phép hoặc đưa ra lời khuyên.',
    keyPointsVi: [
      'Sau động từ khuyết thiếu luôn là động từ nguyên mẫu không "to" và không chia -s.',
      '"Could you...?" lịch sự và mềm mại hơn "Can you...?" khi nhờ người lạ hoặc đồng nghiệp.',
      '"Should / Shouldn’t" dùng để khuyên ai đó nên hay không nên làm gì.',
    ],
    examples: [
      {
        en: 'Could you speak a little slower, please?',
        vi: 'Bạn nói chậm hơn một chút được không ạ?',
      },
      {
        en: 'You should get some rest if you have a headache.',
        vi: 'Nếu bị đau đầu thì bạn nên nghỉ ngơi một chút.',
      },
    ],
    commonMistakeVi: 'Thêm "to" sau modal verb: "You should to go early" → Đúng: "You should go early."',
  },

  // B1 - Trung cấp
  {
    id: 'b1-present-perfect',
    level: 'B1',
    titleVi: 'Thì Hiện tại hoàn thành (Present Perfect)',
    subtitleEn: 'Life Experience & Unfinished Time',
    formula: 'S + have / has + V3/V-ed',
    summaryVi:
      'Diễn tả trải nghiệm cho đến hiện tại, hành động bắt đầu ở quá khứ kéo dài đến nay, hoặc kết quả vẫn ảnh hưởng hiện tại.',
    keyPointsVi: [
      'Không đi kèm mốc thời gian quá khứ cụ thể như yesterday hay last year (nếu có mốc cụ thể thì phải dùng Quá khứ đơn).',
      'Thường dùng với: already, yet, just, ever, never, since (+ mốc thời gian), for (+ khoảng thời gian).',
      'Phân biệt: "I lived there in 2020" (đã dọn đi) vs "I have lived here for 4 years" (vẫn đang sống).',
    ],
    examples: [
      {
        en: 'Have you ever tried Vietnamese egg coffee?',
        vi: 'Bạn đã bao giờ thử cà phê trứng Việt Nam chưa?',
      },
      {
        en: 'I have worked on this project since March.',
        vi: 'Mình đã làm dự án này từ tháng Ba đến giờ.',
      },
    ],
    commonMistakeVi: 'Dùng Hiện tại hoàn thành với thời gian xác định: "I have met him yesterday" → Đúng: "I met him yesterday."',
  },
  {
    id: 'b1-conditionals-1-2',
    level: 'B1',
    titleVi: 'Câu điều kiện loại 1 & loại 2',
    subtitleEn: 'Real Future vs Imaginary Situations',
    formula: 'Loại 1: If + S + V(hiện tại), S + will/can + V | Loại 2: If + S + V2/were, S + would/could + V',
    summaryVi:
      'Dùng để nói về kết quả có thật trong tương lai (Loại 1) hoặc giả định trái với thực tế hiện tại (Loại 2).',
    keyPointsVi: [
      'Loại 1: tình huống hoàn toàn có thể xảy ra (If it rains, we’ll stay indoors).',
      'Loại 2: giả định không có thật ở hiện tại; động từ to be thường dùng "were" cho mọi ngôi (If I were you...).',
      'Không dùng "will" hoặc "would" ngay bên trong mệnh đề "If".',
    ],
    examples: [
      {
        en: 'If we leave now, we will catch the 8 o’clock train.',
        vi: 'Nếu bây giờ mình đi thì sẽ kịp chuyến tàu lúc 8 giờ.',
      },
      {
        en: 'If I had more free time, I would learn to play the guitar.',
        vi: 'Nếu có nhiều thời gian rảnh hơn, mình sẽ học chơi guitar.',
      },
    ],
    commonMistakeVi: 'Đặt "will" vào mệnh đề If: "If it will rain tomorrow..." → Đúng: "If it rains tomorrow..."',
  },
  {
    id: 'b1-relative-clauses',
    level: 'B1',
    titleVi: 'Mệnh đề quan hệ (who / which / that / where)',
    subtitleEn: 'Connecting Ideas Smoothly',
    formula: 'Danh từ + who (người) / which (vật) / that (cả hai) / where (nơi chốn)',
    summaryVi:
      'Giúp bạn ghép hai câu ngắn thành một câu mạch lạc, mô tả rõ người, đồ vật hoặc địa điểm đang nhắc tới.',
    keyPointsVi: [
      'Who thay cho người; which thay cho vật/sự việc; that thay được cho cả người và vật trong mệnh đề xác định.',
      'Where thay cho địa điểm khi phía sau có đủ chủ ngữ + động từ (The cafe where we met).',
      'Khi đại từ quan hệ đóng vai trò tân ngữ, trong văn nói có thể lược bỏ: "The book (that) you lent me is great."',
    ],
    examples: [
      {
        en: 'She is the colleague who helped me finish the slides.',
        vi: 'Cô ấy là người đồng nghiệp đã giúp mình hoàn thành bài thuyết trình.',
      },
      {
        en: 'That’s the restaurant where we celebrated my birthday.',
        vi: 'Đó là nhà hàng nơi tụi mình đã tổ chức sinh nhật cho mình đấy.',
      },
    ],
    commonMistakeVi: 'Lặp lại đại từ sau mệnh đề quan hệ: "The friend who I met him yesterday" → Bỏ "him".',
  },
  {
    id: 'b1-passive-voice',
    level: 'B1',
    titleVi: 'Câu bị động thực tế (Passive Voice)',
    subtitleEn: 'Focusing on the Action or Result',
    formula: 'S + be (chia theo thì) + V3/V-ed (+ by ...)',
    summaryVi:
      'Dùng nhiều trong công việc, dịch vụ và giao tiếp khi muốn nhấn mạnh đối tượng chịu tác động thay vì người thực hiện.',
    keyPointsVi: [
      'Hiện tại: is/are + V3; Quá khứ: was/were + V3; Tương lai/Khuyết thiếu: will/can/should be + V3.',
      'Không cần ghi "by someone / by people" nếu tác nhân không quan trọng hoặc ai cũng biết.',
      'Thường gặp khi nói về đơn hàng, lịch hẹn, sản phẩm: "My flight was delayed", "The package has been delivered".',
    ],
    examples: [
      {
        en: 'Our meeting was moved to Thursday afternoon.',
        vi: 'Cuộc họp của chúng ta đã được dời sang chiều thứ Năm.',
      },
      {
        en: 'All the reports need to be submitted by 5 PM.',
        vi: 'Tất cả báo cáo cần được nộp trước 5 giờ chiều.',
      },
    ],
    commonMistakeVi: 'Quên động từ to be hoặc dùng V1 thay cho V3: "The email sent yesterday" → Đúng: "The email was sent yesterday."',
  },

  // B2 - Chuyên sâu
  {
    id: 'b2-conditionals-3-mixed',
    level: 'B2',
    titleVi: 'Câu điều kiện loại 3 & Điều kiện hỗn hợp',
    subtitleEn: 'Past Regrets & Cross-Time Hypotheticals',
    formula: 'Loại 3: If + S + had V3, S + would have V3 | Hỗn hợp: If + had V3, S + would V (now)',
    summaryVi:
      'Diễn đạt sự tiếc nuối về quá khứ hoặc phân tích nguyên nhân trong quá khứ dẫn đến kết quả ở hiện tại.',
    keyPointsVi: [
      'Loại 3: cả điều kiện và kết quả đều trái với quá khứ (If I had left earlier, I wouldn’t have missed the flight).',
      'Điều kiện hỗn hợp (Mixed): hành động quá khứ ảnh hưởng đến hiện tại (If I had slept earlier last night, I wouldn’t feel so exhausted now).',
      'Trong văn trang trọng, có thể đảo ngữ bỏ "If": "Had I known earlier, I would have told you."',
    ],
    examples: [
      {
        en: 'If she had backed up the file, she wouldn’t be panicking right now.',
        vi: 'Nếu cô ấy đã sao lưu tệp đó thì giờ đã không phải hoảng loạn như vậy.',
      },
      {
        en: 'We would have finished on time if the client hadn’t changed the brief.',
        vi: 'Tụi mình đã xong đúng hạn nếu khách hàng không đổi yêu cầu vào phút chót.',
      },
    ],
    commonMistakeVi: 'Dùng "would have" trong mệnh đề If ("If I would have known...") thay vì dùng Past Perfect ("If I had known...").',
  },
  {
    id: 'b2-inversion',
    level: 'B2',
    titleVi: 'Đảo ngữ nhấn mạnh (Inversion)',
    subtitleEn: 'High-Impact & Persuasive Phrasing',
    formula: 'Cụm phủ định / nhấn mạnh + Trợ động từ + S + V',
    summaryVi:
      'Cấu trúc nâng cao giúp câu nói hoặc bài viết thuyết phục, giàu cảm xúc và mang sắc thái chuyên nghiệp hơn.',
    keyPointsVi: [
      'Cụm phổ biến: Not only... but also..., Never have I..., Rarely do we..., Little did I know...',
      'Sau cụm mở đầu, phải đảo trợ động từ (do/does/did/have/had/can) lên trước chủ ngữ như câu hỏi.',
      'Only after / Only when / Not until: đảo ngữ ở mệnh đề chính phía sau, không đảo ở mệnh đề phụ ngay sau Only.',
    ],
    examples: [
      {
        en: 'Not only did he fix the bug, but he also improved the loading speed.',
        vi: 'Anh ấy không chỉ sửa được lỗi mà còn tối ưu luôn tốc độ tải trang.',
      },
      {
        en: 'Never have I experienced such thoughtful customer service.',
        vi: 'Chưa bao giờ mình trải nghiệm dịch vụ chăm sóc khách hàng chu đáo đến thế.',
      },
    ],
    commonMistakeVi: 'Quên đảo trợ động từ sau cụm phủ định đầu câu: "Never I have seen..." → Đúng: "Never have I seen..."',
  },
  {
    id: 'b2-phrasal-verbs',
    level: 'B2',
    titleVi: 'Cụm động từ tách được & không tách được',
    subtitleEn: 'Phrasal Verbs in Natural Speech',
    formula: 'Separable: turn [it] off | Inseparable: look after [them]',
    summaryVi:
      'Người bản xứ dùng phrasal verbs liên tục; nắm vững quy tắc đặt đại từ tân ngữ (it/them/him) giúp nói chuẩn như người bản xứ.',
    keyPointsVi: [
      'Cụm tách được (turn off, figure out, put off, bring up): danh từ có thể đứng giữa hoặc sau, nhưng đại từ (it/them) BẮT BUỘC đứng giữa ("figure it out", KHÔNG nói "figure out it").',
      'Cụm không tách được (look into, run into, get over, put up with): tân ngữ luôn đứng sau toàn bộ cụm ("run into him").',
      'Thay các động từ sách vở bằng cụm tự nhiên: postpone → put off, cancel → call off, tolerate → put up with.',
    ],
    examples: [
      {
        en: 'We had to put the launch off until next Monday.',
        vi: 'Tụi mình đành phải hoãn buổi ra mắt sang thứ Hai tuần tới.',
      },
      {
        en: 'It took me a while to get over the jet lag, but I’m fine now.',
        vi: 'Mình mất một lúc mới hết lệch múi giờ, nhưng giờ ổn rồi.',
      },
    ],
    commonMistakeVi: 'Đặt đại từ "it / them" ra sau cụm tách được: "I will pick up you at 7" → Đúng: "I will pick you up at 7."',
  },
  {
    id: 'b2-wish-subjunctive',
    level: 'B2',
    titleVi: 'Câu ước nâng cao & Thức giả định',
    subtitleEn: 'Wishes, Regrets & Formal Recommendations',
    formula: 'S + wish + S + V2/were (hiện tại) | had V3 (quá khứ) | would V (tương lai)',
    summaryVi:
      'Giúp bạn diễn đạt tinh tế điều ước, sự tiếc nuối, mong muốn người khác thay đổi hoặc đề xuất trang trọng.',
    keyPointsVi: [
      'Ước trái hiện tại: "I wish I spoke Spanish fluently" / "If only I were taller".',
      'Tiếc nuối quá khứ: "I wish I hadn’t stayed up so late last night".',
      'Thức giả định (Subjunctive) sau recommend / suggest / insist that: giữ động từ nguyên mẫu không chia ("I suggest that he arrive early").',
    ],
    examples: [
      {
        en: 'I wish the weather would clear up so we could go hiking.',
        vi: 'Ước gì trời quang đãng hơn để tụi mình đi leo núi được.',
      },
      {
        en: 'The manager recommended that everyone review the brief beforehand.',
        vi: 'Quản lý đề nghị mọi người xem trước bản tóm tắt.',
      },
    ],
    commonMistakeVi: 'Chia động từ theo ngôi hoặc dùng "would" sau "suggest that": "I suggest that he goes" → Đúng: "I suggest that he go."',
  },
];
