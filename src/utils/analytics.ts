/**
 * Google Tag Manager (GTM-MBNJQG5D) + GA4 User-Provided Data (UPD) + Consent Mode v2 Utility.
 *
 * Security & Privacy guarantees:
 * - Never writes raw unhashed PII (email, display name) to window.dataLayer or gtag.
 * - Normalizes identifiers per Google's UPD specification (lowercasing, trimming, and stripping
 *   dots in gmail.com / googlemail.com local-parts) and hashes client-side with Web Crypto SHA-256.
 * - Clears user_data immediately on sign-out or account deletion so shared devices never leak state.
 * - Never runs UPD collection on the admin portal host (admin.*).
 */

export interface UpdUserAddress {
  sha256_first_name?: string;
  sha256_last_name?: string;
}

export interface UpdUserDataPayload {
  sha256_email_address: string;
  address?: UpdUserAddress;
}

interface AnalyticsUserInput {
  email?: string | null;
  displayName?: string | null;
}

type GtagFunction = (...args: unknown[]) => void;

function getAnalyticsWindow(): (Window & {
  dataLayer?: unknown[];
  gtag?: GtagFunction;
}) | null {
  if (typeof window === 'undefined') return null;
  return window as Window & {
    dataLayer?: unknown[];
    gtag?: GtagFunction;
  };
}

function isAdminHostname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('admin.');
}

function ensureGtag(win: NonNullable<ReturnType<typeof getAnalyticsWindow>>): GtagFunction {
  if (!Array.isArray(win.dataLayer)) {
    win.dataLayer = [];
  }
  if (typeof win.gtag !== 'function') {
    win.gtag = function gtagProxy(...args: unknown[]) {
      win.dataLayer?.push(args);
    };
  }
  return win.gtag;
}

/**
 * Normalizes an email address following Google Analytics 4 / Google Ads UPD rules:
 * 1. Trim whitespace and lowercase.
 * 2. Validate RFC-like shape and length <= 254.
 * 3. For gmail.com / googlemail.com addresses, strip periods from the local-part.
 */
export function normalizeEmailForUpd(rawEmail: string | null | undefined): string | null {
  if (typeof rawEmail !== 'string') return null;
  const trimmed = rawEmail.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;

  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0) return null;

  let localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);
  if (!localPart || !domainPart) return null;

  if (domainPart === 'gmail.com' || domainPart === 'googlemail.com') {
    localPart = localPart.replace(/\./g, '');
  }

  return `${localPart}@${domainPart}`;
}

function normalizeNamePartForUpd(rawPart: string | null | undefined): string | null {
  if (typeof rawPart !== 'string') return null;
  const cleaned = rawPart.trim().toLowerCase().replace(/[\s]+/g, ' ');
  if (!cleaned || cleaned.length > 100) return null;
  return cleaned;
}

async function sha256Hex(value: string): Promise<string | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return null;
  }
  try {
    const encoded = new TextEncoder().encode(value);
    const digest = await window.crypto.subtle.digest('SHA-256', encoded);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  } catch {
    return null;
  }
}

export async function buildHashedUserData(
  input: AnalyticsUserInput
): Promise<UpdUserDataPayload | null> {
  const normalizedEmail = normalizeEmailForUpd(input.email);
  if (!normalizedEmail) return null;

  const emailHash = await sha256Hex(normalizedEmail);
  if (!emailHash) return null;

  const payload: UpdUserDataPayload = {
    sha256_email_address: emailHash,
  };

  if (typeof input.displayName === 'string' && input.displayName.trim().length > 0) {
    const parts = input.displayName.trim().split(/\s+/).filter(Boolean);
    const firstNorm = normalizeNamePartForUpd(parts[0]);
    const lastNorm = parts.length > 1 ? normalizeNamePartForUpd(parts[parts.length - 1]) : null;
    const address: UpdUserAddress = {};
    if (firstNorm) {
      const firstHash = await sha256Hex(firstNorm);
      if (firstHash) address.sha256_first_name = firstHash;
    }
    if (lastNorm) {
      const lastHash = await sha256Hex(lastNorm);
      if (lastHash) address.sha256_last_name = lastHash;
    }
    if (address.sha256_first_name || address.sha256_last_name) {
      payload.address = address;
    }
  }

  return payload;
}

let lastSyncedEmailHash: string | null = null;
let lastTrackedPath: string | null = null;
let lastTrackedArticleId: string | null = null;

/**
 * Synchronizes Google Consent Mode v2 signals whenever user consent changes.
 * Note: AdSense auto-basic fallback should not silently suppress first-party UPD outside EEA;
 * explicit revocation in Settings sets ad_user_data='denied' as well.
 */
export function syncAnalyticsConsent(
  granted: boolean,
  options?: { explicitRevoke?: boolean }
): void {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;

  try {
    const gtag = ensureGtag(win);
    const consentUpdate: Record<string, string> = {
      ad_storage: granted ? 'granted' : 'denied',
      ad_personalization: granted ? 'granted' : 'denied',
      analytics_storage: 'granted',
    };

    if (granted) {
      consentUpdate.ad_user_data = 'granted';
    } else if (options?.explicitRevoke) {
      consentUpdate.ad_user_data = 'denied';
    }

    gtag('consent', 'update', consentUpdate);
    win.dataLayer?.push({
      event: 'consent_update',
      ads_consent_granted: granted,
    });
  } catch (err) {
    console.debug('[Analytics] Failed to update consent mode:', err);
  }
}

