export type InAppPlatform = 'android' | 'ios' | 'other';

export interface InAppBrowserInfo {
  inApp: boolean;
  /** Display name of the host app, or null for a generic WebView. */
  app: string | null;
  platform: InAppPlatform;
}

const APP_PATTERNS: Array<[RegExp, string]> = [
  [/Telegram/i, 'Telegram'],
  [/Instagram/i, 'Instagram'],
  [/FBAN|FBAV|FB_IAB/, 'Facebook'],
  [/Messenger/i, 'Messenger'],
  [/LinkedInApp/i, 'LinkedIn'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'],
  [/\bLine\//i, 'Line'],
  [/Snapchat/i, 'Snapchat'],
];

const detectPlatform = (ua: string): InAppPlatform => {
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'other';
};

/** Detects embedded in-app browsers, which often lack Widevine DRM. */
export const detectInAppBrowser = (
  ua: string,
  win?: Record<string, unknown> | null,
): InAppBrowserInfo => {
  const platform = detectPlatform(ua || '');

  for (const [re, name] of APP_PATTERNS) {
    if (re.test(ua || '')) {
      return { inApp: true, app: name, platform };
    }
  }
  if (win && (win.TelegramWebview || win.TelegramWebviewProxy)) {
    return { inApp: true, app: 'Telegram', platform };
  }
  // Generic Android WebView: "; wv)" token.
  if (platform === 'android' && /;\s*wv\)/.test(ua || '')) {
    return { inApp: true, app: null, platform };
  }
  return { inApp: false, app: null, platform };
};

/** Android: Chrome intent URL with the original page as fallback. Others: href unchanged. */
export const buildOpenInBrowserUrl = (href: string, platform: InAppPlatform): string => {
  if (platform !== 'android') return href;
  try {
    const u = new URL(href);
    return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(
      ':',
      '',
    )};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
  } catch {
    return href;
  }
};
