import { CorrectionMode, TutorId } from '../types';

export const STORAGE_KEY_PREFS = 'lingomate_prefs_v1';

export interface UserPrefs {
  tutorId: TutorId;
  correctionMode: CorrectionMode;
}

const DEFAULT_PREFS: UserPrefs = {
  tutorId: 'maya',
  correctionMode: 'gentle',
};

export function loadUserPrefs(): UserPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFS);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;
    const tutorId: TutorId =
      parsed.tutorId === 'maya' || parsed.tutorId === 'leo'
        ? parsed.tutorId
        : DEFAULT_PREFS.tutorId;
    const correctionMode: CorrectionMode =
      parsed.correctionMode === 'gentle' || parsed.correctionMode === 'detailed'
        ? parsed.correctionMode
        : DEFAULT_PREFS.correctionMode;
    return { tutorId, correctionMode };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveUserPrefs(prefs: UserPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
