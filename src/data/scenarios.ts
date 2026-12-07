import { DailyScenario, LevelId, TutorProfile } from '../types';

export const TUTORS: TutorProfile[] = [
  {
    id: 'maya',
    name: 'Teerak',
    roleVi: 'Bạn đồng hành & Giáo viên ấm áp',
    personalityVi: 'Kiên nhẫn, khích lệ, giải thích lỗi ngữ pháp dễ hiểu như một người bạn thân.',
    voiceName: 'Kore',
    avatarUrl: '/src/assets/images/tutor_maya_avatar_1794827750930.jpg',
    accentStyle: 'Warm, encouraging American friend and patient English teacher',
  },
  {
    id: 'leo',
    name: 'Blue',
    roleVi: 'Bạn trò chuyện tự nhiên & Thực tế',
    personalityVi: 'Hóm hỉnh, dùng nhiều cụm từ bản xứ tự nhiên trong đời sống và công việc.',
    voiceName: 'Puck',
    avatarUrl: '/src/assets/images/tutor_leo_avatar_1794827750876.jpg',
    accentStyle: 'Friendly, conversational American mentor who teaches natural idioms',
  },
];

export const DAILY_SCENARIOS: DailyScenario[] = [
  {
    id: 'free-daily-chat',
    titleVi: 'Tâm sự chuyện hằng ngày',
    titleEn: 'Daily Catch-up',
    contextVi: 'Kể về một ngày của bạn, công việc, thời tiết hoặc những điều nhỏ nhặt thường nhật.',
    contextEn: 'A relaxed daily catch-up between friends talking about their day, mood, and plans.',
    category: 'daily',
    starterPromptEn: 'Hey! Good to see you today. How has your day been going so far?',
  },
  {
    id: 'morning-coffee',
    titleVi: 'Gọi đồ ở quán cà phê',
    titleEn: 'At the Coffee Shop',
    contextVi: 'Gọi đồ uống yêu thích, hỏi về món mới và trò chuyện ngắn với nhân viên hoặc bạn bè.',
    contextEn: 'Ordering coffee, customizing a drink, and making friendly small talk at a cafe.',
    category: 'daily',
    starterPromptEn: 'Morning! What can I get started for you today? We just got a fresh batch of cold brew.',
  },
  {
    id: 'office-small-talk',
    titleVi: 'Trò chuyện nơi công sở',
    titleEn: 'Office Small Talk',
    contextVi: 'Nói chuyện với đồng nghiệp ở phòng nghỉ, hỏi thăm tiến độ dự án và ăn trưa.',
    contextEn: 'Casual conversation with a friendly coworker during a coffee break about work and lunch.',
    category: 'work',
    starterPromptEn: 'Hey, grabbing a quick break too? How is that project you were working on coming along?',
  },
  {
    id: 'airport-hotel',
    titleVi: 'Nhận phòng khách sạn & Du lịch',
    titleEn: 'Hotel Check-in',
    contextVi: 'Làm thủ tục nhận phòng, hỏi giờ ăn sáng, mật khẩu Wi-Fi và gợi ý chỗ đi chơi.',
    contextEn: 'Checking into a hotel, asking about amenities, and getting local recommendations.',
    category: 'travel',
    starterPromptEn: 'Welcome! Do you have a reservation with us, or are you looking to book a room for tonight?',
  },
];

interface RandomTopicSeed {
  titleVi: string;
  titleEn: string;
  category: DailyScenario['category'];
}

