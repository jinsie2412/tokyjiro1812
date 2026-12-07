export const TRANSLATE_RECENT_STORAGE_KEY = 'lingomate_translate_recent_v1';
export const MAX_STORED_TRANSLATE_RECENT = 60;
export const MAX_SENT_TRANSLATE_RECENT = 40;

export function loadRecentTranslationHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRANSLATE_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim())
      .slice(-MAX_STORED_TRANSLATE_RECENT);
  } catch {
    return [];
  }
}

export function saveRecentTranslationEntries(
  existing: string[],
  newEntries: string[]
): string[] {
  const cleanedAdditions = newEntries
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (cleanedAdditions.length === 0) {
    return existing.slice(-MAX_STORED_TRANSLATE_RECENT);
  }

  let next = [...existing];
  for (const entry of cleanedAdditions) {
    next = next.filter((item) => item !== entry);
    next.push(entry);
  }
  next = next.slice(-MAX_STORED_TRANSLATE_RECENT);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(TRANSLATE_RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }

  return next;
}
