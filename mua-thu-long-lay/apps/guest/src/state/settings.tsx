import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addStamp, isLang, translate, tr, type Lang, type Localized, type MessageKey } from '@mtll/shared';
import { stopSpeaking } from '../audio/narrator';
const KEY = 'mtll-guest-v1';

interface Persisted {
  lang: Lang | null;
  autoNarrate: boolean;
  rate: number;
  stamps: string[];
  /** Giao diện sáng / tối, hoặc theo cài đặt của điện thoại. */
  theme: Theme;
  /** Thời điểm khách bấm Tiếp tục ở màn hình chọn ngôn ngữ (mili giây), null khi chưa vào. */
  sessionStart: number | null;
  /** true khi khách vừa bị thoát ra vì hết thời gian, để màn hình chọn ngôn ngữ báo cho khách biết. */
  sessionExpired: boolean;
}

export type Theme = 'system' | 'light' | 'dark';

const DEFAULTS: Persisted = {
  lang: null,
  autoNarrate: true,
  rate: 1,
  stamps: [],
  theme: 'system',
  sessionStart: null,
  sessionExpired: false,
};

/**
 * Thời gian một phiên dùng web khách. Hết giờ thì khách bị thoát ra màn hình chọn ngôn ngữ.
 * Mặc định 1 phút để dễ demo; đổi bằng VITE_SESSION_MINUTES trong file .env của apps/guest, đặt 0 để tắt.
 */
const minutes = Number(import.meta.env.VITE_SESSION_MINUTES ?? 1);
export const SESSION_MS = Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0;

/** Phiên đã hết hạn chưa. */
function isExpired(sessionStart: number | null, now = Date.now()): boolean {
  return SESSION_MS > 0 && sessionStart !== null && now - sessionStart >= SESSION_MS;
}

interface SettingsValue extends Persisted {
  /** Bấm Tiếp tục ở màn hình chọn ngôn ngữ: lưu ngôn ngữ và bắt đầu tính giờ phiên. */
  startSession: (lang: Lang) => void;
  /** Đổi ngôn ngữ trong Cài đặt, không tính lại giờ phiên. */
  setLang: (lang: Lang) => void;
  /** Thời điểm phiên hết hạn (mili giây), null khi không giới hạn hoặc chưa vào. */
  sessionEndsAt: number | null;
  setAutoNarrate: (on: boolean) => void;
  setRate: (rate: number) => void;
  setTheme: (theme: Theme) => void;
  /** Ghi tem cho một gian hàng. Trả về true nếu là tem mới. */
  collectStamp: (stallId: string) => boolean;
  clearStamps: () => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  tl: (value: Localized) => string;
}
const SettingsContext = createContext<SettingsValue | null>(null);

function load(): Persisted {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Persisted>;
    const state: Persisted = { ...DEFAULTS, ...saved, lang: isLang(saved.lang) ? saved.lang : null };
    // Đóng trang rồi mở lại sau khi hết giờ: thoát ra luôn.
    if (state.lang && isExpired(state.sessionStart)) return expire(state);
    // Dữ liệu cũ chưa có giờ bắt đầu phiên: bắt đầu tính từ bây giờ.
    if (state.lang && state.sessionStart === null) return { ...state, sessionStart: Date.now() };
    return state;
  } catch {
    return DEFAULTS;
  }
}
/** Thoát khách ra màn hình chọn ngôn ngữ. Thẻ tem và các cài đặt khác vẫn giữ nguyên. */
function expire(state: Persisted): Persisted {
  return { ...state, lang: null, sessionStart: null, sessionExpired: true };
}

/**
 * UC01, UC07, UC08: lưu ngôn ngữ, thẻ tem và cài đặt đọc của khách.
 *
 * Cài đặt và thẻ tem của khách, lưu ngay trong trình duyệt của khách (localStorage), không cần tài khoản.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(load);
  // Bản mới nhất của thẻ tem, để collectStamp trả kết quả đúng ngay cả khi gọi 2 lần liền nhau.
  const stampsRef = useRef(state.stamps);

  useEffect(() => {
    stampsRef.current = state.stamps;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Trình duyệt chặn lưu (chế độ ẩn danh): vẫn dùng được, chỉ không nhớ khi tải lại trang.
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.lang = state.lang ?? 'vi';
  }, [state.lang]);

  // UC01: hẹn giờ thoát khi hết phiên. Kiểm tra thêm lúc khách quay lại tab,
  // vì trình duyệt có thể làm chậm bộ hẹn giờ khi tab chạy nền hoặc điện thoại tắt màn hình.
  useEffect(() => {
    if (!state.lang || state.sessionStart === null || SESSION_MS === 0) return;
    const start = state.sessionStart;
    const logout = () => {
      if (!isExpired(start)) return;
      stopSpeaking();
      setState((s) => (s.sessionStart === start ? expire(s) : s));
    };
    const timer = window.setTimeout(logout, Math.max(0, start + SESSION_MS - Date.now()));
    document.addEventListener('visibilitychange', logout);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', logout);
    };
  }, [state.lang, state.sessionStart]);

  // styles.css đổi màu theo thuộc tính data-theme của thẻ <html>.
  useEffect(() => {
    if (state.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = state.theme;
  }, [state.theme]);

  const value = useMemo<SettingsValue>(() => {
    const lang = state.lang ?? 'vi';
    return {
      ...state,
      setLang: (l) => setState((s) => ({ ...s, lang: l })),
      sessionEndsAt: SESSION_MS > 0 && state.sessionStart !== null ? state.sessionStart + SESSION_MS : null,
      startSession: (l) => setState((s) => ({ ...s, lang: l, sessionStart: Date.now(), sessionExpired: false })),
      setAutoNarrate: (on) => setState((s) => ({ ...s, autoNarrate: on })),
      setRate: (rate) => setState((s) => ({ ...s, rate })),
      setTheme: (theme) => setState((s) => ({ ...s, theme })),
      collectStamp: (stallId) => {
        const { card, added } = addStamp(stampsRef.current, stallId);
        if (added) {
          stampsRef.current = card;
          setState((s) => ({ ...s, stamps: card }));
        }
        return added;
      },
      clearStamps: () => setState((s) => ({ ...s, stamps: [] })),
      t: (key, vars) => translate(lang, key, vars),
      tl: (v) => tr(v, lang),
    };
  }, [state]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings phải được dùng bên trong SettingsProvider');
  return ctx;
}

/** Ngôn ngữ đang dùng (mặc định tiếng Việt khi chưa chọn). */
export function useLang(): Lang {
  return useSettings().lang ?? 'vi';
}
