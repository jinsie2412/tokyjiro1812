import { NotebookItem } from '../types';
import {
  EnrichResponsePayload,
  applyEnrichmentSuccess,
  findCachedLexeme,
  getItemById,
  getPendingEnrichmentItems,
  loadNotebookStore,
} from './store';

export interface EnrichmentProgressState {
  active: boolean;
  done: number;
  total: number;
}

type EnrichOutcome = 'ok' | 'quota' | 'error';

const BATCH_SIZE = 5;
const BATCH_PAUSE_MS = 1000;
const QUOTA_RETRY_MS = 15000;

const inFlightIds = new Set<string>();
let batchTimer: number | null = null;
let isRunning = false;
let progressState: EnrichmentProgressState = {
  active: false,
  done: 0,
  total: 0,
};
const progressListeners = new Set<(state: EnrichmentProgressState) => void>();

function emitProgress(next: EnrichmentProgressState) {
  progressState = next;
  for (const listener of progressListeners) {
    try {
      listener(next);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function getEnrichmentProgress(): EnrichmentProgressState {
  return progressState;
}

export function subscribeEnrichmentProgress(
  listener: (state: EnrichmentProgressState) => void
): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function enrichSingleItem(item: NotebookItem): Promise<EnrichOutcome> {
  if (inFlightIds.has(item.id)) return 'ok';
  inFlightIds.add(item.id);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 16000);

  try {
    const store = loadNotebookStore();
    const cached = findCachedLexeme(
      store,
      item.text,
      item.meaning_vi,
      item.context_sentence
    );
    if (cached) {
      applyEnrichmentSuccess(item.id, {
        lemma: cached.lemma,
        sense_gloss: cached.sense_key.split('::')[1] || 'cached',
        pos: cached.pos,
        meaning_vi: cached.meaning_vi,
        nuance: cached.nuance,
        cefr: cached.cefr,
        example_en: cached.example_en,
        synonyms: cached.synonyms,
        collocations: cached.collocations,
        is_spice: cached.is_spice_default,
        groups:
          cached.groups_default && cached.groups_default.length > 0
            ? cached.groups_default
            : [{ group: 'daily_life', confidence: 0.6 }],
        chunk_pattern: cached.chunk_pattern || '',
        key_chunks: cached.key_chunks || [],
      });
      return 'ok';
    }

    const res = await fetch('/api/notebook/enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        text: item.text,
        kind: item.kind,
        contextSentence: item.context_sentence || item.example_en || '',
        meaningViHint: item.meaning_vi,
      }),
    });

    if (!res.ok) {
      let errCode = '';
      try {
        const errBody = (await res.json()) as { code?: string };
        errCode = errBody.code || '';
      } catch {
        // Ignore parse error
      }
      if (res.status === 429 || errCode === 'RESOURCE_EXHAUSTED') {
        return 'quota';
      }
      return 'error';
    }

    const data = (await res.json()) as EnrichResponsePayload;
    if (!data || typeof data !== 'object' || !Array.isArray(data.groups)) {
      return 'error';
    }

    applyEnrichmentSuccess(item.id, data);
    return 'ok';
  } catch {
    return 'error';
  } finally {
    window.clearTimeout(timeoutId);
    inFlightIds.delete(item.id);
  }
}

export async function kickPendingEnrichment(batchSize = BATCH_SIZE): Promise<void> {
  if (isRunning) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const allPending = getPendingEnrichmentItems(500);
  if (allPending.length === 0) {
    if (progressState.active) {
      emitProgress({ active: false, done: 0, total: 0 });
    }
    return;
  }

  isRunning = true;
  const effectiveBatchSize = Math.max(1, Math.min(BATCH_SIZE, batchSize));
  const totalCount = allPending.length;
  let processedCount = 0;
  let hitQuota = false;

  if (totalCount > 1) {
    emitProgress({ active: true, done: 0, total: totalCount });
  }

  try {
    for (let i = 0; i < allPending.length; i += effectiveBatchSize) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        break;
      }
      const chunk = allPending.slice(i, i + effectiveBatchSize);

      for (const pendingItem of chunk) {
        const fresh = getItemById(pendingItem.id);
        if (!fresh || fresh.enrich_status !== 'pending') {
          processedCount += 1;
          if (totalCount > 1) {
            emitProgress({ active: true, done: processedCount, total: totalCount });
          }
          continue;
        }

        const outcome = await enrichSingleItem(fresh);
        if (outcome === 'quota') {
          hitQuota = true;
          break;
        }

        processedCount += 1;
        if (totalCount > 1) {
          emitProgress({ active: true, done: processedCount, total: totalCount });
        }
      }

      if (hitQuota) break;

      if (i + effectiveBatchSize < allPending.length) {
        await sleep(BATCH_PAUSE_MS);
      }
    }
  } finally {
    isRunning = false;
    emitProgress({ active: false, done: 0, total: 0 });
  }

  if (hitQuota && getPendingEnrichmentItems(1).length > 0) {
    if (batchTimer) window.clearTimeout(batchTimer);
    batchTimer = window.setTimeout(() => {
      batchTimer = null;
      void kickPendingEnrichment(BATCH_SIZE);
    }, QUOTA_RETRY_MS);
  }
}

export async function enqueueItemEnrichment(itemId: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const target = getItemById(itemId);
  if (target && target.enrich_status === 'pending') {
    await enrichSingleItem(target);
  }
  void kickPendingEnrichment(BATCH_SIZE);
}