/**
 * Sets SHA-256 hashed User-Provided Data globally via both gtag('set', 'user_data', ...)
 * and window.dataLayer so GA4 and GTM (GTM-MBNJQG5D) both receive verified UPD.
 */
export async function setAnalyticsUserData(
  input: AnalyticsUserInput,
  options?: { emitSyncEvent?: boolean; authMethod?: string; force?: boolean }
): Promise<UpdUserDataPayload | null> {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return null;

  const payload = await buildHashedUserData(input);
  if (!payload) return null;

  if (!options?.force && lastSyncedEmailHash === payload.sha256_email_address) {
    return payload;
  }

  try {
    const gtag = ensureGtag(win);
    lastSyncedEmailHash = payload.sha256_email_address;

    gtag('set', 'user_data', payload);
    win.dataLayer?.push({
      event: 'user_data_ready',
      user_data: payload,
    });

    if (options?.emitSyncEvent) {
      const eventParams: Record<string, unknown> = {
        auth_method: options.authMethod || 'session',
        user_data: payload,
      };
      gtag('event', 'user_session_sync', eventParams);
    }
  } catch (err) {
    console.debug('[Analytics] Failed to set user_data:', err);
  }

  return payload;
}

/**
 * Clears active User-Provided Data on sign-out or account deletion.
 */
export function clearAnalyticsUserData(): void {
  lastSyncedEmailHash = null;
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;

  try {
    const gtag = ensureGtag(win);
    gtag('set', 'user_data', null);
    win.dataLayer?.push({
      event: 'user_logout',
      user_data: null,
    });
  } catch (err) {
    console.debug('[Analytics] Failed to clear user_data:', err);
  }
}

/**
 * Tracks authenticated sign-in / sign-up events alongside hashed UPD.
 */
export async function trackAuthEvent(
  action: 'login' | 'sign_up',
  method: 'email' | 'google',
  email?: string | null,
  displayName?: string | null
): Promise<void> {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;

  try {
    const gtag = ensureGtag(win);
    const payload = await setAnalyticsUserData(
      { email, displayName },
      { emitSyncEvent: false, authMethod: method, force: true }
    );

    const eventData: Record<string, unknown> = {
      method,
    };
    if (payload) {
      eventData.user_data = payload;
    }

    gtag('event', action, eventData);
    win.dataLayer?.push({
      event: action,
      method,
      ...(payload ? { user_data: payload } : {}),
    });
  } catch (err) {
    console.debug('[Analytics] Failed to track auth event:', err);
  }
}

/**
 * Tracks confirmed newsletter subscription alongside hashed subscriber UPD.
 */
export async function trackNewsletterSubscribe(email: string): Promise<void> {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;

  try {
    const gtag = ensureGtag(win);
    const payload = await setAnalyticsUserData(
      { email },
      { emitSyncEvent: false, authMethod: 'newsletter', force: true }
    );
    if (!payload) return;

    gtag('event', 'newsletter_subscribe', {
      method: 'reader_account',
      user_data: payload,
    });
    win.dataLayer?.push({
      event: 'newsletter_subscribe',
      method: 'reader_account',
      user_data: payload,
    });
  } catch (err) {
    console.debug('[Analytics] Failed to track newsletter subscription:', err);
  }
}

/**
 * Tracks SPA route transitions cleanly for GTM (GTM-MBNJQG5D) and GA4.
 */
export function trackPageView(path: string, title?: string): void {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;
  if (!path || path.startsWith('/admin')) return;
  if (lastTrackedPath === path) return;

  lastTrackedPath = path;
  try {
    const gtag = ensureGtag(win);
    const pageTitle = title || document.title || 'Current News';
    const pageLocation = win.location.href;

    gtag('event', 'page_view', {
      page_title: pageTitle,
      page_path: path,
      page_location: pageLocation,
    });
    win.dataLayer?.push({
      event: 'virtual_page_view',
      page_title: pageTitle,
      page_path: path,
      page_location: pageLocation,
    });
  } catch (err) {
    console.debug('[Analytics] Failed to track page view:', err);
  }
}

/**
 * Tracks article opens cleanly for both GTM dataLayer and GA4 events.
 */
export function trackArticleView(article: {
  id: string;
  title: string;
  author?: string;
  category?: string;
}): void {
  const win = getAnalyticsWindow();
  if (!win || isAdminHostname()) return;
  if (!article.id || lastTrackedArticleId === article.id) return;

  lastTrackedArticleId = article.id;
  try {
    const gtag = ensureGtag(win);
    const payload = {
      article_id: article.id,
      article_title: article.title,
      article_author: article.author || 'Current News',
      article_category: article.category || 'General',
      page_path: `/post/${article.id}`,
      page_title: article.title,
      page_location: win.location.href,
    };

    gtag('event', 'news_item_view', {
      ...payload,
      engagement_time_msec: 100,
    });
    win.dataLayer?.push({
      event: 'news_item_view',
      ...payload,
    });
  } catch (err) {
    console.debug('[Analytics] Failed to track article view:', err);
  }
}
