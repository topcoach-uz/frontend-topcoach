import { describe, expect, it } from 'vitest';
import { buildOpenInBrowserUrl, detectInAppBrowser } from './inAppBrowser';

const TG_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Telegram-Android/10.5.0';
const IG_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C62 Instagram 312.0.0.22.114 (iPhone14,5; iOS 17_2)';
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A536E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const SAFARI_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';

describe('detectInAppBrowser', () => {
  it('detects Telegram on Android', () => {
    expect(detectInAppBrowser(TG_ANDROID)).toEqual({ inApp: true, app: 'Telegram', platform: 'android' });
  });
  it('detects Telegram via window globals', () => {
    expect(detectInAppBrowser(CHROME_ANDROID, { TelegramWebviewProxy: {} })).toMatchObject({
      inApp: true,
      app: 'Telegram',
    });
  });
  it('detects Instagram on iOS', () => {
    expect(detectInAppBrowser(IG_IOS)).toEqual({ inApp: true, app: 'Instagram', platform: 'ios' });
  });
  it('detects generic Android WebView with no app name', () => {
    const ua = 'Mozilla/5.0 (Linux; Android 12; Pixel 6; wv) AppleWebKit/537.36 Chrome/110 Mobile Safari/537.36';
    expect(detectInAppBrowser(ua)).toEqual({ inApp: true, app: null, platform: 'android' });
  });
  it('detects Facebook', () => {
    expect(detectInAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/430.0]').app).toBe('Facebook');
  });
  it('normal Chrome Android is not in-app', () => {
    expect(detectInAppBrowser(CHROME_ANDROID).inApp).toBe(false);
  });
  it('Safari iOS is not in-app', () => {
    expect(detectInAppBrowser(SAFARI_IOS)).toEqual({ inApp: false, app: null, platform: 'ios' });
  });
});

describe('buildOpenInBrowserUrl', () => {
  it('builds a Chrome intent on Android', () => {
    const href = 'https://topcoachuni.com/learning?lesson=1#a';
    expect(buildOpenInBrowserUrl(href, 'android')).toBe(
      `intent://topcoachuni.com/learning?lesson=1#a#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`,
    );
  });
  it('returns href unchanged elsewhere', () => {
    expect(buildOpenInBrowserUrl('https://x.com/a', 'ios')).toBe('https://x.com/a');
    expect(buildOpenInBrowserUrl('https://x.com/a', 'other')).toBe('https://x.com/a');
  });
});
