import { isSupabaseConfigured, supabase } from './supabase';

/**
 * Đồng bộ dữ liệu học (đang lưu trong localStorage) lên Supabase để dùng được
 * trên nhiều thiết bị với cùng một tài khoản.
 *
 * Cách hoạt động:
 * - Mỗi tài khoản có đúng 1 dòng trong bảng `user_data`, cột `data` là JSON dạng
 *   { "<khóa localStorage>": { v: "<giá trị>", t: <thời điểm sửa, ms> } }.
 * - Mỗi khi một khóa được đồng bộ bị đổi, ta ghi lại thời điểm sửa (t) trên máy này.
 * - Khi đồng bộ, với từng khóa: bản có t mới hơn thắng ("bản mới nhất thắng").
 * - Lần đầu tiên một thiết bị đăng nhập tài khoản này: dữ liệu trên đám mây thắng,
 *   dữ liệu cũ trên máy được lưu tạm vào khóa `lingomate_presync_backup_v1`.
 * - Khi dữ liệu từ đám mây được áp vào máy, trang sẽ tự tải lại một lần để giao
 *   diện đọc dữ liệu mới.
 */

export const SYNC_STORAGE_KEYS = [
  'lingomate_notebook_store_v2',
  'lingomate_conversation_history_v1',
  'lingomate_default_level_v1',
  'lingomate_translate_recent_v1',
  'lingomate_progress_v1',
  'lingomate_prefs_v1',
] as const;

const SYNC_KEY_SET = new Set<string>(SYNC_STORAGE_KEYS);
const META_KEY = 'lingomate_sync_meta_v1';
const BACKUP_KEY = 'lingomate_presync_backup_v1';
const RELOAD_GUARD_KEY = 'lingomate_sync_reload_at';
const TABLE = 'user_data';
const PUSH_DELAY_MS = 2000;
const RELOAD_MIN_GAP_MS = 15000;

type RemoteEntry = { v: string | null; t: number };
type RemoteMap = Record<string, RemoteEntry>;
type MetaMap = Record<string, number>;
type SyncMode = 'full' | 'push';

let applying = false;
let patched = false;
let origSetItem: Storage['setItem'] | null = null;
let origRemoveItem: Storage['removeItem'] | null = null;
const changeListeners = new Set<() => void>();

function getLocalStore(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function rawSet(store: Storage, key: string, value: string): void {
  if (origSetItem) origSetItem.call(store, key, value);
  else store.setItem(key, value);
}

function rawRemove(store: Storage, key: string): void {
  if (origRemoveItem) origRemoveItem.call(store, key);
  else store.removeItem(key);
}

function readMeta(store: Storage): MetaMap {
  try {
    const raw = store.getItem(META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: MetaMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeMeta(store: Storage, meta: MetaMap): void {
  try {
    rawSet(store, META_KEY, JSON.stringify(meta));
  } catch {
    // bỏ qua lỗi hết dung lượng
  }
}

function markChanged(key: string): void {
  const store = getLocalStore();
  if (!store) return;
  const meta = readMeta(store);
  meta[key] = Date.now();
  writeMeta(store, meta);
  changeListeners.forEach((fn) => fn());
}

function isLocalStorage(target: Storage): boolean {
  try {
    return target === window.localStorage;
  } catch {
    return false;
  }
}

/**
 * Bọc setItem/removeItem của localStorage để biết khóa nào vừa đổi,
 * mà không phải sửa từng chỗ ghi dữ liệu trong ứng dụng.
 * Chỉ ghi nhận khi giá trị thật sự thay đổi.
 */
function patchStorage(): void {
  if (patched || !isSupabaseConfigured || typeof Storage === 'undefined') return;
  patched = true;
  const proto = Storage.prototype;
  origSetItem = proto.setItem;
  origRemoveItem = proto.removeItem;

  proto.setItem = function (this: Storage, key: string, value: string) {
    const track = !applying && SYNC_KEY_SET.has(key) && isLocalStorage(this);
    let prev: string | null = null;
    if (track) {
      try {
        prev = this.getItem(key);
      } catch {
        prev = null;
      }
    }
    origSetItem!.call(this, key, value);
    if (track && prev !== String(value)) markChanged(key);
  };

  proto.removeItem = function (this: Storage, key: string) {
    const track = !applying && SYNC_KEY_SET.has(key) && isLocalStorage(this);
    let prev: string | null = null;
    if (track) {
      try {
        prev = this.getItem(key);
      } catch {
        prev = null;
      }
    }
    origRemoveItem!.call(this, key);
    if (track && prev !== null) markChanged(key);
  };
}

// Bọc ngay khi module được nạp, để mọi thay đổi (kể cả lúc chưa đăng nhập)
// đều được ghi lại thời điểm sửa.
patchStorage();

function normalizeRemote(raw: unknown): RemoteMap {
  const out: RemoteMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!SYNC_KEY_SET.has(key) || !entry || typeof entry !== 'object') continue;
    const e = entry as { v?: unknown; t?: unknown };
    if (typeof e.t !== 'number' || !Number.isFinite(e.t)) continue;
    if (typeof e.v === 'string' || e.v === null) out[key] = { v: e.v, t: e.t };
  }
  return out;
}

function saveBackup(store: Storage, keys: string[]): void {
  try {
    let items: Record<string, string> = {};
    try {
      const prev = JSON.parse(store.getItem(BACKUP_KEY) || 'null') as {
        items?: Record<string, string>;
      } | null;
      if (prev?.items) items = prev.items;
    } catch {
      items = {};
    }
    let any = false;
    for (const key of keys) {
      const value = store.getItem(key);
      if (value !== null) {
        items[key] = value;
        any = true;
      }
    }
    if (any) {
      rawSet(store, BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), items }));
    }
  } catch {
    // Có thể hết dung lượng; vẫn tiếp tục đồng bộ.
  }
}

