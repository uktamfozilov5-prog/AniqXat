export type TelegramWebApp = {
  initData?: string;
  platform?: string;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  isVersionAtLeast?: (version: string) => boolean;
  disableVerticalSwipes?: () => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  openLink?: (url: string) => void;
  openTelegramLink?: (url: string) => void;
  BackButton?: {
    show?: () => void;
    hide?: () => void;
    onClick?: (callback: () => void) => void;
    offClick?: (callback: () => void) => void;
  };
  initDataUnsafe?: { user?: { language_code?: string } };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getTelegramWebApp(): TelegramWebApp | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    return window.Telegram?.WebApp;
  } catch {
    return undefined;
  }
}

function activeWebApp(): TelegramWebApp | undefined {
  const tg = getTelegramWebApp();
  if (!tg) return undefined;
  return tg.initData || (tg.platform && tg.platform !== 'unknown') ? tg : undefined;
}

export function isTelegram(): boolean {
  try {
    return Boolean(activeWebApp());
  } catch {
    return false;
  }
}

export function initTelegram(): void {
  try {
    const tg = activeWebApp();
    if (!tg) return;
    tg.ready?.();
    tg.expand?.();
    tg.setHeaderColor?.('#0D1220');
    tg.setBackgroundColor?.('#0D1220');
    if (tg.isVersionAtLeast?.('7.7')) tg.disableVerticalSwipes?.();
  } catch {
    // Telegram SDK calls are optional and must never block the web app.
  }
}

export function telegramLanguage(): 'ru' | 'uz' {
  try {
    return getTelegramWebApp()?.initDataUnsafe?.user?.language_code?.toLowerCase().startsWith('uz') ? 'uz' : 'ru';
  } catch {
    return 'ru';
  }
}

export function setTelegramClosingConfirmation(enabled: boolean): void {
  try {
    const tg = activeWebApp();
    if (!tg) return;
    if (enabled) tg.enableClosingConfirmation?.();
    else tg.disableClosingConfirmation?.();
  } catch {
    // Ignore unavailable SDK methods.
  }
}

export function setTelegramBackButton(visible: boolean, onBack: () => void): void {
  try {
    const button = activeWebApp()?.BackButton;
    if (!button) return;
    if (visible) {
      button.onClick?.(onBack);
      button.show?.();
    } else {
      button.offClick?.(onBack);
      button.hide?.();
    }
  } catch {
    // Ignore unavailable SDK methods.
  }
}

export function openTelegramExternalLink(url: string): boolean {
  try {
    const tg = activeWebApp();
    if (!tg || !tg.openLink) return false;
    tg.openLink(url);
    return true;
  } catch {
    return false;
  }
}

export function openTelegramShareLink(url: string): boolean {
  try {
    const tg = activeWebApp();
    if (!tg || !tg.openTelegramLink) return false;
    tg.openTelegramLink(url);
    return true;
  } catch {
    return false;
  }
}