const HIDDEN_RANDOM_TOPICS: readonly RandomTopicSeed[] = [
  { titleVi: 'Kế hoạch cuối tuần', titleEn: 'Weekend Plans', category: 'social' },
  { titleVi: 'Đi siêu thị & Nấu ăn', titleEn: 'Groceries and Cooking Dinner', category: 'daily' },
  { titleVi: 'Đổi trả món đồ bị lỗi ở cửa hàng', titleEn: 'Returning a Faulty Product', category: 'daily' },
  { titleVi: 'Chuyến bay bị trễ ở sân bay', titleEn: 'Dealing with a Delayed Flight', category: 'travel' },
  { titleVi: 'Hỏi chủ nhà sửa ống nước bị rò rỉ', titleEn: 'Asking the Landlord About Repairs', category: 'daily' },
  { titleVi: 'Đặt lịch cắt tóc vào cuối tuần', titleEn: 'Booking a Haircut Appointment', category: 'daily' },
  { titleVi: 'Chia tiền bữa tối cùng nhóm bạn', titleEn: 'Splitting the Restaurant Bill', category: 'social' },
  { titleVi: 'Cuộc họp online bị lag mạng', titleEn: 'Handling a Laggy Video Call', category: 'work' },
  { titleVi: 'Đi khám răng hoặc mua thuốc ở hiệu thuốc', titleEn: 'Visiting a Pharmacy for Cold Medicine', category: 'daily' },
  { titleVi: 'Nhờ đồng nghiệp hỗ trợ đổi ca làm', titleEn: 'Asking a Coworker to Swap Shifts', category: 'work' },
  { titleVi: 'Tìm đường khi app bản đồ bị lỗi', titleEn: 'Asking for Directions on the Street', category: 'travel' },
  { titleVi: 'Báo thất lạc hành lý tại sân bay', titleEn: 'Reporting Missing Luggage at the Airport', category: 'travel' },
  { titleVi: 'Xin gia hạn deadline dự án với khách hàng', titleEn: 'Negotiating a Project Deadline', category: 'work' },
  { titleVi: 'Phàn nàn nhẹ nhàng vì giao nhầm món ăn', titleEn: 'Polite Complaint About a Wrong Food Delivery', category: 'daily' },
  { titleVi: 'Rủ bạn đi xem phim tối thứ Sáu', titleEn: 'Inviting a Friend to the Cinema', category: 'social' },
  { titleVi: 'Thương lượng giá tại chợ địa phương', titleEn: 'Bargaining at a Local Market', category: 'travel' },
  { titleVi: 'Nhắc hàng xóm giảm âm lượng nhạc buổi tối', titleEn: 'Talking to a Noisy Neighbor', category: 'social' },
  { titleVi: 'Hỏi huấn luyện viên cách tập ở phòng gym', titleEn: 'Asking a Gym Trainer for Advice', category: 'daily' },
  { titleVi: 'Giải thích lý do đi làm muộn vì kẹt xe', titleEn: 'Explaining Being Late to Work', category: 'work' },
  { titleVi: 'Chọn quà sinh nhật cho bạn thân', titleEn: 'Choosing a Birthday Gift for a Friend', category: 'social' },
  { titleVi: 'Hủy gói đăng ký dịch vụ hằng tháng', titleEn: 'Canceling a Monthly Subscription', category: 'daily' },
  { titleVi: 'Nhờ bạn trông giúp thú cưng hoặc tưới cây', titleEn: 'Asking a Friend to Water Plants While Traveling', category: 'social' },
  { titleVi: 'Kiểm tra món đồ để quên trên xe taxi', titleEn: 'Finding a Lost Phone in a Taxi', category: 'travel' },
  { titleVi: 'Góp ý nhẹ nhàng cho bản nháp email của đồng nghiệp', titleEn: 'Giving Feedback on a Draft Email', category: 'work' },
];

let lastRandomTopicIndex = -1;

export function createRandomScenario(): DailyScenario {
  if (HIDDEN_RANDOM_TOPICS.length === 0) {
    return {
      ...DAILY_SCENARIOS[0],
      id: `random-${Date.now()}`,
      starterPromptEn: '',
    };
  }

  let idx = Math.floor(Math.random() * HIDDEN_RANDOM_TOPICS.length);
  if (HIDDEN_RANDOM_TOPICS.length > 1 && idx === lastRandomTopicIndex) {
    idx =
      (idx + 1 + Math.floor(Math.random() * (HIDDEN_RANDOM_TOPICS.length - 1))) %
      HIDDEN_RANDOM_TOPICS.length;
  }
  lastRandomTopicIndex = idx;

  const picked = HIDDEN_RANDOM_TOPICS[idx];
  return {
    id: `random-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titleVi: picked.titleVi,
    titleEn: picked.titleEn,
    contextVi: `Tình huống thực tế: ${picked.titleVi}.`,
    contextEn: `Natural real-life English conversation about: ${picked.titleEn}.`,
    category: picked.category,
    starterPromptEn: '',
  };
}

export const LEVEL_LABELS: Record<LevelId, { labelVi: string; descVi: string }> = {
  A1: {
    labelVi: 'Mới bắt đầu (A1)',
    descVi: 'Câu rất ngắn, từ vựng siêu cơ bản và quen thuộc mỗi ngày.',
  },
  A2: {
    labelVi: 'Cơ bản (A2)',
    descVi: 'Câu ngắn, từ vựng quen thuộc, tốc độ chậm vừa phải.',
  },
  B1: {
    labelVi: 'Trung cấp (B1)',
    descVi: 'Giao tiếp tự nhiên hằng ngày, giải thích lỗi ngữ pháp rõ ràng.',
  },
  B2: {
    labelVi: 'Tự nhiên (B2)',
    descVi: 'Thêm thành ngữ bản xứ, ngữ điệu tự nhiên như bạn thân.',
  },
};
