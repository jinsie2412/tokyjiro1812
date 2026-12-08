import { CorrectionMode, TutorId } from '../types';

export const STORAGE_KEY_PREFS = 'lingomate_prefs_v1';

export type PlaybackSpeed = 0.85 | 1.0;

export interface UserPrefs {
  tutorId: TutorId;
  correctionMode: CorrectionMode;
  autoSpeak: boolean;
  playbackSpeed: PlaybackSpeed;
}

const DEFAULT_PREFS: UserPrefs = {
  tutorId: 'maya',
  correctionMode: 'gentle',
  autoSpeak: true,
  playbackSpeed: 1.0,
};

export function loadUserPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    const tutorId: TutorId =
      parsed.tutorId === 'maya' || parsed.tutorId === 'leo'
        ? parsed.tutorId
        : DEFAULT_PREFS.tutorId;
    const correctionMode: CorrectionMode =
      parsed.correctionMode === 'gentle' || parsed.correctionMode === 'detailed'
        ? parsed.correctionMode
        : DEFAULT_PREFS.correctionMode;
    const autoSpeak: boolean =
      typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : DEFAULT_PREFS.autoSpeak;
    const playbackSpeed: PlaybackSpeed =
      parsed.playbackSpeed === 0.85 || parsed.playbackSpeed === 1.0
        ? parsed.playbackSpeed
        : DEFAULT_PREFS.playbackSpeed;
    return { tutorId, correctionMode, autoSpeak, playbackSpeed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveUserPrefs(prefs: UserPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Chỉ ghi các cài đặt mà người dùng vừa chủ động đổi trong tab Setting,
 * giữ nguyên phần còn lại đã lưu trước đó.
 */
export function updateUserPrefs(patch: Partial<UserPrefs>): void {
  saveUserPrefs({ ...loadUserPrefs(), ...patch });
}
