import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthViewProps {
  embedded?: boolean;
  onSuccess?: () => void;
}

export function AuthView({ embedded = false, onSuccess }: AuthViewProps = {}) {
  const {
    isConfigured,
    signInWithEmail,
    signUpWithEmail,
    signInWithOAuth,
    signInAsDemo,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }

    setLoading(true);

    try {
      if (mode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.error) {
          setErrorMsg(res.error);
        } else {
          onSuccess?.();
        }
      } else {
        if (!fullName.trim()) {
          setErrorMsg('Vui lòng nhập họ tên của bạn.');
          setLoading(false);
          return;
        }
        const res = await signUpWithEmail(email, password, fullName);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.message) {
          setSuccessMsg(res.message);
        } else {
          onSuccess?.();
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthLogin = async (provider: 'google' | 'apple') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await signInWithOAuth(provider);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        onSuccess?.();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi kết nối cổng đăng nhập mạng xã hội.'
      );
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div className="space-y-6">
      {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F4F6FB] border border-[#E6EAF3]">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#24114E] shadow-xs'
                  : 'text-[#6E7187] hover:text-[#19172E]'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#24114E] shadow-xs'
                  : 'text-[#6E7187] hover:text-[#19172E]'
              }`}
            >
              Đăng ký tài khoản
            </button>
          </div>

          {/* Social Auth Buttons (Google & Apple) */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleOAuthLogin('google')}
              disabled={loading}
              className="w-full h-11 px-4 rounded-full border border-[#E2E6F2] bg-white hover:bg-[#F8F9FD] active:scale-[0.98] text-[#19172E] text-xs font-semibold flex items-center justify-center gap-3 transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {/* Google colorful G logo */}
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Tiếp tục với tài khoản Google</span>
            </button>

            <button
              type="button"
              onClick={() => void handleOAuthLogin('apple')}
              disabled={loading}
              className="w-full h-11 px-4 rounded-full border border-[#19172E] bg-[#19172E] hover:bg-[#2A2645] active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {/* Apple Logo SVG */}
              <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.62-.76 1.04-1.82.93-2.88-.9.04-2 .6-2.65 1.36-.57.66-.99 1.73-.86 2.76 1 .08 1.96-.48 2.58-1.24z" />
              </svg>
              <span>Đăng nhập bằng Apple</span>
            </button>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-[#E6EAF3]" />
            <span className="text-[11px] font-medium text-[#8E92A8] uppercase tracking-wider">
              Hoặc {mode === 'signin' ? 'email' : 'đăng ký mới'}
            </span>
            <div className="flex-1 h-px bg-[#E6EAF3]" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1">
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-semibold text-[#19172E]"
                >
                  Họ và tên
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#8E92A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#F8F9FD] border border-[#E2E6F2] text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] transition-all"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#19172E]"
              >
                Địa chỉ Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8E92A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-[#F8F9FD] border border-[#E2E6F2] text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] transition-all"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-[#19172E]"
                >
                  Mật khẩu
                </label>
                {mode === 'signin' && (
                  <span className="text-[11px] text-[#6E7187] cursor-pointer hover:text-[#24114E] transition-colors">
                    Quên mật khẩu?
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E92A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-10 pr-10 rounded-2xl bg-[#F8F9FD] border border-[#E2E6F2] text-base sm:text-sm text-[#19172E] placeholder:text-[#8E92A8] focus:outline-none focus:ring-2 focus:ring-[#9E77ED]/30 focus:border-[#9E77ED] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="w-8 h-8 rounded-full text-[#8E92A8] hover:text-[#19172E] absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-2xl border border-[#FAD4C2] bg-[#FDE5D8] px-3.5 py-2.5 text-xs text-[#7D311B] flex items-center gap-2">
                <span className="shrink-0 font-bold">!</span>
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="rounded-2xl border border-[#CDEED3] bg-[#E8F8EC] px-3.5 py-2.5 text-xs text-[#115E3B] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#115E3B]" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-full bg-[#24114E] text-white text-sm font-semibold shadow-[0_2px_8px_rgba(36,17,78,0.2)] hover:bg-[#311869] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'signin' ? 'Đăng nhập vào LingoMate' : 'Tạo tài khoản mới'}
              </span>
            </button>
          </form>

          {/* Quick Demo Access Mode (Guarantees instant preview without blocking) */}
          <div className="pt-2 border-t border-[#E6EAF3] space-y-2 text-center">
            <button
              type="button"
              onClick={() => {
                signInAsDemo();
                onSuccess?.();
              }}
              className="w-full py-2.5 px-3 rounded-2xl bg-[#EBE1FE]/60 hover:bg-[#EBE1FE] active:scale-[0.98] text-[#24114E] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#9E77ED]" />
              <span>Vào nhanh bằng tài khoản trải nghiệm (Demo)</span>
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6E7187]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#115E3B]" />
              <span>
                {isConfigured
                  ? 'Đã kết nối Supabase Auth Cloud'
                  : 'Chế độ tài khoản cục bộ (Demo)'}
              </span>
            </div>
          </div>
    </div>
  );

  if (embedded) {
    return cardContent;
  }

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden bg-gradient-to-br from-[#F4F6FB] via-[#FFFFFF] to-[#EBE1FE]/40">
      {/* Decorative gradient background orbs */}
      <div
        className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#EBE1FE]/60 blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-[#FDE5D8]/50 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      <div className="w-full max-w-md relative z-10 space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E2E6F2] shadow-xs">
            <span className="w-2 h-2 rounded-full bg-[#115E3B] animate-pulse" />
            <span className="text-xs font-semibold tracking-wide text-[#24114E]">
              Supabase Auth · Bảo mật cao
            </span>
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-[#19172E]">
            LingoMate
          </h1>
          <p className="text-xs sm:text-sm text-[#5E6178] max-w-xs mx-auto">
            Luyện giao tiếp tiếng Anh phản xạ tự nhiên cùng người bạn gia sư AI thông minh
          </p>
        </div>

        <div className="rounded-3xl bg-white/90 backdrop-blur-xl border border-white/95 shadow-[0_18px_48px_rgba(36,17,78,0.08)] p-6">
          {cardContent}
        </div>

        {/* Security and privacy footer note */}
        <p className="text-center text-[11px] text-[#8E92A8]">
          Bằng việc đăng nhập, bạn đồng ý với Điều khoản và Chính sách bảo mật của LingoMate.
        </p>
      </div>
    </div>
  );
}
