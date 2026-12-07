import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AppUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  provider?: string;
}

interface AuthContextType {
  user: AppUser | null;
  session: Session | null;
  loading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ error: string | null; message?: string }>;
  signInWithOAuth: (provider: 'google' | 'apple') => Promise<{ error: string | null }>;
  signInAsDemo: (customEmail?: string, customName?: string) => void;
  updateProfile: (fullName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const STORAGE_KEY_DEMO_USER = 'lingomate_auth_demo_user';
const STORAGE_KEY_MOCK_ACCOUNTS = 'lingomate_mock_accounts_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Map Supabase User to AppUser
  const mapSupabaseUser = (sbUser: User): AppUser => {
    const meta = sbUser.user_metadata || {};
    return {
      id: sbUser.id,
      email: sbUser.email || '',
      fullName:
        meta.full_name ||
        meta.name ||
        (sbUser.email ? sbUser.email.split('@')[0] : 'Người dùng'),
      avatarUrl: meta.avatar_url || meta.picture || undefined,
      provider: sbUser.app_metadata?.provider || 'email',
    };
  };

  useEffect(() => {
    if (isSupabaseConfigured && supabase) {
      // Get initial session from Supabase
      supabase.auth.getSession().then(({ data: { session } }) => {
        setSession(session);
        if (session?.user) {
          setUser(mapSupabaseUser(session.user));
        } else {
          setUser(null);
        }
        setLoading(false);
      });

      // Listen for auth state changes
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        setSession(session);
        if (session?.user) {
          setUser(mapSupabaseUser(session.user));
        } else {
          setUser(null);
        }
        setLoading(false);
      });

      return () => {
        subscription.unsubscribe();
      };
    } else {
      // Offline / Preview Demo Mode
      try {
        const stored = localStorage.getItem(STORAGE_KEY_DEMO_USER);
        if (stored) {
          setUser(JSON.parse(stored) as AppUser);
        }
      } catch {
        // ignore storage parse errors
      }
      setLoading(false);
    }
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: error.message };
      }
      if (data.user) {
        setUser(mapSupabaseUser(data.user));
      }
      return { error: null };
    }

    // Demo Mode fallback for preview testing
    try {
      const accountsRaw = localStorage.getItem(STORAGE_KEY_MOCK_ACCOUNTS);
      const accounts: Record<string, { password: string; name: string }> = accountsRaw
        ? JSON.parse(accountsRaw)
        : {};

      const lowerEmail = email.trim().toLowerCase();
      if (!accounts[lowerEmail] && password.length < 6) {
        return { error: 'Mật khẩu phải có tối thiểu 6 ký tự.' };
      }

      const mockUser: AppUser = {
        id: `user-${Date.now()}`,
        email: lowerEmail,
        fullName: accounts[lowerEmail]?.name || lowerEmail.split('@')[0] || 'Học viên LingoMate',
        provider: 'email',
      };
      localStorage.setItem(STORAGE_KEY_DEMO_USER, JSON.stringify(mockUser));
      setUser(mockUser);
      return { error: null };
    } catch {
      return { error: 'Lỗi đăng nhập cục bộ. Vui lòng thử lại.' };
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    fullName: string
  ) => {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });
      if (error) {
        return { error: error.message };
      }
      if (data.session?.user) {
        setUser(mapSupabaseUser(data.session.user));
        return { error: null };
      }
      return {
        error: null,
        message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản nếu được bật.',
      };
    }

    // Demo Mode fallback
    try {
      const lowerEmail = email.trim().toLowerCase();
      const accountsRaw = localStorage.getItem(STORAGE_KEY_MOCK_ACCOUNTS);
      const accounts: Record<string, { password: string; name: string }> = accountsRaw
        ? JSON.parse(accountsRaw)
        : {};

      accounts[lowerEmail] = { password, name: fullName.trim() };
      localStorage.setItem(STORAGE_KEY_MOCK_ACCOUNTS, JSON.stringify(accounts));

      const mockUser: AppUser = {
        id: `user-${Date.now()}`,
        email: lowerEmail,
        fullName: fullName.trim() || lowerEmail.split('@')[0],
        provider: 'email',
      };
      localStorage.setItem(STORAGE_KEY_DEMO_USER, JSON.stringify(mockUser));
      setUser(mockUser);
      return { error: null };
    } catch {
      return { error: 'Lỗi tạo tài khoản cục bộ.' };
    }
  };

  const signInWithOAuth = async (provider: 'google' | 'apple') => {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    }

    // Demo Mode simulation for Google/Apple button in preview
    const providerLabel = provider === 'google' ? 'Google' : 'Apple';
    const mockUser: AppUser = {
      id: `${provider}-user-${Date.now()}`,
      email: `hocvien.${provider}@example.com`,
      fullName: `Học viên (${providerLabel})`,
      provider,
    };
    localStorage.setItem(STORAGE_KEY_DEMO_USER, JSON.stringify(mockUser));
    setUser(mockUser);
    return { error: null };
  };

  const signInAsDemo = (customEmail?: string, customName?: string) => {
    const demoUser: AppUser = {
      id: 'demo-learner-lingomate',
      email: customEmail || 'demo.learner@lingomate.ai',
      fullName: customName || 'Học viên Trải nghiệm',
      provider: 'demo',
    };
    try {
      localStorage.setItem(STORAGE_KEY_DEMO_USER, JSON.stringify(demoUser));
    } catch {
      // ignore
    }
    setUser(demoUser);
  };

  const updateProfile = async (fullName: string) => {
    const cleanName = fullName.trim();
    if (!cleanName) {
      return { error: 'Vui lòng nhập tên hiển thị.' };
    }

    if (isSupabaseConfigured && supabase && user) {
      const { data, error } = await supabase.auth.updateUser({
        data: { full_name: cleanName },
      });
      if (error) {
        return { error: error.message };
      }
      if (data.user) {
        setUser(mapSupabaseUser(data.user));
      }
      return { error: null };
    }

    if (user) {
      const updatedUser: AppUser = { ...user, fullName: cleanName };
      try {
        localStorage.setItem(STORAGE_KEY_DEMO_USER, JSON.stringify(updatedUser));
      } catch {
        // ignore
      }
      setUser(updatedUser);
    }
    return { error: null };
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    try {
      localStorage.removeItem(STORAGE_KEY_DEMO_USER);
    } catch {
      // ignore
    }
    setUser(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isConfigured: isSupabaseConfigured,
        signInWithEmail,
        signUpWithEmail,
        signInWithOAuth,
        signInAsDemo,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
