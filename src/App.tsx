import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  ClipboardCheck,
  Languages,
  LayoutGrid,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Mic,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuthView } from './components/AuthView';
import { CorrectionCard } from './components/CorrectionCard';
import { LearnHub } from './components/LearnHub';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PhrasebookView } from './components/PhrasebookView';
import { GroupPickerSheet } from './components/GroupPickerSheet';
import { PlacementTest } from './components/PlacementTest';
import { ProgressSection } from './components/ProgressSection';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecordingBar } from './components/RecordingBar';
import { SaveToast, SaveToastState } from './components/SaveToast';
import { TranslationPracticeView } from './components/TranslationPracticeView';
import { TutorAvatar } from './components/TutorAvatar';
import { VoiceWaveButton } from './components/VoiceWaveButton';
import { useAuth } from './context/AuthContext';
import {
  InteractiveEnglishText,
  WordLookupProvider,
} from './context/WordLookupContext';
import { enqueueItemEnrichment, kickPendingEnrichment } from './data/enrichment';
import {
  applyReviewResult,
  getGroupsForItem,
  getItemKind,
  getMasteredProgress,
  isTextSavedInStore,
  loadNotebookStore,
  removeItemsFromStore,
  restoreItemsToStore,
  runClassificationSelfCheck,
  saveItemToStore,
  setItemGroupsAndSpice,
  subscribeNotebookStore,
  toSavedPhrases,
  undoSaveItem,
  updateItemMeaningManual,
} from './data/store';
import { useScrollLock } from './hooks/useScrollLock';
import { DAILY_SCENARIOS, LEVEL_LABELS, TUTORS } from './data/scenarios';
import {
  ChatMessage,
  CorrectionMode,
  DailyScenario,
  GroupId,
  LevelId,
  NotebookSource,
  NotebookStoreData,
  PhraseKind,
  SavedPhrase,
  SessionRecap,
  TutorId,
} from './types';
import {
  blobToBase64,
  pickSupportedAudioMimeType,
  playWavBase64,
  speakWithBrowserFallback,
  stopCurrentAudio,
} from './utils/audio';
import { NotebookImportRow } from './utils/notebookExcel';
import { isCommentaryMeaning } from './utils/phraseClassifier';
import {
  ProgressData,
  loadProgress,
  recordAssessmentProgress,
  recordChatTurnProgress,
  recordTranslationCorrectProgress,
} from './utils/progress';
import { loadUserPrefs, updateUserPrefs } from './utils/userPrefs';

type ActiveTab = 'settings' | 'scenarios' | 'chat' | 'translate' | 'phrasebook';

const STORAGE_KEY_HISTORY = 'lingomate_conversation_history_v1';
const STORAGE_KEY_DEFAULT_LEVEL = 'lingomate_default_level_v1';
const MAX_TOPIC_HISTORY = 10;
const MAX_PRACTICE_PER_TOPIC = 3;

export interface ConversationHistoryItem {
  id: string;
  scenarioId: string;
  scenarioTitleVi: string;
  scenarioTitleEn: string;
  scenarioContextVi?: string;
  scenarioContextEn?: string;
  isPractice?: boolean;
  practiceTopic?: string;
  summaryTitleVi?: string;
  targetWords?: { phraseEn: string; meaningVi: string }[];
  tutorId: TutorId;
  level: LevelId;
  timestamp: number;
  messages: ChatMessage[];
}

function isPracticeHistoryItem(item: ConversationHistoryItem): boolean {
  return Boolean(item.isPractice || item.scenarioId.startsWith('vocab-chat-'));
}

function resolvePracticeTopic(item: ConversationHistoryItem): string {
  if (item.practiceTopic && item.practiceTopic.trim()) {
    return item.practiceTopic.trim();
  }
  const strippedVi = item.scenarioTitleVi.replace(/^Practice:\s*/i, '').trim();
  if (strippedVi && strippedVi !== item.scenarioTitleVi) {
    return strippedVi;
  }
  if (item.scenarioTitleEn && item.scenarioTitleEn.trim()) {
    return item.scenarioTitleEn.trim();
  }
  return 'Chủ đề khác';
}

function normalizeConversationHistory(
  items: ConversationHistoryItem[]
): ConversationHistoryItem[] {
  const sorted = [...items].sort((a, b) => b.timestamp - a.timestamp);
  const seenIds = new Set<string>();
  const topicItems: ConversationHistoryItem[] = [];
  const practiceItems: ConversationHistoryItem[] = [];
  const practiceCountByTopic = new Map<string, number>();

  for (const rawItem of sorted) {
    if (!rawItem || !rawItem.id || seenIds.has(rawItem.id)) continue;
    seenIds.add(rawItem.id);

    if (isPracticeHistoryItem(rawItem)) {
      const topicName = resolvePracticeTopic(rawItem);
      const count = practiceCountByTopic.get(topicName) ?? 0;
      if (count < MAX_PRACTICE_PER_TOPIC) {
        practiceCountByTopic.set(topicName, count + 1);
        practiceItems.push({
          ...rawItem,
          isPractice: true,
          practiceTopic: topicName,
        });
      }
    } else if (topicItems.length < MAX_TOPIC_HISTORY) {
      topicItems.push(rawItem);
    }
  }

  return [...topicItems, ...practiceItems].sort((a, b) => b.timestamp - a.timestamp);
}