/**
 * Bắt đầu đồng bộ cho một tài khoản đã đăng nhập. Trả về hàm dừng.
 */
export function startCloudSync(userId: string): () => void {
  const client = supabase;
  const store = getLocalStore();
  if (!isSupabaseConfigured || !client || !store) return () => {};

  patchStorage();

  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();
  const initKey = `lingomate_sync_init_v1_${userId}`;

  async function sync(mode: SyncMode): Promise<void> {
    if (stopped || !client || !store) return;

    const { data, error } = await client
      .from(TABLE)
      .select('data')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.warn('[sync] Không đọc được dữ liệu đám mây:', error.message);
      return;
    }
    if (stopped) return;

    const remote = normalizeRemote(data?.data);
    const first = store.getItem(initKey) === null;
    const meta = readMeta(store);
    const merged: RemoteMap = { ...remote };
    const toApply: RemoteMap = {};
    let needPush = false;

    for (const key of SYNC_STORAGE_KEYS) {
      const localVal = store.getItem(key);
      const localT = meta[key] ?? 0;
      const r = remote[key];

      if (!r) {
        if (localVal !== null) {
          const t = localT || Date.now();
          meta[key] = t;
          merged[key] = { v: localVal, t };
          needPush = true;
        }
        continue;
      }

      const remoteWins = first ? localVal !== r.v : r.t > localT;
      if (remoteWins) {
        if (localVal === r.v) {
          meta[key] = r.t;
        } else if (mode === 'full') {
          toApply[key] = r;
        }
        // Ở chế độ 'push' ta giữ nguyên bản đám mây, không ghi đè lên máy.
      } else if (localVal !== r.v) {
        const t = localT || Date.now();
        meta[key] = t;
        merged[key] = { v: localVal, t };
        needPush = true;
      } else if (localT !== r.t) {
        meta[key] = r.t;
      }
    }

    const appliedKeys = Object.keys(toApply);
    if (appliedKeys.length > 0) {
      saveBackup(store, appliedKeys);
      applying = true;
      try {
        for (const key of appliedKeys) {
          const entry = toApply[key];
          if (entry.v === null) rawRemove(store, key);
          else rawSet(store, key, entry.v);
          meta[key] = entry.t;
        }
      } finally {
        applying = false;
      }
    }
    writeMeta(store, meta);

    if (needPush) {
      const { error: upsertError } = await client.from(TABLE).upsert(
        { user_id: userId, data: merged, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
      if (upsertError) {
        console.warn('[sync] Không ghi được dữ liệu lên đám mây:', upsertError.message);
      }
    }

    if (first) {
      try {
        rawSet(store, initKey, '1');
      } catch {
        // bỏ qua
      }
    }

    if (appliedKeys.length > 0 && mode === 'full' && typeof window !== 'undefined') {
      let last = 0;
      try {
        last = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
      } catch {
        last = 0;
      }
      if (Date.now() - last > RELOAD_MIN_GAP_MS) {
        try {
          window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
        } catch {
          // bỏ qua
        }
        window.location.reload();
      }
    }
  }

  const run = (mode: SyncMode): Promise<void> => {
    chain = chain
      .then(() => sync(mode))
      .catch((err) => {
        console.warn('[sync] Lỗi đồng bộ:', err);
      });
    return chain;
  };

  const schedulePush = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void run('push');
    }, PUSH_DELAY_MS);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      void run('push');
    } else {
      void run('full');
    }
  };
  const onOnline = () => {
    void run('full');
  };

  changeListeners.add(schedulePush);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', onOnline);
  void run('full');

  return () => {
    stopped = true;
    changeListeners.delete(schedulePush);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', onOnline);
    if (timer) clearTimeout(timer);
  };
}
