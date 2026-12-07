import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { startCloudSync } from '../lib/cloudSync';

/**
 * Không hiển thị gì. Khi đã đăng nhập thật bằng Supabase (Google hoặc email),
 * bắt đầu đồng bộ dữ liệu giữa các thiết bị.
 */
export function CloudSyncBridge() {
  const { session, isConfigured } = useAuth();
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!isConfigured || !userId) return;
    return startCloudSync(userId);
  }, [isConfigured, userId]);

  return null;
}