function createInitialAssistantMessage(scenario: DailyScenario): ChatMessage {
  const starter =
    scenario.starterPromptEn ||
    'Hey! Good to see you today. How has your day been going so far?';

  const starterMap: Record<
    string,
    {
      vi: string;
      suggestions: { en: string; vi: string }[];
      keyPhrase: { phraseEn: string; meaningVi: string; exampleEn: string };
    }
  > = {
    'free-daily-chat': {
      vi: 'Chào bạn! Rất vui được gặp bạn hôm nay. Ngày hôm nay của bạn trôi qua thế nào rồi?',
      suggestions: [
        {
          en: 'Pretty good, thanks! I just finished my work and feeling a bit tired.',
          vi: 'Khá ổn, cảm ơn bạn! Mình vừa làm xong việc và hơi mệt một chút.',
        },
        {
          en: 'Today was super busy, I had two meetings in the morning.',
          vi: 'Hôm nay bận lắm luôn, sáng nay mình có hai cuộc họp liền.',
        },
      ],
      keyPhrase: {
        phraseEn: 'How has your day been going so far?',
        meaningVi: 'Ngày hôm nay của bạn đến giờ thế nào rồi?',
        exampleEn: 'Hey! How has your day been going so far?',
      },
    },
    'morning-coffee': {
      vi: 'Chào buổi sáng! Hôm nay bạn muốn gọi món gì nào? Quán mình vừa có mẻ cà phê ủ lạnh mới đấy.',
      suggestions: [
        {
          en: 'Can I get an iced latte with less sugar, please?',
          vi: 'Cho mình một ly latte đá ít đường nhé.',
        },
        {
          en: 'Ooh, a cold brew sounds great! Is it very strong?',
          vi: 'Ồ, cold brew nghe hấp dẫn đấy! Vị nó có đậm quá không?',
        },
      ],
      keyPhrase: {
        phraseEn: 'What can I get started for you?',
        meaningVi: 'Mình có thể chuẩn bị món gì cho bạn trước nào?',
        exampleEn: 'Morning! What can I get started for you today?',
      },
    },
    'weekend-plans': {
      vi: 'Mình háo hức tới cuối tuần lắm rồi! Thứ Bảy hay Chủ Nhật này bạn có dự định gì vui chưa?',
      suggestions: [
        {
          en: 'Not really, I probably just stay home and catch up on sleep.',
          vi: 'Chưa có gì nhiều, chắc mình ở nhà ngủ bù thôi.',
        },
        {
          en: 'I am thinking about trying a new restaurant with my friends.',
          vi: 'Mình đang tính đi thử một quán ăn mới với mấy người bạn.',
        },
      ],
      keyPhrase: {
        phraseEn: 'have anything lined up',
        meaningVi: 'có kế hoạch / lịch trình gì được sắp xếp sẵn',
        exampleEn: 'Do you have anything fun lined up for Sunday?',
      },
    },
    'office-small-talk': {
      vi: 'Chào bạn, cũng tranh thủ nghỉ giải lao à? Dự án bạn đang làm dạo này tiến triển sao rồi?',
      suggestions: [
        {
          en: 'It is going pretty smoothly, though we still have a tight deadline.',
          vi: 'Mọi thứ khá suôn sẻ, dù tụi mình vẫn đang chạy deadline hơi gấp.',
        },
        {
          en: 'A bit stressful, honestly! What are you having for lunch today?',
          vi: 'Thật lòng thì hơi căng một chút! Hôm nay bạn ăn trưa món gì thế?',
        },
      ],
      keyPhrase: {
        phraseEn: 'coming along',
        meaningVi: 'tiến triển, diễn ra (công việc, dự án)',
        exampleEn: 'How is that new project coming along?',
      },
    },
    'grocery-cooking': {
      vi: 'Mình đang nghĩ xem tối nay nấu món gì đây. Khi bận rộn thì món tủ bạn hay nấu nhất là gì?',
      suggestions: [
        {
          en: 'Usually I just stir-fry some vegetables with chicken and rice.',
          vi: 'Thường thì mình hay xào ít rau với thịt gà ăn cùng cơm thôi.',
        },
        {
          en: 'When I am too tired to cook, I just make quick noodles with an egg.',
          vi: 'Lúc mệt quá ngại nấu thì mình hay nấu mì nhanh với quả trứng.',
        },
      ],
      keyPhrase: {
        phraseEn: 'go-to meal',
        meaningVi: 'món ăn quen thuộc / lựa chọn hàng đầu khi cần nhanh gọn',
        exampleEn: 'Pasta with garlic and olive oil is my go-to meal.',
      },
    },
    'airport-hotel': {
      vi: 'Chào mừng quý khách! Bạn đã đặt phòng trước với bên mình chưa, hay muốn đặt phòng cho tối nay?',
      suggestions: [
        {
          en: 'Hi, I have a reservation under the name Minh for two nights.',
          vi: 'Chào bạn, mình có đặt phòng trước dưới tên Minh cho hai đêm.',
        },
        {
          en: 'Yes, I booked online yesterday. Could I check in a little early?',
          vi: 'Vâng, hôm qua mình đặt online rồi. Mình có thể nhận phòng sớm một chút được không?',
        },
      ],
      keyPhrase: {
        phraseEn: 'have a reservation under the name...',
        meaningVi: 'có đặt chỗ / đặt phòng dưới tên...',
        exampleEn: 'I have a reservation under the name Nguyen.',
      },
    },
  };

  const info = starterMap[scenario.id] ?? {
    vi: 'Chào bạn! Hôm nay bạn thế nào?',
    suggestions: [
      {
        en: 'I am doing great today, excited to practice English with you!',
        vi: 'Hôm nay mình thấy rất ổn, rất háo hức luyện tiếng Anh cùng bạn!',
      },
    ],
    keyPhrase: {
      phraseEn: 'How has your day been?',
      meaningVi: 'Ngày hôm nay của bạn thế nào?',
      exampleEn: 'How has your day been so far?',
    },
  };

  return {
    id: `assistant-init-${Date.now()}`,
    role: 'assistant',
    textEn: starter,
    textViHint: info.vi,
    timestamp: Date.now(),
    keyPhrase: info.keyPhrase,
    suggestedReplies: info.suggestions,
  };
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const { user, updateProfile, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [initialPrefs] = useState(() => loadUserPrefs());
  const [tutorId, setTutorId] = useState<TutorId>(initialPrefs.tutorId);
  const [defaultLevel, setDefaultLevel] = useState<LevelId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DEFAULT_LEVEL);
      if (saved === 'A1' || saved === 'A2' || saved === 'B1' || saved === 'B2') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'B1';
  });
  const [chatLevel, setChatLevel] = useState<LevelId>(defaultLevel);
  const [translateLevel, setTranslateLevel] = useState<LevelId>(defaultLevel);
  const [grammarLevel, setGrammarLevel] = useState<LevelId>(defaultLevel);
  const [correctionMode, setCorrectionMode] = useState<CorrectionMode>(initialPrefs.correctionMode);
  const [scenario, setScenario] = useState<DailyScenario>(DAILY_SCENARIOS[0]);

  const handleSelectTutor = (id: TutorId) => {
    setTutorId(id);
    updateUserPrefs({ tutorId: id });
  };

  const handleSelectCorrectionMode = (mode: CorrectionMode) => {
    setCorrectionMode(mode);
    updateUserPrefs({ correctionMode: mode });
  };

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const handleChangeDefaultLevel = (nextLevel: LevelId) => {
    setDefaultLevel(nextLevel);
    setChatLevel(nextLevel);
    setTranslateLevel(nextLevel);
    setGrammarLevel(nextLevel);
    try {
      localStorage.setItem(STORAGE_KEY_DEFAULT_LEVEL, nextLevel);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveProfileName = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setIsSavingProfile(true);
    const res = await updateProfile(profileNameInput);
    setIsSavingProfile(false);
    if (res.error) {
      setProfileError(res.error);
      return;
    }
    setIsEditingProfile(false);
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createInitialAssistantMessage(DAILY_SCENARIOS[0]),
  ]);

  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [autoSpeak, setAutoSpeak] = useState<boolean>(initialPrefs.autoSpeak);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.85 | 1.0>(initialPrefs.playbackSpeed);

  const handleToggleAutoSpeak = () => {
    const next = !autoSpeak;
    setAutoSpeak(next);
    updateUserPrefs({ autoSpeak: next });
  };

  const handleSelectPlaybackSpeed = (speed: 0.85 | 1.0) => {
    setPlaybackSpeed(speed);
    updateUserPrefs({ playbackSpeed: speed });
  };
  const [showAllHints, setShowAllHints] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [audioCache, setAudioCache] = useState<Record<string, string>>({});
  const [showMobileSheet, setShowMobileSheet] = useState(false);
  const [suggestionsCollapsed, setSuggestionsCollapsed] = useState(false);

  const [showRecapModal, setShowRecapModal] = useState(false);
  const [isRecapping, setIsRecapping] = useState(false);
  const [recapData, setRecapData] = useState<SessionRecap | null>(null);
  const [recapError, setRecapError] = useState<string | null>(null);

  const [notebookStore, setNotebookStore] = useState<NotebookStoreData>(() =>
    loadNotebookStore()
  );
  const savedPhrases = toSavedPhrases(notebookStore);
  const [saveToast, setSaveToast] = useState<SaveToastState | null>(null);
  const [editingGroupItemId, setEditingGroupItemId] = useState<string | null>(null);

  const [conversationHistory, setConversationHistory] = useState<ConversationHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      return raw ? normalizeConversationHistory(JSON.parse(raw) as ConversationHistoryItem[]) : [];
    } catch {
      return [];
    }
  });
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState<'topics' | 'practice'>('topics');
  const [progress, setProgress] = useState<ProgressData>(() => loadProgress());
  const [showPlacementTest, setShowPlacementTest] = useState(false);
  useScrollLock(
    showMobileSheet ||
      showRecapModal ||
      showHistoryModal ||
      showAuthModal ||
      showPlacementTest
  );
  const [activePracticeWords, setActivePracticeWords] = useState<
    { phraseEn: string; meaningVi: string }[]
  >([]);
  const [sessionPracticeTopic, setSessionPracticeTopic] = useState<string>('');
  const [sessionSummaryTitleVi, setSessionSummaryTitleVi] = useState<string>('');
  const activeSessionIdRef = useRef<string>(`conv-init-${Date.now()}`);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatStreamRef = useRef<HTMLDivElement | null>(null);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const chatDragRef = useRef({
    isDown: false,
    startY: 0,
    scrollTop: 0,
    moved: false,
  });
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const mobileDockRef = useRef<HTMLElement | null>(null);
  const mobileSheetDragRef = useRef({
    isDown: false,
    startY: 0,
    scrollTop: 0,
    moved: false,
  });

  useEffect(() => {
    const shell = appShellRef.current;
    const dock = mobileDockRef.current;
    if (!shell || !dock) return;

    // Chiều cao cần chừa cho thanh menu dưới. Lấy giá trị lớn hơn giữa hai cách đo để
    // tránh thanh menu đè lên khung chat khi iPhone mở app từ icon màn hình chính
    // (lúc đó innerHeight và 100dvh có thể lệch nhau ở thời điểm vừa mở).
    const updateDockHeight = () => {
      const dockRect = dock.getBoundingClientRect();
      const shellRect = shell.getBoundingClientRect();
      if (dockRect.height <= 0) return;
      const byShell = shellRect.height > 0 ? shellRect.bottom - dockRect.top : 0;
      const byWindow = window.innerHeight > 0 ? window.innerHeight - dockRect.top : 0;
      const reserve = Math.max(0, Math.ceil(Math.max(byShell, byWindow)));
      shell.style.setProperty('--dock-h', `${reserve}px`);
    };

    updateDockHeight();
    const raf = window.requestAnimationFrame(updateDockHeight);
    const timers = [60, 250, 800, 2000].map((ms) => window.setTimeout(updateDockHeight, ms));
    const onVisible = () => {
      if (document.visibilityState === 'visible') updateDockHeight();
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateDockHeight);
      observer.observe(dock);
      observer.observe(shell);
    }
    window.addEventListener('resize', updateDockHeight);
    window.addEventListener('orientationchange', updateDockHeight);
    window.addEventListener('pageshow', updateDockHeight);
    document.addEventListener('visibilitychange', onVisible);
    void document.fonts?.ready.then(updateDockHeight);

    return () => {
      window.cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      observer?.disconnect();
      window.removeEventListener('resize', updateDockHeight);
      window.removeEventListener('orientationchange', updateDockHeight);
      window.removeEventListener('pageshow', updateDockHeight);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const currentTutor = TUTORS.find((t) => t.id === tutorId) ?? TUTORS[0];

  useEffect(() => {
    (window as unknown as Record<string, unknown>).applyReviewResult = applyReviewResult;
    (window as unknown as Record<string, unknown>).getItemKind = getItemKind;
    (window as unknown as Record<string, unknown>).runClassificationSelfCheck =
      runClassificationSelfCheck;
    if (import.meta.env.DEV) {
      runClassificationSelfCheck();
    }
    return subscribeNotebookStore((nextStore) => {
      setNotebookStore(nextStore);
    });
  }, []);

  useEffect(() => {
    const startTimer = window.setTimeout(() => {
      void kickPendingEnrichment(3);
    }, 600);
    const handleOnline = () => {
      void kickPendingEnrichment(3);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.clearTimeout(startTimer);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!saveToast || editingGroupItemId) return;
    const duration = saveToast.variant === 'duplicate' ? 3000 : 6000;
    const timer = window.setTimeout(() => {
      setSaveToast((curr) => (curr?.id === saveToast.id ? null : curr));
    }, duration);
    return () => window.clearTimeout(timer);
  }, [saveToast, editingGroupItemId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(conversationHistory));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversationHistory]);

  const isCurrentScenarioPractice = scenario.id.startsWith('vocab-chat-');

  useEffect(() => {
    const persistedMessages = messages.filter(
      (m) =>
        m.sendStatus !== 'failed' &&
        m.sendStatus !== 'sending' &&
        m.sendStatus !== 'retrying'
    );
    const shouldSave = isCurrentScenarioPractice
      ? persistedMessages.length >= 1
      : persistedMessages.length > 1;
    if (!shouldSave) return;

    const sessionId = activeSessionIdRef.current;
    const item: ConversationHistoryItem = {
      id: sessionId,
      scenarioId: scenario.id,
      scenarioTitleVi: scenario.titleVi,
      scenarioTitleEn: scenario.titleEn,
      scenarioContextVi: scenario.contextVi,
      scenarioContextEn: scenario.contextEn,
      isPractice: isCurrentScenarioPractice,
      practiceTopic: isCurrentScenarioPractice
        ? sessionPracticeTopic || scenario.titleEn || 'Chủ đề khác'
        : undefined,
      summaryTitleVi: sessionSummaryTitleVi.trim() || undefined,
      targetWords: isCurrentScenarioPractice ? activePracticeWords : undefined,
      tutorId,
      level: chatLevel,
      timestamp: Date.now(),
      messages: persistedMessages,
    };

    setConversationHistory((prev) => {
      const others = prev.filter((p) => p.id !== sessionId);
      return normalizeConversationHistory([item, ...others]);
    });
  }, [
    messages,
    scenario,
    isCurrentScenarioPractice,
    sessionPracticeTopic,
    sessionSummaryTitleVi,
    activePracticeWords,
    tutorId,
    chatLevel,
  ]);

  const archiveCurrentChat = () => {
    const persistedMessages = messages.filter(
      (m) =>
        m.sendStatus !== 'failed' &&
        m.sendStatus !== 'sending' &&
        m.sendStatus !== 'retrying'
    );
    const shouldSave = isCurrentScenarioPractice
      ? persistedMessages.length >= 1
      : persistedMessages.length > 1;
    if (!shouldSave) return;

    const sessionId = activeSessionIdRef.current;
    const item: ConversationHistoryItem = {
      id: sessionId,
      scenarioId: scenario.id,
      scenarioTitleVi: scenario.titleVi,
      scenarioTitleEn: scenario.titleEn,
      scenarioContextVi: scenario.contextVi,
      scenarioContextEn: scenario.contextEn,
      isPractice: isCurrentScenarioPractice,
      practiceTopic: isCurrentScenarioPractice
        ? sessionPracticeTopic || scenario.titleEn || 'Chủ đề khác'
        : undefined,
      summaryTitleVi: sessionSummaryTitleVi.trim() || undefined,
      targetWords: isCurrentScenarioPractice ? activePracticeWords : undefined,
      tutorId,
      level: chatLevel,
      timestamp: Date.now(),
      messages: persistedMessages,
    };
    setConversationHistory((prev) => {
      const others = prev.filter((p) => p.id !== sessionId);
      return normalizeConversationHistory([item, ...others]);
    });
  };

  const restoreConversation = (item: ConversationHistoryItem) => {
    archiveCurrentChat();
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    setIsSending(false);
    stopCurrentAudio();
    setPlayingId(null);
    setErrorMsg(null);
    const foundScenario = DAILY_SCENARIOS.find((s) => s.id === item.scenarioId);
    const targetScenario: DailyScenario = foundScenario ?? {
      id: item.scenarioId,
      titleVi: item.scenarioTitleVi,
      titleEn: item.scenarioTitleEn,
      contextVi: item.scenarioContextVi || item.scenarioTitleVi,
      contextEn: item.scenarioContextEn || item.scenarioTitleEn,
      category: 'work',
      starterPromptEn: '',
    };
    activeSessionIdRef.current = item.id;
    setActivePracticeWords(item.targetWords ?? []);
    setSessionPracticeTopic(isPracticeHistoryItem(item) ? resolvePracticeTopic(item) : '');
    setSessionSummaryTitleVi(item.summaryTitleVi ?? '');
    setScenario(targetScenario);
    setTutorId(item.tutorId);
    setChatLevel(item.level);
    setMessages(item.messages);
    setShowHistoryModal(false);
    setActiveTab('chat');
  };

  const deleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConversationHistory((prev) => prev.filter((item) => item.id !== id));
  };

  useEffect(() => {
    if (activeTab !== 'chat') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = chatStreamRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: 'smooth',
        });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTab, messages, isSending, isTranscribing]);

  useEffect(() => {
    return () => {
      chatAbortControllerRef.current?.abort();
      stopCurrentAudio();
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const userTurns = messages.filter((m) => m.role === 'user');

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '44px';
    if (!inputText) return;
    const borderHeight = el.offsetHeight - el.clientHeight;
    const neededHeight = el.scrollHeight + borderHeight;
    el.style.height = `${Math.min(72, Math.max(44, neededHeight))}px`;
  }, [inputText, activeTab, isRecording]);

  const savedVocabCount = notebookStore.items.filter(
    (item) => getItemKind(item) === 'vocab'
  ).length;
  const savedSentenceCount = notebookStore.items.filter(
    (item) => getItemKind(item) === 'sentence'
  ).length;
  const { masteredCount, totalCount: totalNotebookCount } =
    getMasteredProgress(notebookStore);

  const latestAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');

  const isPhraseSaved = (phraseEn: string) => isTextSavedInStore(phraseEn);

  const repairingMeaningIdsRef = useRef<Set<string>>(new Set());

  const ensureSentenceMeaning = async (id: string, phraseEn: string) => {
    const cleanEn = phraseEn.trim();
    if (!cleanEn || repairingMeaningIdsRef.current.has(id)) return;
    repairingMeaningIdsRef.current.add(id);

    let succeeded = false;
    try {
      const res = await fetch('/api/translate-meaning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sentenceEn: cleanEn }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const nextMeaning =
        typeof data.meaningVi === 'string' ? data.meaningVi.trim() : '';
      if (nextMeaning && !isCommentaryMeaning(nextMeaning, cleanEn)) {
        succeeded = true;
        updateItemMeaningManual(id, nextMeaning);
      }
    } catch {
      // Ignore transient lookup errors
    } finally {
      if (!succeeded) {
        repairingMeaningIdsRef.current.delete(id);
      }
    }
  };

  const handleSavePhrase = (
    phraseEn: string,
    meaningVi: string,
    _originalWrong = '',
    noteVi = '',
    scenarioTitleVi?: string,
    meta?: {
      kind?: PhraseKind;
      pos?: string;
      topicCategory?: string;
      source?: NotebookSource;
      contextSentence?: string;
    }
  ) => {
    const cleanText = phraseEn.trim();
    if (!cleanText) return;

    const result = saveItemToStore({
      text: cleanText,
      meaningVi,
      contextSentence: meta?.contextSentence || scenarioTitleVi || scenario.titleVi,
      source: meta?.source || 'chat',
      posHint: meta?.pos,
      nuanceHint: noteVi,
      scenarioTitleVi: scenarioTitleVi || scenario.titleVi,
      legacyTopicCategory: meta?.topicCategory,
    });

    if (result.status === 'duplicate') {
      setSaveToast({
        id: `toast-${Date.now()}`,
        variant: 'duplicate',
        itemText: cleanText,
        groups: result.groups.map((g) => g.group),
        isSpice: result.existingItem.is_spice,
      });
      return;
    }

    setSaveToast({
      id: `toast-${Date.now()}`,
      variant: 'saved',
      itemId: result.item.id,
      itemText: result.item.text,
      groups: result.groups.map((g) => g.group),
      isSpice: result.item.is_spice,
    });

    if (result.item.enrich_status === 'pending') {
      void enqueueItemEnrichment(result.item.id);
    }
  };

  const handleRemoveItems = (ids: string[]) => {
    const snapshot = removeItemsFromStore(ids);
    if (snapshot.items.length === 0) return;

    if (editingGroupItemId && ids.includes(editingGroupItemId)) {
      setEditingGroupItemId(null);
    }

    setSaveToast({
      id: `toast-del-${Date.now()}`,
      variant: 'deleted',
      itemText:
        snapshot.items.length === 1
          ? snapshot.items[0].text
          : `${snapshot.items.length} mục`,
      groups: [],
      isSpice: false,
      deletedSnapshot: snapshot,
    });
  };

  const handleRemovePhrase = (id: string) => {
    handleRemoveItems([id]);
  };

  const handleImportNotebookRows = (rows: NotebookImportRow[]) => {
    if (rows.length === 0) return;
    let importedCount = 0;
    let hasPending = false;

    for (const row of rows) {
      const result = saveItemToStore({
        text: row.text,
        meaningVi: row.meaningVi,
        contextSentence: row.exampleEn,
        source: 'manual',
        posHint: row.pos,
        preserveEmptyPos: true,
        nuanceHint: row.noteVi,
        pronunciation: row.pronunciation,
        exampleEn: row.exampleEn,
        derivatives: row.derivatives,
        similarWords: row.similarWords,
        synonymsText: row.synonymsText,
        antonyms: row.antonyms,
        starred: row.starred,
        imageUrl: row.imageUrl,
        createdAt: row.createdAt,
      });

      if (result.status === 'saved') {
        importedCount += 1;
        if (result.item.enrich_status === 'pending') {
          hasPending = true;
        }
      }
    }

    if (hasPending) {
      void kickPendingEnrichment(5);
    }

    if (importedCount > 0) {
      setSaveToast({
        id: `toast-import-${Date.now()}`,
        variant: 'imported',
        itemText: '',
        groups: [],
        isSpice: false,
        importedCount,
      });
    }
  };

  const handleOpenRecap = async () => {
    setShowRecapModal(true);
    if (recapData && recapData.totalUserTurns === userTurns.length) return;

    setIsRecapping(true);
    setRecapError(null);

    try {
      const res = await fetch('/api/chat/recap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: messages.map((m) => ({ role: m.role, textEn: m.textEn })),
          scenarioTitle: scenario.titleVi,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tạo tóm tắt buổi học.');
      }
      setRecapData(data as SessionRecap);
    } catch (err) {
      setRecapError(
        err instanceof Error ? err.message : 'Lỗi kết nối khi tóm tắt hội thoại.'
      );
    } finally {
      setIsRecapping(false);
    }
  };

  const playSpeech = async (id: string, text: string, speedOverride?: number) => {
    if (!text.trim()) return;
    if (playingId === id) {
      stopCurrentAudio();
      setPlayingId(null);
      return;
    }

    const cacheKey = `${currentTutor.voiceName}:${text.trim()}`;
    const rate = speedOverride ?? playbackSpeed;

    try {
      setErrorMsg(null);
      let base64 = audioCache[cacheKey];
      if (!base64) {
        setLoadingAudioId(id);
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: text.trim(),
            voiceName: currentTutor.voiceName,
            style: currentTutor.accentStyle,
          }),
        });
        const data = await res.json();
        setLoadingAudioId(null);
        if (!res.ok || !data.audioBase64) {
          if (
            data.code === 'RESOURCE_EXHAUSTED' ||
            data.code === 'TTS_EMPTY' ||
            res.status >= 500
          ) {
            setPlayingId(id);
            const started = speakWithBrowserFallback(text.trim(), rate, () => {
              setPlayingId((curr) => (curr === id ? null : curr));
            });
            if (started) return;
            setPlayingId(null);
          }
          setErrorMsg(data.error || 'Không phát được âm thanh lúc này.');
          return;
        }
        base64 = data.audioBase64 as string;
        setAudioCache((prev) => ({ ...prev, [cacheKey]: base64 }));
      }

      setPlayingId(id);
      await playWavBase64(base64, rate, () => {
        setPlayingId((curr) => (curr === id ? null : curr));
      });
    } catch {
      setLoadingAudioId(null);
      setPlayingId(id);
      const started = speakWithBrowserFallback(text.trim(), rate, () => {
        setPlayingId((curr) => (curr === id ? null : curr));
      });
      if (!started) {
        setPlayingId(null);
      }
    }
  };

  const startConversationForScenario = async (targetScenario: DailyScenario) => {
    archiveCurrentChat();
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    setIsSending(false);
    stopCurrentAudio();
    setPlayingId(null);
    setErrorMsg(null);
    activeSessionIdRef.current = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setActivePracticeWords([]);
    setSessionPracticeTopic('');
    setSessionSummaryTitleVi('');
    setScenario(targetScenario);
    setActiveTab('chat');
    setRevealedHints({});
    setShowMobileSheet(false);

    // Câu mở đầu viết sẵn được viết ở mức B1. Với A1, A2, B2 nhờ AI mở đầu đúng cấp độ.
    if (targetScenario.starterPromptEn && chatLevel === 'B1') {
      setMessages([createInitialAssistantMessage(targetScenario)]);
      return;
    }

    setMessages([]);
    setIsSending(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isStart: true,
          scenarioTitleEn: targetScenario.titleEn,
          scenarioContextEn: targetScenario.contextEn,
          level: chatLevel,
          tutorName: currentTutor.name,
          tutorStyle: currentTutor.accentStyle,
          correctionMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Không khởi tạo được cuộc trò chuyện.');
        setMessages([createInitialAssistantMessage(targetScenario.starterPromptEn ? targetScenario : DAILY_SCENARIOS[0])]);
        return;
      }

      const firstMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        textEn: data.replyEn,
        textViHint: data.replyViHint,
        timestamp: Date.now(),
        keyPhrase: data.keyPhrase,
        suggestedReplies: data.suggestedReplies,
      };
      setMessages([firstMsg]);
      if (autoSpeak && data.replyEn) {
        void playSpeech(firstMsg.id, data.replyEn);
      }
    } catch {
      setErrorMsg('Không thể kết nối máy chủ để bắt đầu chủ đề mới.');
      setMessages([createInitialAssistantMessage(targetScenario.starterPromptEn ? targetScenario : DAILY_SCENARIOS[0])]);
    } finally {
      setIsSending(false);
    }
  };

  const startVocabDialogueChat = async (
    words: { phraseEn: string; meaningVi: string }[],
    topicCategory: string
  ) => {
    archiveCurrentChat();
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    setIsSending(false);
    stopCurrentAudio();
    setPlayingId(null);
    setErrorMsg(null);

    const sessionKey = `practice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const customScenario: DailyScenario = {
      id: `vocab-chat-${Date.now()}`,
      titleVi: `Practice: ${topicCategory}`,
      titleEn: `${topicCategory}`,
      contextVi: `Luyện phản xạ tình huống thực tế chủ đề ${topicCategory}`,
      contextEn: `Natural real-life situational conversation around the theme: ${topicCategory}`,
      category: 'work',
      starterPromptEn: '',
    };

    activeSessionIdRef.current = sessionKey;
    setActivePracticeWords(words);
    setSessionPracticeTopic(topicCategory.trim() || 'Chủ đề khác');
    setSessionSummaryTitleVi('');
    setScenario(customScenario);
    setActiveTab('chat');
    setRevealedHints({});
    setShowMobileSheet(false);
    setMessages([]);
    setIsSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isStart: true,
          isVocabPractice: true,
          targetWords: words,
          scenarioTitleEn: customScenario.titleEn,
          scenarioContextEn: customScenario.contextEn,
          level: chatLevel,
          tutorName: currentTutor.name,
          tutorStyle: currentTutor.accentStyle,
          correctionMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Không khởi tạo được cuộc trò chuyện từ vựng.');
        return;
      }

      const firstMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        textEn: data.replyEn,
        textViHint: data.replyViHint,
        timestamp: Date.now(),
        keyPhrase: data.keyPhrase?.phraseEn ? data.keyPhrase : undefined,
        suggestedReplies: [],
      };
      setMessages([firstMsg]);
      if (autoSpeak && data.replyEn) {
        void playSpeech(firstMsg.id, data.replyEn);
      }
    } catch {
      setErrorMsg('Không thể kết nối máy chủ để bắt đầu hội thoại từ vựng.');
    } finally {
      setIsSending(false);
    }
  };

  const startFreshAskConversation = () => {
    archiveCurrentChat();
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    setIsSending(false);
    stopCurrentAudio();
    setPlayingId(null);
    setErrorMsg(null);
    activeSessionIdRef.current = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setActivePracticeWords([]);
    setSessionPracticeTopic('');
    setSessionSummaryTitleVi('');

    const freshScenario: DailyScenario = {
      ...DAILY_SCENARIOS[0],
      id: 'free-daily-chat',
      titleVi: 'Hội thoại mới',
      titleEn: 'New Open Conversation',
      contextVi: 'Trò chuyện tự do và hỏi đáp cùng gia sư AI.',
      contextEn: 'Open-ended English conversation where the learner can ask anything they want.',
    };

    const firstMsg: ChatMessage = {
      id: `assistant-fresh-${Date.now()}`,
      role: 'assistant',
      textEn:
        "Hi! We're starting a brand-new conversation. Is there anything you'd like to ask me or talk about today?",
      textViHint:
        'Chào bạn! Chúng ta bắt đầu một cuộc trò chuyện hoàn toàn mới nhé. Hôm nay bạn có muốn hỏi mình điều gì hay muốn nói về chủ đề nào không?',
      timestamp: Date.now(),
      keyPhrase: {
        phraseEn: "Is there anything you'd like to ask?",
        meaningVi: 'Bạn có điều gì muốn hỏi không?',
        exampleEn: "Before we begin, is there anything you'd like to ask?",
      },
      suggestedReplies: [
        {
          en: 'Yes! How can I say something more naturally in English?',
          vi: 'Có! Làm sao để mình nói một câu tự nhiên hơn trong tiếng Anh?',
        },
        {
          en: "Not really, let's practice talking about daily life!",
          vi: 'Không ạ, mình cùng luyện nói về cuộc sống hằng ngày nhé!',
        },
      ],
    };

    setScenario(freshScenario);
    setActiveTab('chat');
    setRevealedHints({});
    setShowMobileSheet(false);
    setMessages([firstMsg]);
    if (autoSpeak) {
      void playSpeech(firstMsg.id, firstMsg.textEn);
    }
  };

  const executeChatRequest = async (
    targetMsgId: string,
    textToSend: string,
    historySnapshot: { role: 'user' | 'assistant'; textEn: string }[],
    priorSucceededUserCount: number
  ) => {
    const requestSessionId = activeSessionIdRef.current;
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);
    setIsSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          history: historySnapshot,
          userMessage: textToSend,
          scenarioTitleEn: scenario.titleEn,
          scenarioContextEn: scenario.contextEn,
          level: chatLevel,
          tutorName: currentTutor.name,
          tutorStyle: currentTutor.accentStyle,
          correctionMode,
          isVocabPractice: isCurrentScenarioPractice,
          targetWords: isCurrentScenarioPractice ? activePracticeWords : undefined,
        }),
      });

      const rawText = await res.text();
      if (!rawText || !rawText.trim()) {
        throw new Error('EMPTY_RESPONSE');
      }

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        throw new Error('INVALID_JSON');
      }

      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' && data.error ? data.error : 'HTTP_ERROR'
        );
      }

      const replyEn = typeof data.replyEn === 'string' ? data.replyEn.trim() : '';
      if (!replyEn) {
        throw new Error('MISSING_REPLY');
      }

      if (activeSessionIdRef.current !== requestSessionId) return;

      const assistantMsgId = `assistant-${Date.now()}`;
      const rawKeyPhrase = data.keyPhrase as ChatMessage['keyPhrase'] | undefined;
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        textEn: replyEn,
        textViHint: typeof data.replyViHint === 'string' ? data.replyViHint : undefined,
        timestamp: Date.now(),
        keyPhrase: rawKeyPhrase?.phraseEn ? rawKeyPhrase : undefined,
        suggestedReplies: Array.isArray(data.suggestedReplies)
          ? (data.suggestedReplies as ChatMessage['suggestedReplies'])?.slice(0, 2)
          : [],
      };

      const nextSummaryTitle =
        typeof data.sessionTitleVi === 'string' ? data.sessionTitleVi.trim() : '';
      if (nextSummaryTitle) {
        setSessionSummaryTitleVi(nextSummaryTitle);
      }

      setProgress((prev) =>
        recordChatTurnProgress(prev, {
          hasMistake: Boolean(data.hasMistake),
          sessionId: requestSessionId,
          isPractice: isCurrentScenarioPractice,
          sessionUserMessageCount: priorSucceededUserCount + 1,
        })
      );

      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === targetMsgId
            ? {
                ...m,
                sendStatus: undefined,
                correction: {
                  hasMistake: Boolean(data.hasMistake),
                  correctedSentence:
                    typeof data.correctedSentence === 'string' &&
                    data.correctedSentence
                      ? data.correctedSentence
                      : m.textEn,
                  naturalAlternative:
                    typeof data.naturalAlternative === 'string'
                      ? data.naturalAlternative
                      : '',
                  sentenceMeaningVi:
                    typeof data.sentenceMeaningVi === 'string'
                      ? data.sentenceMeaningVi.trim()
                      : '',
                  mistakeBreakdown: Array.isArray(data.mistakeBreakdown)
                    ? (data.mistakeBreakdown as NonNullable<
                        ChatMessage['correction']
                      >['mistakeBreakdown'])
                    : [],
                  encouragementVi:
                    typeof data.encouragementVi === 'string'
                      ? data.encouragementVi
                      : '',
                },
              }
            : m
        );

        const targetIndex = updated.findIndex((m) => m.id === targetMsgId);
        if (targetIndex >= 0 && targetIndex < updated.length - 1) {
          return [
            ...updated.slice(0, targetIndex + 1),
            assistantMsg,
            ...updated.slice(targetIndex + 1),
          ];
        }
        return [...updated, assistantMsg];
      });

      if (autoSpeak && replyEn) {
        void playSpeech(assistantMsgId, replyEn);
      }
    } catch {
      if (activeSessionIdRef.current !== requestSessionId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetMsgId ? { ...m, sendStatus: 'failed' } : m
        )
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (chatAbortControllerRef.current === controller) {
        chatAbortControllerRef.current = null;
      }
      if (activeSessionIdRef.current === requestSessionId) {
        setIsSending(false);
      }
    }
  };

  const sendMessageToTutor = async (rawText: string, viaVoice = false) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    stopCurrentAudio();
    setPlayingId(null);
    setErrorMsg(null);
    setInputText('');

    const userMsgId = `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pendingUserMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      textEn: trimmed,
      timestamp: Date.now(),
      viaVoice,
      sendStatus: 'sending',
    };

    const succeededMessages = messages.filter(
      (m) =>
        m.sendStatus !== 'failed' &&
        m.sendStatus !== 'sending' &&
        m.sendStatus !== 'retrying'
    );
    const historySnapshot = succeededMessages.map((m) => ({
      role: m.role,
      textEn: m.textEn,
    }));
    const priorSucceededUserCount = succeededMessages.filter(
      (m) => m.role === 'user'
    ).length;

    setMessages((prev) => [...prev, pendingUserMsg]);
    await executeChatRequest(
      userMsgId,
      trimmed,
      historySnapshot,
      priorSucceededUserCount
    );
  };

  const handleRetryMessage = async (failedMsgId: string) => {
    if (isSending) return;
    const targetIndex = messages.findIndex(
      (m) => m.id === failedMsgId && m.role === 'user'
    );
    if (targetIndex < 0) return;
    const targetMsg = messages[targetIndex];
    if (targetMsg.sendStatus === 'retrying') return;

    stopCurrentAudio();
    setPlayingId(null);

    const priorSucceeded = messages
      .slice(0, targetIndex)
      .filter(
        (m) =>
          m.sendStatus !== 'failed' &&
          m.sendStatus !== 'sending' &&
          m.sendStatus !== 'retrying'
      );
    const historySnapshot = priorSucceeded.map((m) => ({
      role: m.role,
      textEn: m.textEn,
    }));
    const priorSucceededUserCount = priorSucceeded.filter(
      (m) => m.role === 'user'
    ).length;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === failedMsgId ? { ...m, sendStatus: 'retrying' } : m
      )
    );

    await executeChatRequest(
      failedMsgId,
      targetMsg.textEn,
      historySnapshot,
      priorSucceededUserCount
    );
  };

  const startRecording = async () => {
    if (isRecording || isSending || isTranscribing) return;
    setErrorMsg(null);
    stopCurrentAudio();
    setPlayingId(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg(
        'Trình duyệt hiện tại không hỗ trợ ghi âm micro. Bạn có thể gõ trực tiếp câu trả lời.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      cancelRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (timerIntervalRef.current) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        if (cancelRecordingRef.current) {
          cancelRecordingRef.current = false;
          audioChunksRef.current = [];
          return;
        }

        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: actualMime });
        if (audioBlob.size < 800) {
          setErrorMsg('Âm thanh quá ngắn, bạn hãy giữ micro và nói lại một câu rõ hơn nhé.');
          return;
        }

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: actualMime }),
          });
          const data = await res.json();
          if (!res.ok) {
            setErrorMsg(data.error || 'Không nhận diện được giọng nói.');
            return;
          }
          const transcript = (data.transcript || '').trim();
          if (!transcript) {
            setErrorMsg('Mình chưa nghe rõ bạn nói gì. Bạn thử nói gần micro hơn hoặc gõ chữ nhé.');
            return;
          }
          setIsTranscribing(false);
          await sendMessageToTutor(transcript, true);
        } catch {
          setErrorMsg('Không gửi được đoạn ghi âm. Bạn thử lại hoặc gõ trực tiếp nhé.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        'Chưa được cấp quyền micro. Bạn hãy cho phép truy cập micro trên điện thoại/trình duyệt hoặc gõ trực tiếp.'
      );
    }
  };

  const stopRecording = () => {
    if (!isRecording || !mediaRecorderRef.current) return;
    cancelRecordingRef.current = false;
    setIsRecording(false);
    if (mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    if (!isRecording) return;
    cancelRecordingRef.current = true;
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
    setErrorMsg(null);
    audioChunksRef.current = [];
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors when canceling recording
      }
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  };

  const handleToggleHint = (msgId: string) => {
    setRevealedHints((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageToTutor(inputText, false);
  };

  const renderTutorAndLevelDeck = (isDefaultSync = false) => {
    const activeDeckLevel = isDefaultSync ? defaultLevel : chatLevel;
    const handleDeckLevelChange = isDefaultSync
      ? handleChangeDefaultLevel
      : setChatLevel;

    return (
      <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-[#E2E6F2] p-5 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[#19172E]">
            Người bạn AI &amp; Trình độ
          </h2>
          <button
            type="button"
            onClick={() => {
              setShowMobileSheet(false);
              setActiveTab('scenarios');
            }}
            className="px-3.5 py-1.5 rounded-full bg-white border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#F4F6FB] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        {/* Tutor Switcher */}
        <div className="grid grid-cols-1 gap-2.5">
          {TUTORS.map((tutor) => {
            const selected = tutor.id === tutorId;
            return (
              <button
                key={tutor.id}
                type="button"
                onClick={() => handleSelectTutor(tutor.id)}
                className={`flex items-center gap-3 p-3 rounded-2xl text-left transition-all cursor-pointer active:scale-[0.98] ${
                  selected
                    ? 'bg-[#EBE1FE] ring-2 ring-[#24114E]'
                    : 'bg-[#F4F6FB] hover:bg-[#ECEFF7]'
                }`}
              >
                <TutorAvatar
                  src={tutor.avatarUrl}
                  name={tutor.name}
                  sizeClass="w-11 h-11"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm">
                    <span className="font-display font-semibold text-[#19172E]">
                      {tutor.name}
                    </span>
                    <span className="text-[#8E92A8]" aria-hidden="true">·</span>
                    <span className="text-xs text-[#5E6178] truncate">
                      {tutor.roleVi}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5E6178] line-clamp-1">
                    {tutor.personalityVi}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Level Pill Selector */}
        <div className="space-y-2 pt-2 border-t border-[#E6EAF3]">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-medium text-[#5E6178]">
              {isDefaultSync ? 'Trình độ mặc định' : 'Trình độ hội thoại'}
            </span>
            {isDefaultSync && (
              <span className="text-[11px] font-medium text-[#24114E] bg-[#EBE1FE]/80 px-2.5 py-0.5 rounded-full">
                Đồng bộ toàn app
              </span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {(['A1', 'A2', 'B1', 'B2'] as const).map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => handleDeckLevelChange(lv)}
                className={`min-h-[30px] h-7 px-2.5 rounded-full text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.97] shadow-none ${
                  activeDeckLevel === lv
                    ? 'bg-[#FDE5D8] text-[#8A361A] font-semibold border border-[#FAD4C2] shadow-none'
                    : 'bg-[#F4F6FB] text-[#5E6178] hover:text-[#19172E]'
                }`}
              >
                {lv}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#6E7187] leading-relaxed">
            {LEVEL_LABELS[activeDeckLevel].descVi}
          </p>
        </div>

        {/* Correction Depth Pill Selector */}
      <div className="space-y-2 pt-2 border-t border-[#E6EAF3]">
        <span className="block text-xs font-medium text-[#5E6178]">
          Cách sửa lỗi khi nói
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSelectCorrectionMode('detailed')}
            className={`min-h-[40px] px-3 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.97] ${
              correctionMode === 'detailed'
                ? 'bg-[#24114E] text-white'
                : 'bg-[#F4F6FB] text-[#5E6178] hover:text-[#19172E]'
            }`}
          >
            Sửa chi tiết
          </button>
          <button
            type="button"
            onClick={() => handleSelectCorrectionMode('gentle')}
            className={`min-h-[40px] px-3 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.97] ${
              correctionMode === 'gentle'
                ? 'bg-[#24114E] text-white'
                : 'bg-[#F4F6FB] text-[#5E6178] hover:text-[#19172E]'
            }`}
          >
            Sửa nhẹ nhàng
          </button>
        </div>
      </div>
    </div>
    );
  };

  return (
    <WordLookupProvider
      playingId={playingId}
      loadingAudioId={loadingAudioId}
      onPlayAudio={(id, text) => void playSpeech(id, text)}
      isPhraseSaved={isPhraseSaved}
      onSavePhrase={handleSavePhrase}
      currentTopicLabel={scenario.titleVi}
    >
    <div
      ref={appShellRef}
      className="h-[100dvh] flex flex-col overflow-hidden text-[#19172E]"
    >
      <OfflineIndicator />

      {/* Desktop Top Bar (Tasklyn-inspired 3-zone header with Deep Indigo Pill Active State) */}
      <header className="hidden md:block shrink-0 z-30 bg-white/75 backdrop-blur-lg border-b border-white/80">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-[68px] flex items-center justify-between gap-3 lg:gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-[#19172E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/src/assets/images/regenerated_image_1796637518784.png"
              alt=""
              className="w-7 h-7 rounded-lg object-cover shrink-0"
            />
            <span>Toky</span>
          </button>

          <nav className="flex items-center gap-1 lg:gap-1.5 min-w-0">
            {(
              [
                { id: 'chat', label: 'Hội thoại' },
                { id: 'scenarios', label: 'Chủ đề' },
                { id: 'translate', label: 'Dịch câu' },
                {
                  id: 'phrasebook',
                  label:
                    savedPhrases.length > 0
                      ? `Sổ tay (${savedPhrases.length})`
                      : 'Sổ tay',
                },
                { id: 'settings', label: 'Cài đặt' },
              ] as const
            ).map((navItem) => {
              const active = activeTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  className={`px-2.5 lg:px-4 py-2 rounded-full text-xs lg:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] ${
                    active
                      ? 'bg-[#24114E] text-white shadow-[0_6px_16px_rgba(36,17,78,0.22)]'
                      : 'text-[#5E6178] hover:text-[#19172E]'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 lg:gap-2 ml-auto shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setShowPlacementTest(true)}
              aria-label="Kiểm tra trình độ"
              title="Kiểm tra trình độ"
              className="inline-flex items-center gap-1.5 h-9 lg:h-10 px-2.5 lg:px-3.5 rounded-full bg-[#EBE1FE]/80 border border-[#DFCEFD] text-[#24114E] text-xs font-medium hover:bg-[#EBE1FE] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">Test trình độ</span>
              <span className="lg:hidden">Test</span>
            </button>
            <button
              type="button"
              onClick={startFreshAskConversation}
              aria-label="Cuộc trò chuyện mới"
              title="Cuộc trò chuyện mới"
              className="inline-flex items-center gap-1.5 h-9 lg:h-10 px-2.5 lg:px-4 rounded-full bg-[#24114E] text-white text-xs font-medium shadow-[0_6px_16px_rgba(36,17,78,0.22)] hover:bg-[#311869] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Cuộc trò chuyện mới</span>
              <span className="xl:hidden">Mới</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              aria-label="Lịch sử hội thoại"
              title="Lịch sử hội thoại"
              className="w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer active:scale-[0.97] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-label={`Tài khoản ${user.fullName}`}
                title={user.fullName}
                className="inline-flex items-center gap-2 h-9 lg:h-10 pl-1.5 pr-2.5 lg:pr-3 rounded-full bg-white border border-[#E2E6F2] text-xs font-medium text-[#19172E] hover:bg-[#F4F6FB] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer max-w-[140px]"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    className="w-6 h-6 lg:w-7 lg:h-7 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-6 h-6 lg:w-7 lg:h-7 rounded-full bg-[#EBE1FE] text-[#24114E] font-display font-bold text-[11px] flex items-center justify-center shrink-0">
                    {user.fullName
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase())
                      .join('') || 'U'}
                  </span>
                )}
                <span className="hidden xl:inline truncate">{user.fullName}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="inline-flex items-center gap-1.5 h-9 lg:h-10 px-3 lg:px-3.5 rounded-full bg-white border border-[#E2E6F2] text-xs font-medium text-[#24114E] hover:bg-[#F4F6FB] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Top Bar (Compact 52px App Bar for Settings Tab) */}
      {activeTab === 'settings' && (
        <header className="md:hidden shrink-0 z-30 bg-white/80 backdrop-blur-lg border-b border-white/90 px-4 h-[52px] flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 min-w-0">
            <img
              src="/src/assets/images/regenerated_image_1796633091246.png"
              alt=""
              className="w-7 h-7 rounded-lg object-cover shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-[#19172E] truncate">
              Toky
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <PWAInstallButton />
          </div>
        </header>
      )}

      {/* Mobile Top Bar (Compact 52px App Bar for Chat Tab) */}
      {activeTab === 'chat' && (
        <header className="md:hidden shrink-0 z-30 bg-white/80 backdrop-blur-lg border-b border-white/90 px-4 h-[52px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowMobileSheet(true)}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <TutorAvatar
              src={currentTutor.avatarUrl}
              name={currentTutor.name}
              sizeClass="w-8 h-8"
            />
            <div className="text-left min-w-0">
              <div className="font-display text-sm font-semibold text-[#19172E] truncate">
                {currentTutor.name} · {chatLevel}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 ml-auto shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={startFreshAskConversation}
              aria-label="Cuộc trò chuyện mới"
              className="inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-[#FDE5D8] text-[#19172E] text-xs font-medium shadow-xs active:scale-[0.97] transition-transform whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#19172E]" />
              <span className="text-[#19172E]">Mới</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistoryModal(true)}
              aria-label="Lịch sử hội thoại"
              className="w-9 h-9 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer active:scale-[0.97]"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Main Content Area (bottom padded on mobile for Floating Bottom Dock) */}
      <main
        className={`flex-1 min-h-0 ${
          activeTab === 'chat'
            ? 'flex flex-col overflow-hidden p-3 pb-[calc(var(--dock-h,76px)+12px)] md:p-0 md:pb-6'
            : 'overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden pb-[calc(env(safe-area-inset-bottom)+88px)] md:pb-6'
        }`}
      >
        {activeTab === 'settings' ? (
          <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5">
            {/* Account Header */}
            <header className="rounded-3xl bg-white/85 backdrop-blur-md border border-[#E2E6F2] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3.5 min-w-0">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.fullName}
                      className="w-12 h-12 rounded-full object-cover border border-[#E2E6F2] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#EBE1FE] text-[#24114E] border border-[#DFCEFD] flex items-center justify-center font-display font-bold text-base shrink-0">
                      {user ? (
                        user.fullName
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase())
                          .join('') || 'U'
                      ) : (
                        <UserIcon className="w-5 h-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="font-display text-base sm:text-lg font-bold text-[#19172E] truncate">
                        {user ? user.fullName : 'Tài khoản học viên'}
                      </h1>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[11px] font-medium text-[#24114E]">
                        Mặc định: {defaultLevel}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E7187] truncate mt-0.5">
                      {user
                        ? user.email
                        : 'Đăng nhập để quản lý hồ sơ và lưu tiến trình học'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  {user ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileNameInput(user.fullName);
                          setProfileError(null);
                          setIsEditingProfile((v) => !v);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#19172E] hover:bg-[#EAEEF6] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#5E6178]" />
                        <span>Đổi tên</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingProfile(false);
                          void signOut();
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#FDE5D8]/70 border border-[#FAD4C2] text-xs font-medium text-[#7D311B] hover:bg-[#FDE5D8] active:scale-[0.97] transition-all cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Đăng xuất</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAuthModal(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] active:scale-[0.97] transition-all cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Đăng nhập / Đăng ký</span>
                    </button>
                  )}
                </div>
              </div>

              {user && isEditingProfile && (
                <form
                  onSubmit={(e) => void handleSaveProfileName(e)}
                  className="pt-3 border-t border-[#E6EAF3] space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={profileNameInput}
                      onChange={(e) => setProfileNameInput(e.target.value)}
                      placeholder="Nhập tên hiển thị mới..."
                      className="flex-1 h-9 min-w-0 rounded-full border border-[#E2E6F2] bg-[#F4F6FB] px-3.5 text-base sm:text-xs text-[#19172E] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED]"
                    />
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="inline-flex items-center gap-1 h-9 px-3.5 rounded-full bg-[#24114E] text-white text-xs font-medium hover:bg-[#311869] disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isSavingProfile ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Lưu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingProfile(false);
                        setProfileError(null);
                      }}
                      className="h-9 px-3 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-xs font-medium text-[#5E6178] hover:text-[#19172E] cursor-pointer shrink-0"
                    >
                      Hủy
                    </button>
                  </div>
                  {profileError && (
                    <p className="text-[11px] text-[#7D311B] px-1">{profileError}</p>
                  )}
                </form>
              )}
            </header>

            <div className="px-1">
              <h2 className="font-display text-lg font-bold text-[#19172E]">
                Cài đặt luyện nói
              </h2>
              <p className="text-xs text-[#6E7187] mt-0.5">
                Thay đổi trình độ tại đây sẽ đồng bộ mặc định sang Hội thoại, Dịch câu và Sổ tay
              </p>
            </div>

            {renderTutorAndLevelDeck(true)}

            <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-[#E2E6F2] p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#19172E]">
                Âm thanh &amp; Tốc độ đọc
              </h2>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#19172E]">
                    Tự động phát giọng nói AI
                  </p>
                  <p className="text-xs text-[#6E7187]">
                    Phát âm ngay khi gia sư gửi câu trả lời mới
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleAutoSpeak}
                  aria-pressed={autoSpeak}
                  className={`h-9 px-4 rounded-full text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    autoSpeak
                      ? 'bg-[#24114E] text-white'
                      : 'bg-[#F4F6FB] text-[#5E6178] border border-[#E2E6F2]'
                  }`}
                >
                  {autoSpeak ? 'Đang bật' : 'Đang tắt'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E6EAF3]">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#19172E]">
                    Tốc độ phát âm
                  </p>
                  <p className="text-xs text-[#6E7187]">
                    Chọn tốc độ nghe tự nhiên hoặc chậm rõ từng âm
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {([0.85, 1.0] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleSelectPlaybackSpeed(spd)}
                      className={`h-9 px-3.5 rounded-full text-xs font-mono tabular-nums font-medium transition-all whitespace-nowrap cursor-pointer ${
                        playbackSpeed === spd
                          ? 'bg-[#24114E] text-white'
                          : 'bg-[#F4F6FB] text-[#5E6178]'
                      }`}
                    >
                      {spd === 0.85 ? '0.85x' : '1.0x'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <ProgressSection
              currentLevel={defaultLevel}
              progress={progress}
              savedPhrasesCount={savedPhrases.length}
              savedVocabCount={savedVocabCount}
              savedSentenceCount={savedSentenceCount}
              masteredCount={masteredCount}
              totalNotebookCount={totalNotebookCount}
              onStartPlacementTest={() => setShowPlacementTest(true)}
            />
          </div>
        ) : activeTab === 'scenarios' ? (
          <LearnHub
            activeScenarioId={scenario.id}
            onSelectScenario={(s) => void startConversationForScenario(s)}
            grammarLevel={grammarLevel}
            onChangeGrammarLevel={setGrammarLevel}
            playingId={playingId}
            loadingAudioId={loadingAudioId}
            onPlayAudio={(id, text) => void playSpeech(id, text)}
          />
        ) : activeTab === 'phrasebook' ? (
          <PhrasebookView
            notebookStore={notebookStore}
            phrases={savedPhrases}
            playingPhraseId={playingId}
            loadingAudioId={loadingAudioId}
            onPlayPhrase={(id, text) => void playSpeech(id, text)}
            onRemovePhrase={handleRemovePhrase}
            onRemoveItems={handleRemoveItems}
            onSavePhrase={handleSavePhrase}
            onImportRows={handleImportNotebookRows}
            onGoToPractice={() => setActiveTab('chat')}
            onStartVocabDialogue={startVocabDialogueChat}
            onEnsureSentenceMeaning={(id, phraseEn) =>
              void ensureSentenceMeaning(id, phraseEn)
            }
            onEditItemGroups={(itemId) => setEditingGroupItemId(itemId)}
          />
        ) : activeTab === 'translate' ? (
          <TranslationPracticeView
            level={translateLevel}
            onChangeLevel={setTranslateLevel}
            playingId={playingId}
            loadingAudioId={loadingAudioId}
            onPlayAudio={(id, text) => void playSpeech(id, text)}
            isPhraseSaved={isPhraseSaved}
            onSavePhrase={handleSavePhrase}
            onTranslationEvaluated={(verdict) => {
              if (verdict === 'perfect' || verdict === 'accepted') {
                setProgress((prev) => recordTranslationCorrectProgress(prev));
              }
            }}
          />
        ) : (
          /* Conversation Stage (Mobile Full-Fit + Desktop 2-Zone Split) */
          <div className="w-full max-w-7xl mx-auto p-0 md:px-6 md:py-6 flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] gap-6">
            <section className="h-full flex-1 min-h-0 lg:col-span-8 lg:h-full rounded-3xl bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_12px_32px_rgba(36,17,78,0.05)] flex flex-col">
              {/* Stage Toolbar */}
              <div className="px-4 sm:px-6 py-3 border-b border-[#EAEEF6] rounded-t-3xl flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMobileSheet(true)}
                  className="flex lg:hidden items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <div className="hidden md:block">
                    <TutorAvatar
                      src={currentTutor.avatarUrl}
                      name={currentTutor.name}
                      sizeClass="w-10 h-10"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-display font-semibold text-[#19172E] truncate">
                      <span className="truncate">{scenario.titleVi}</span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#6E7187] truncate">
                      {currentTutor.name} · {LEVEL_LABELS[chatLevel].labelVi}
                    </p>
                  </div>
                </button>
                <div className="hidden lg:flex items-center gap-2.5 min-w-0">
                  <TutorAvatar
                    src={currentTutor.avatarUrl}
                    name={currentTutor.name}
                    sizeClass="w-10 h-10"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-display font-semibold text-[#19172E] truncate">
                      <span className="truncate">{scenario.titleVi}</span>
                    </div>
                    <p className="text-[11px] sm:text-xs text-[#6E7187] truncate">
                      {currentTutor.name} · {LEVEL_LABELS[chatLevel].labelVi}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleAutoSpeak}
                    aria-pressed={autoSpeak}
                    aria-label="Tự động phát giọng nói"
                    className={`h-9 px-3 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      autoSpeak
                        ? 'bg-[#24114E] border-[#24114E] text-white'
                        : 'bg-white border-[#E2E6F2] text-[#5E6178]'
                    }`}
                  >
                    {autoSpeak ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">Đọc tự động</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleOpenRecap()}
                    aria-label="Tóm tắt nội dung hội thoại"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#EBE1FE] text-[#24114E] text-xs font-medium hover:bg-[#DFCEFD] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#9E77ED]" />
                    <span>Tóm tắt</span>
                  </button>
                </div>
              </div>

              {/* Conversation Stream */}
              <div
                ref={chatStreamRef}
                onMouseDown={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest('button, p, span, [data-word-token="true"]')) return;
                  const el = chatStreamRef.current;
                  if (!el) return;
                  chatDragRef.current = {
                    isDown: true,
                    startY: e.pageY - el.offsetTop,
                    scrollTop: el.scrollTop,
                    moved: false,
                  };
                }}
                onMouseMove={(e) => {
                  const el = chatStreamRef.current;
                  const state = chatDragRef.current;
                  if (!el || !state.isDown) return;
                  const y = e.pageY - el.offsetTop;
                  const walk = y - state.startY;
                  if (Math.abs(walk) > 4) state.moved = true;
                  if (state.moved) {
                    e.preventDefault();
                    el.scrollTop = state.scrollTop - walk;
                  }
                }}
                onMouseUp={() => {
                  chatDragRef.current.isDown = false;
                }}
                onMouseLeave={() => {
                  chatDragRef.current.isDown = false;
                }}
                className="flex-1 w-full min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-3.5 sm:px-6 py-3.5 space-y-3.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              >
                {messages.map((msg, msgIdx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex flex-col items-end">
                        {/* Lilac Outgoing Bubble matching Messenger compact scale */}
                        <div className="max-w-[78%] sm:max-w-[68%] rounded-2xl rounded-br-sm bg-[#EBE1FE] text-[#1E1B3A] px-3.5 py-2 text-[13.5px] leading-snug shadow-[0_2px_8px_rgba(158,119,237,0.1)]">
                          <p className="select-text">{msg.textEn}</p>
                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#6E7187]">
                            <span>{msg.viaVoice ? 'Giọng nói' : 'Tin nhắn'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(msg.timestamp).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        {(msg.sendStatus === 'failed' ||
                          msg.sendStatus === 'retrying') && (
                          <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[11px] text-[#B44332]">
                            <span>Chưa gửi được</span>
                            <button
                              type="button"
                              onClick={() => void handleRetryMessage(msg.id)}
                              disabled={msg.sendStatus === 'retrying' || isSending}
                              aria-label="Gửi lại tin nhắn"
                              title="Gửi lại"
                              className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#FDE5D8]/80 border border-[#FAD4C2] text-[#9E4730] hover:bg-[#FDE5D8] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            >
                              {msg.sendStatus === 'retrying' ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RotateCw className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        )}

                        {msg.correction && (
                          <CorrectionCard
                            originalUserText={msg.textEn}
                            correction={msg.correction}
                            isPlayingAudio={playingId === `corr-${msg.id}`}
                            isSaved={isPhraseSaved(msg.correction.correctedSentence)}
                            isPhraseSaved={isPhraseSaved}
                            onPlayCorrected={(text) =>
                              void playSpeech(`corr-${msg.id}`, text)
                            }
                            onSavePhrase={handleSavePhrase}
                          />
                        )}
                      </div>
                    );
                  }

                  const hintOpen = showAllHints || Boolean(revealedHints[msg.id]);
                  const isPlayingThis = playingId === msg.id;
                  const isLoadingThis = loadingAudioId === msg.id;

                  return (
                    <div key={msg.id} className="flex items-start gap-2 max-w-[85%] sm:max-w-[72%]">
                      <TutorAvatar
                        src={currentTutor.avatarUrl}
                        name={currentTutor.name}
                        sizeClass="w-7 h-7 mt-0.5"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="rounded-2xl rounded-bl-sm bg-[#F4F6FB] border border-[#E5E9F3] px-3.5 py-2.5 text-[#19172E] flex flex-col justify-between">
                          <div>
                            <p className="text-[13.5px] leading-snug">
                              <InteractiveEnglishText text={msg.textEn} />
                            </p>

                            {hintOpen && msg.textViHint && (
                              <p className="mt-2 pt-2 border-t border-[#E2E6F2] text-xs text-[#5E6178] leading-snug">
                                {msg.textViHint}
                              </p>
                            )}
                          </div>

                          {/* Audio & Translate pinned neatly along the bottom edge */}
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <VoiceWaveButton
                              isPlaying={isPlayingThis}
                              isLoading={isLoadingThis}
                              label="Nghe"
                              onClick={() => void playSpeech(msg.id, msg.textEn)}
                            />

                            {msg.textViHint && !showAllHints && (
                              <button
                                type="button"
                                onClick={() => handleToggleHint(msg.id)}
                                aria-label={hintOpen ? 'Ẩn dịch' : 'Dịch nghĩa'}
                                title={hintOpen ? 'Ẩn dịch' : 'Dịch nghĩa'}
                                className="ml-auto w-9 h-9 rounded-full bg-white border border-[#E2E6F2] text-[#24114E] hover:bg-[#EAEEF6] flex items-center justify-center active:scale-[0.97] transition-all shrink-0 cursor-pointer"
                              >
                                <Languages className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {msg.keyPhrase && msg.keyPhrase.phraseEn && (() => {
                          const keyPhraseSaved = isPhraseSaved(msg.keyPhrase.phraseEn);
                          return (
                            <div className="rounded-xl bg-[#CEE4FA]/45 border border-[#CEE4FA] px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                              <div className="min-w-0">
                                <span className="text-[#5E6178]">Cụm hay: </span>
                                <span className="font-semibold text-[#19172E]">
                                  <InteractiveEnglishText text={msg.keyPhrase.phraseEn} />
                                </span>
                                <span className="mx-1 text-[#8E92A8]" aria-hidden="true">·</span>
                                <span className="text-[#3C3A52]">{msg.keyPhrase.meaningVi}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSavePhrase(
                                    msg.keyPhrase!.phraseEn,
                                    msg.keyPhrase!.meaningVi,
                                    '',
                                    msg.keyPhrase!.exampleEn,
                                    scenario.titleVi,
                                    {
                                      source: 'chat',
                                      contextSentence: msg.keyPhrase!.exampleEn || msg.textEn,
                                    }
                                  )
                                }
                                aria-label={keyPhraseSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                                aria-pressed={keyPhraseSaved}
                                title={keyPhraseSaved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                  keyPhraseSaved
                                    ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                                    : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                                }`}
                              >
                                <Bookmark
                                  className={`w-3.5 h-3.5 transition-transform ${
                                    keyPhraseSaved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}

                {isTranscribing && (
                  <div className="flex justify-end">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#EBE1FE] px-4 py-2 text-xs font-medium text-[#24114E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nghe giọng nói của bạn...</span>
                    </div>
                  </div>
                )}

                {isSending && (
                  <div className="flex items-center gap-2.5">
                    <TutorAvatar
                      src={currentTutor.avatarUrl}
                      name={currentTutor.name}
                      sizeClass="w-8 h-8"
                    />
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] px-4 py-2.5 text-xs text-[#5E6178]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#24114E]" />
                      <span>{currentTutor.name} đang phản hồi...</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {errorMsg && (
                <div className="mx-3.5 sm:mx-6 mb-2 rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-[#7D311B]">
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    className="font-semibold text-[#24114E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Thumb-Zone Composer Dock */}
              <div className="p-3 sm:px-5 sm:py-3.5 border-t border-[#EAEEF6] bg-white/70 rounded-b-3xl space-y-2 shrink-0">
                {latestAssistantMsg?.suggestedReplies &&
                  latestAssistantMsg.suggestedReplies.length > 0 &&
                  !isSending &&
                  !isRecording && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <span className="text-[11px] font-medium text-[#5E6178] min-w-0 truncate">
                          {isCurrentScenarioPractice
                            ? 'Ý bạn vừa nói, thử nói lại bằng từ đã lưu:'
                            : 'Gợi ý trả lời nhanh'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSuggestionsCollapsed((v) => !v)}
                          aria-expanded={!suggestionsCollapsed}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-[#24114E] hover:bg-[#EBE1FE]/60 transition-colors shrink-0 cursor-pointer"
                        >
                          <span>Gợi ý</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              suggestionsCollapsed ? '-rotate-90' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {!suggestionsCollapsed && (
                        <div className="flex flex-col gap-1.5 max-h-[19dvh] sm:max-h-none overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                          {latestAssistantMsg.suggestedReplies.slice(0, 2).map((s, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setInputText(s.en);
                                inputRef.current?.focus();
                              }}
                              className="w-full text-left rounded-2xl border border-[#E2E6F2] bg-white/95 py-2 px-3 hover:border-[#9E77ED] active:scale-[0.99] transition-all cursor-pointer"
                            >
                              <p className="text-sm font-medium text-[#19172E] leading-snug line-clamp-2">
                                “{s.en}”
                              </p>
                              <p className="text-xs text-[#6E7187] leading-snug truncate mt-0.5">
                                {s.vi}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                <form onSubmit={handleSubmitForm} className="flex items-end gap-2.5 py-0.5">
                  {isRecording ? (
                    <RecordingBar
                      formattedTime={formatTimer(recordingSeconds)}
                      onCancel={cancelRecording}
                      onSend={stopRecording}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void startRecording()}
                        disabled={isSending || isTranscribing}
                        aria-label="Bấm để nói tiếng Anh"
                        className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[linear-gradient(180deg,#06040b_0%,#0f0720_58%,#220d48_100%)] border border-[#9d5cff] text-white shadow-[inset_0_-4px_10px_-2px_rgba(168,85,247,0.72),0_2px_8px_rgba(147,51,234,0.28)] hover:border-[#b785ff] active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Mic className="w-4.5 h-4.5 text-[#e9d5ff] fill-[#a855f7]/45 shrink-0" />
                      </button>

                      <textarea
                        ref={inputRef}
                        rows={1}
                        enterKeyHint="send"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => {
                          if (
                            e.nativeEvent.isComposing ||
                            e.nativeEvent.keyCode === 229
                          ) {
                            return;
                          }
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            if (
                              inputText.trim() &&
                              !isSending &&
                              !isRecording &&
                              !isTranscribing
                            ) {
                              void sendMessageToTutor(inputText, false);
                            }
                          }
                        }}
                        disabled={isTranscribing}
                        placeholder="Nhập câu tiếng Anh..."
                        style={{ height: '44px' }}
                        className="flex-1 min-w-0 min-h-[44px] max-h-[72px] resize-none overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden rounded-[22px] border border-[#E2E6F2] bg-[#F4F6FB] px-4 py-[11px] text-sm leading-[20px] text-[#19172E] placeholder:text-sm placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] disabled:opacity-60"
                      />

                      <button
                        type="submit"
                        disabled={!inputText.trim() || isSending || isTranscribing}
                        aria-label="Gửi tin nhắn"
                        className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[radial-gradient(circle_at_center,#fb923c_0%,#EE7D4D_65%,#c2410c_100%)] border border-[#fdba74] text-white shadow-[inset_0_-4px_10px_-1px_rgba(251,146,60,0.7),inset_0_2px_4px_rgba(255,255,255,0.45),0_2px_8px_rgba(238,125,77,0.3)] hover:bg-[radial-gradient(circle_at_center,#fdba74_0%,#EE7D4D_60%,#c2410c_100%)] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 cursor-pointer"
                      >
                        <ArrowUp className="w-5 h-5 text-white" />
                      </button>
                    </>
                  )}
                </form>
              </div>
            </section>

            {/* Desktop Right Deck */}
            <aside className="hidden lg:block lg:col-span-4 lg:h-full min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden space-y-4">
              {renderTutorAndLevelDeck()}

              <div className="rounded-3xl bg-white/85 backdrop-blur-md border border-[#E2E6F2] p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#5E6178]">
                    Tốc độ đọc giọng AI
                  </span>
                  <div className="flex items-center gap-1.5">
                    {([0.85, 1.0] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleSelectPlaybackSpeed(spd)}
                        className={`h-8 px-3 rounded-full text-xs font-mono tabular-nums font-medium transition-all cursor-pointer ${
                          playbackSpeed === spd
                            ? 'bg-[#24114E] text-white'
                            : 'bg-[#F4F6FB] text-[#5E6178] hover:text-[#19172E]'
                        }`}
                      >
                        {spd === 0.85 ? '0.85x' : '1.0x'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6EAF3] grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPlacementTest(true)}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full bg-[#EBE1FE] text-[#24114E] text-xs font-medium hover:bg-[#DFCEFD] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{progress.assessments.length > 0 ? 'Test lại' : 'Test trình độ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full bg-[#F4F6FB] border border-[#E2E6F2] text-[#19172E] text-xs font-medium hover:bg-[#EAEEF6] active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Settings className="w-3.5 h-3.5 shrink-0" />
                    <span>Cài đặt &amp; Tiến bộ</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Mobile Floating Segmented Dock (Setting -> Topics -> Chat -> Translate -> Bookcase) */}
      <nav
        ref={mobileDockRef}
        aria-label="Điều hướng chính"
        className="md:hidden fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[430px] z-40 pb-[env(safe-area-inset-bottom)] pointer-events-none"
      >
        <div className="pointer-events-auto w-full rounded-full bg-white/92 backdrop-blur-xl border border-white/95 shadow-[0_14px_34px_rgba(25,23,46,0.14),0_2px_8px_rgba(25,23,46,0.06)] px-2 py-1.5 grid grid-cols-[repeat(5,minmax(0,1fr))] items-center">
          {(
            [
              { id: 'settings', label: 'Setting', Icon: Settings },
              { id: 'scenarios', label: 'Topics', Icon: LayoutGrid },
              { id: 'chat', label: 'Chat', Icon: MessageCircle },
              { id: 'translate', label: 'Translate', Icon: Languages },
              { id: 'phrasebook', label: 'Bookcase', Icon: BookOpen },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;

            if (id === 'chat') {
              return (
                <div key={id} className="relative w-full h-[46px] flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-label={label}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-[60px] h-[44px] shrink-0 rounded-full bg-[linear-gradient(180deg,#06040b_0%,#0f0720_58%,#220d48_100%)] border text-white flex items-center justify-center overflow-hidden transition-[border-color,box-shadow] duration-150 cursor-pointer ${
                      active
                        ? 'border-[#b785ff] shadow-[inset_0_-4px_10px_-1px_rgba(192,132,252,0.85),inset_0_1.5px_1px_rgba(255,255,255,0.45)]'
                        : 'border-[#9d5cff] shadow-[inset_0_-3px_8px_-1px_rgba(168,85,247,0.7),inset_0_1px_1px_rgba(255,255,255,0.35)] hover:border-[#b785ff]'
                    }`}
                  >
                    <Icon
                      className="relative w-5 h-5 text-[#e9d5ff] fill-[#a855f7]/45 shrink-0"
                      strokeWidth={2}
                    />
                  </button>
                </div>
              );
            }

            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full h-[46px] min-w-0 px-0.5 rounded-full flex flex-col items-center justify-center gap-1 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'text-[#19172E]'
                    : 'text-[#767A90] hover:text-[#3E4156]'
                }`}
              >
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <Icon
                    className={`w-[18px] h-[18px] ${active ? 'text-[#19172E]' : ''}`}
                    strokeWidth={active ? 2.35 : 1.55}
                  />
                </span>
                <span
                  className={`h-3.5 w-full flex items-center justify-center text-center text-[11px] leading-none tracking-tight whitespace-nowrap ${
                    active ? 'font-semibold text-[#19172E]' : 'font-normal text-[#767A90]'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Settings Bottom Sheet */}
      {showMobileSheet && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-[#19172E]/40 backdrop-blur-xs overflow-hidden overscroll-none"
          onClick={() => setShowMobileSheet(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden rounded-t-3xl bg-[#F4F6FB] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-[#EAEEF6] space-y-2.5">
              <div className="w-10 h-1.5 bg-[#D4D8E8] rounded-full mx-auto" />
              <div className="flex items-center justify-between px-1">
                <span className="font-display text-base font-semibold text-[#19172E]">
                  Tùy chỉnh buổi luyện nói
                </span>
                <button
                  type="button"
                  onClick={() => setShowMobileSheet(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-full bg-white border border-[#E2E6F2] text-[#19172E] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div
              ref={mobileSheetRef}
              onMouseDown={(e) => {
                const target = e.target as HTMLElement;
                if (target.closest('button')) return;
                const el = mobileSheetRef.current;
                if (!el) return;
                mobileSheetDragRef.current = {
                  isDown: true,
                  startY: e.pageY - el.offsetTop,
                  scrollTop: el.scrollTop,
                  moved: false,
                };
              }}
              onMouseMove={(e) => {
                const el = mobileSheetRef.current;
                const state = mobileSheetDragRef.current;
                if (!el || !state.isDown) return;
                const y = e.pageY - el.offsetTop;
                const walk = y - state.startY;
                if (Math.abs(walk) > 4) state.moved = true;
                if (state.moved) {
                  e.preventDefault();
                  el.scrollTop = state.scrollTop - walk;
                }
              }}
              onMouseUp={() => {
                mobileSheetDragRef.current.isDown = false;
              }}
              onMouseLeave={() => {
                mobileSheetDragRef.current.isDown = false;
              }}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y select-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
            >
              {renderTutorAndLevelDeck()}
            </div>
          </div>
        </div>
      )}

      {/* Session Recap Modal */}
      {showRecapModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#19172E]/50 backdrop-blur-sm p-4 overflow-hidden overscroll-none"
          onClick={() => setShowRecapModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-6 pt-5 pb-3 border-b border-[#EAEEF6]">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#19172E]">
                    Tóm tắt buổi hội thoại (Session Recap)
                  </h3>
                  <p className="text-xs text-[#6E7187]">
                    {scenario.titleVi} · {currentTutor.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRecapModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-full bg-[#F4F6FB] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-6 py-4 space-y-5">
            {isRecapping ? (
              <div className="py-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#24114E] mx-auto" />
                <p className="text-sm text-[#5E6178]">
                  AI đang phân tích cuộc trò chuyện và tổng kết kiến thức cho bạn...
                </p>
              </div>
            ) : recapError ? (
              <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-4 py-3 text-xs text-[#7D311B] flex items-center justify-between gap-3">
                <span>{recapError}</span>
                <button
                  type="button"
                  onClick={() => void handleOpenRecap()}
                  className="font-semibold text-[#24114E] hover:underline cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : recapData ? (
              <div className="space-y-4 text-left">
                {/* Stats row */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#F4F6FB] p-3 text-center">
                    <p className="text-2xl font-bold font-mono tabular-nums text-[#24114E]">
                      {recapData.totalUserTurns}
                    </p>
                    <p className="text-xs text-[#6E7187]">Lượt bạn đã nói</p>
                  </div>
                  <div className="rounded-2xl bg-[#F4F6FB] p-3 text-center">
                    <p className="text-2xl font-bold font-mono tabular-nums text-[#24114E]">
                      {savedPhrases.length}
                    </p>
                    <p className="text-xs text-[#6E7187]">Cụm từ đã lưu</p>
                  </div>
                </div>

                {/* Summary */}
                <div className="rounded-2xl bg-[#EBE1FE]/45 border border-[#9E77ED]/30 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#24114E]">Đánh giá tổng quan</p>
                  <p className="text-xs sm:text-sm text-[#35334A] leading-relaxed">
                    {recapData.summaryVi}
                  </p>
                </div>

                {/* Key Vocabulary */}
                {recapData.keyVocabulary && recapData.keyVocabulary.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#19172E]">
                      Từ vựng & cụm từ nổi bật trong buổi
                    </p>
                    <div className="space-y-2">
                      {recapData.keyVocabulary.map((item, idx) => {
                        const saved = isPhraseSaved(item.phraseEn);
                        return (
                          <div
                            key={idx}
                            className="rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#19172E]">
                                {item.phraseEn}
                              </p>
                              <p className="text-xs text-[#6E7187]">{item.meaningVi}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleSavePhrase(
                                  item.phraseEn,
                                  item.meaningVi,
                                  '',
                                  '',
                                  scenario.titleVi,
                                  {
                                    kind: 'vocab',
                                    source: 'chat',
                                    contextSentence: scenario.titleEn,
                                  }
                                )
                              }
                              aria-label={saved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              aria-pressed={saved}
                              title={saved ? 'Bỏ lưu khỏi Sổ tay' : 'Lưu vào Sổ tay'}
                              className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all cursor-pointer active:scale-90 ${
                                saved
                                  ? 'bg-[#EBE1FE] border-[#9E77ED]/60 text-[#24114E]'
                                  : 'bg-white border-[#E2E6F2] text-[#767A90] hover:text-[#24114E] hover:border-[#9E77ED]/50'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 transition-transform ${
                                  saved ? 'fill-[#24114E] text-[#24114E] scale-105' : ''
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Grammar Highlights */}
                {recapData.grammarHighlights && recapData.grammarHighlights.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#19172E]">
                      Điểm ngữ pháp cần chú ý
                    </p>
                    <div className="divide-y divide-[#EAEEF6] rounded-2xl bg-[#F8F9FD] border border-[#E5E9F3] p-3.5">
                      {recapData.grammarHighlights.map((gh, idx) => (
                        <div key={idx} className="py-2.5 first:pt-0 last:pb-0 space-y-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="line-through text-[#9E4730] font-medium">
                              {gh.original}
                            </span>
                            <span className="text-[#8E92A8]" aria-hidden="true">→</span>
                            <span className="font-semibold text-[#115E3B]">
                              {gh.correction}
                            </span>
                          </div>
                          <p className="text-[#5E6178] leading-relaxed">{gh.explanationVi}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Encouragement */}
                {recapData.encouragementVi && (
                  <p className="text-xs text-center text-[#5E6178] italic pt-2">
                    “{recapData.encouragementVi}”
                  </p>
                )}
              </div>
            ) : null}
            </div>

            <div className="shrink-0 px-6 pb-5 pt-3 border-t border-[#EAEEF6] flex justify-end">
              <button
                type="button"
                onClick={() => setShowRecapModal(false)}
                className="w-full sm:w-auto h-11 px-6 rounded-full bg-[#24114E] text-white text-sm font-medium hover:bg-[#311869] cursor-pointer"
              >
                Tiếp tục luyện tập
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conversation History Modal */}
      {showHistoryModal && (() => {
        const topicHistory = conversationHistory
          .filter((item) => !isPracticeHistoryItem(item))
          .slice(0, MAX_TOPIC_HISTORY);
        const practiceHistory = conversationHistory.filter((item) =>
          isPracticeHistoryItem(item)
        );
        const practiceGrouped = (() => {
          const map = new Map<string, ConversationHistoryItem[]>();
          for (const item of practiceHistory) {
            const topicKey = resolvePracticeTopic(item);
            const list = map.get(topicKey) ?? [];
            if (list.length < MAX_PRACTICE_PER_TOPIC) {
              list.push(item);
              map.set(topicKey, list);
            }
          }
          return Array.from(map.entries());
        })();
        const visibleCount =
          historyTab === 'practice' ? practiceHistory.length : topicHistory.length;

        const renderHistoryCard = (item: ConversationHistoryItem, isPracticeCard: boolean) => {
          const dateStr = new Date(item.timestamp).toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          const userTurnCount = item.messages.filter((m) => m.role === 'user').length;
          const firstAiLine = item.messages.find((m) => m.role === 'assistant')?.textEn;
          const firstUserLine = item.messages.find((m) => m.role === 'user')?.textEn;

          const cardTitle = isPracticeCard
            ? item.summaryTitleVi?.trim() || firstAiLine || item.scenarioTitleVi
            : item.summaryTitleVi?.trim() ||
              (item.scenarioTitleVi && item.scenarioTitleVi !== 'Hội thoại mới'
                ? item.scenarioTitleVi
                : firstUserLine || item.scenarioTitleVi);

          return (
            <div
              key={item.id}
              onClick={() => restoreConversation(item)}
              className="group rounded-2xl bg-[#F8F9FD] hover:bg-[#EBE1FE]/40 border border-[#E5E9F3] hover:border-[#9E77ED] p-3.5 transition-all cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EBE1FE] text-[#24114E] text-[11px] font-semibold shrink-0">
                    {item.level}
                  </span>
                  <span className="font-display text-sm font-semibold text-[#19172E] truncate">
                    {cardTitle}
                  </span>
                </div>
                <p className="text-xs text-[#6E7187] truncate">
                  {!isPracticeCard &&
                  item.summaryTitleVi &&
                  item.scenarioTitleVi &&
                  item.scenarioTitleVi !== 'Hội thoại mới'
                    ? `${item.scenarioTitleVi} · `
                    : ''}
                  {userTurnCount} lượt bạn trả lời · {item.messages.length} tin nhắn · {dateStr}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => deleteHistoryItem(item.id, e)}
                  aria-label="Xóa lịch sử"
                  className="w-8 h-8 rounded-full bg-white border border-[#E2E6F2] text-[#8E92A8] hover:text-[#7D311B] hover:border-[#FAD4C2] flex items-center justify-center transition-all cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#19172E]/50 backdrop-blur-sm p-4 overflow-hidden overscroll-none"
            onClick={() => setShowHistoryModal(false)}
          >
            <div
              className="w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 px-6 pt-5 pb-3.5 space-y-3.5 border-b border-[#EAEEF6]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-[#EBE1FE] text-[#24114E] flex items-center justify-center">
                      <Menu className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[#19172E]">
                        Lịch sử hội thoại
                      </h3>
                      <p className="text-xs text-[#6E7187]">
                        Lưu tối đa {MAX_TOPIC_HISTORY} hội thoại theo chủ đề và {MAX_PRACTICE_PER_TOPIC} phiên mỗi chủ đề Practice
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHistoryModal(false)}
                    aria-label="Đóng"
                    className="w-9 h-9 rounded-full bg-[#F4F6FB] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Segmented Tabs: Theo chủ đề | Practice */}
                <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#F4F6FB] p-1">
                  <button
                    type="button"
                    onClick={() => setHistoryTab('topics')}
                    className={`h-9 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      historyTab === 'topics'
                        ? 'bg-[#24114E] text-white'
                        : 'text-[#5E6178] hover:text-[#19172E]'
                    }`}
                  >
                    <span>Theo chủ đề</span>
                    {topicHistory.length > 0 && (
                      <span className="text-[10px] opacity-80 font-mono">
                        ({topicHistory.length}/{MAX_TOPIC_HISTORY})
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryTab('practice')}
                    className={`h-9 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      historyTab === 'practice'
                        ? 'bg-[#24114E] text-white'
                        : 'text-[#5E6178] hover:text-[#19172E]'
                    }`}
                  >
                    <span>Practice</span>
                    {practiceHistory.length > 0 && (
                      <span className="text-[10px] opacity-80 font-mono">
                        ({practiceHistory.length})
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-6 py-4">
                {visibleCount === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-[#F4F6FB] text-[#8E92A8] flex items-center justify-center mx-auto">
                      <MessageCircle className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-medium text-[#19172E]">
                      {historyTab === 'practice'
                        ? 'Chưa có lịch sử Practice nào'
                        : 'Chưa có lịch sử hội thoại theo chủ đề'}
                    </p>
                    <p className="text-xs text-[#6E7187] max-w-xs mx-auto">
                      {historyTab === 'practice'
                        ? 'Hãy vào Sổ tay từ vựng và bấm "Tạo hội thoại chủ đề này" để bắt đầu phiên Practice thực tế cùng gia sư AI.'
                        : 'Khi bạn trò chuyện với gia sư AI theo các chủ đề, các phiên sẽ được lưu tại đây để bạn ôn tập bất cứ lúc nào.'}
                    </p>
                  </div>
                ) : historyTab === 'practice' ? (
                  <div className="space-y-4">
                    {practiceGrouped.map(([topicName, groupItems]) => (
                      <div
                        key={topicName}
                        className="rounded-2xl border border-[#EAEEF6] bg-white p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F1F3F9]">
                          <span className="font-display text-xs font-bold uppercase tracking-wide text-[#24114E]">
                            {topicName}
                          </span>
                          <span className="text-[11px] font-mono text-[#6E7187]">
                            {groupItems.length}/{MAX_PRACTICE_PER_TOPIC} gần nhất
                          </span>
                        </div>
                        <div className="space-y-2">
                          {groupItems.map((item) => renderHistoryCard(item, true))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {topicHistory.map((item) => renderHistoryCard(item, false))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* Account Auth Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#19172E]/50 backdrop-blur-sm p-4 overflow-hidden overscroll-none"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden rounded-3xl bg-white border border-[#E2E6F2] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between px-5 sm:px-6 pt-5 pb-3 border-b border-[#EAEEF6]">
              <div>
                <h3 className="font-display text-base font-bold text-[#19172E]">
                  Đăng nhập tài khoản Toky
                </h3>
                <p className="text-xs text-[#6E7187]">
                  Quản lý hồ sơ cá nhân và đồng bộ dữ liệu học tập
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-full bg-[#F4F6FB] text-[#19172E] hover:bg-[#EAEEF6] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden px-5 sm:px-6 py-4">
              <AuthView
                embedded
                onSuccess={() => setShowAuthModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      <PlacementTest
        isOpen={showPlacementTest}
        tutor={currentTutor}
        onClose={() => setShowPlacementTest(false)}
        onApplyDefaultLevel={handleChangeDefaultLevel}
        onAssessmentComplete={(assessment) =>
          setProgress((prev) => recordAssessmentProgress(prev, assessment))
        }
        onPlayPromptAudio={(id, text) => void playSpeech(id, text)}
      />

      <SaveToast
        toast={
          saveToast
            ? saveToast.variant === 'saved' && saveToast.itemId
              ? (() => {
                  const liveItem = notebookStore.items.find(
                    (i) => i.id === saveToast.itemId
                  );
                  if (!liveItem) return null;
                  const liveGroups = getGroupsForItem(
                    notebookStore,
                    liveItem.id
                  ).map((g) => g.group);
                  return {
                    ...saveToast,
                    groups: liveGroups.length > 0 ? liveGroups : saveToast.groups,
                    isSpice: liveItem.is_spice,
                  };
                })()
              : saveToast
            : null
        }
        onOpenGroupSheet={(itemId) => setEditingGroupItemId(itemId)}
        onUndo={(itemId) => {
          undoSaveItem(itemId);
          setSaveToast(null);
          if (editingGroupItemId === itemId) {
            setEditingGroupItemId(null);
          }
        }}
        onUndoDelete={(snapshot) => {
          restoreItemsToStore(snapshot);
          setSaveToast(null);
        }}
        onDismiss={() => setSaveToast(null)}
      />

      {(() => {
        const editingItem = editingGroupItemId
          ? notebookStore.items.find((i) => i.id === editingGroupItemId)
          : undefined;
        const editingGroups: GroupId[] = editingItem
          ? getGroupsForItem(notebookStore, editingItem.id).map((g) => g.group)
          : [];
        return (
          <GroupPickerSheet
            isOpen={Boolean(editingItem)}
            itemText={editingItem?.text || ''}
            selectedGroups={editingGroups}
            isSpice={Boolean(editingItem?.is_spice)}
            onChange={(nextGroups, nextSpice) => {
              if (!editingItem) return;
              setItemGroupsAndSpice(editingItem.id, nextGroups, nextSpice);
            }}
            onClose={() => setEditingGroupItemId(null)}
          />
        );
      })()}
    </div>
    </WordLookupProvider>
  );
}
