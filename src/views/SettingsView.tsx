import { useState, useEffect } from 'react';
import { 
  Sun, 
  MoonStar, 
  Bell, 
  Newspaper, 
  Shield, 
  CheckCircle2, 
  Download 
} from 'lucide-react';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth } from '../firebase';
import { api } from '../utils/api';
import { useAuthState } from '../hooks/useAuthState';
import ProfilePageNavbar from '../components/ProfilePageNavbar';
import GlassThemeToggle from '../components/ThemeToggle';
import ToggleSwitch from '../components/ToggleSwitch';
import { Capacitor } from '@capacitor/core';
import { isPushSupported, subscribeUserToPush, unsubscribeUserFromPush, isUserPushSubscribed } from '../utils/pushManager';
import { signInWithGoogleSafe } from '../utils/authHelper';
import { updateDocumentSEO } from '../utils/seo';
import { syncAnalyticsConsent, trackNewsletterSubscribe } from '../utils/analytics';

export default function SettingsView() {
  const { user } = useAuthState();
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [subDocId, setSubDocId] = useState<string | null>(null);
  const [adsConsent, setAdsConsent] = useState<'granted' | 'denied'>('granted');
  const [isPwaInstalled, setIsPwaInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    updateDocumentSEO({
      title: 'Preferences & Notification Settings — Current News Live',
      description: 'Customize breaking alert dispatches, theme aesthetics, and privacy preferences on Current News Live.',
      canonicalPath: '/settings',
      robots: 'noindex, follow'
    });
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Handle PWA beforeinstallprompt event
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    // Check if PWA is already installed or standalone
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    if (isStandalone || localStorage.getItem('pwa_app_downloaded') === 'true') {
      setIsPwaInstalled(true);
    }

    // Sync notification and ads preferences
    const handleSync = async () => {
      if (Capacitor.isNativePlatform()) {
        const isSubbed = await isUserPushSubscribed();
        setNotificationsEnabled(isSubbed);
      } else if (
        'Notification' in window &&
        Notification.permission === 'granted' &&
        localStorage.getItem('browser_notifications_enabled') !== 'false'
      ) {
        setNotificationsEnabled(true);
        const isSubbed = await isUserPushSubscribed();
        if (!isSubbed) {
          // Keep string connected to Neon backend
          subscribeUserToPush().catch(() => {});
        }
      } else {
        setNotificationsEnabled(false);
      }

      const savedAdsConsent = localStorage.getItem('google_ads_personalized_consent');
      if (savedAdsConsent === 'denied') {
        setAdsConsent('denied');
      } else {
        setAdsConsent('granted');
      }

      // Check newsletter status using local cache first, then verify with quota safety
      if (user?.email) {
        const emailLower = user.email.toLowerCase();
        const cachedSub = localStorage.getItem('cn_sub_' + emailLower);
        if (cachedSub) {
          setIsSubscribed(true);
          setSubDocId(cachedSub !== 'true' ? cachedSub : null);
        }

        try {
          const subscribed = await api.checkEmailSubscription(emailLower);
          if (subscribed) {
            setIsSubscribed(true);
            setSubDocId('subscribed');
            localStorage.setItem('cn_sub_' + emailLower, 'true');
            localStorage.setItem('newsletter_subscribed', 'true');
          } else {
            setIsSubscribed(false);
            setSubDocId(null);
            localStorage.removeItem('cn_sub_' + emailLower);
          }
        } catch (err: any) {
          console.debug("Failed to query newsletter status from Worker D1:", err);
        }
      } else {
        setIsSubscribed(localStorage.getItem('newsletter_subscribed') === 'true');
      }
    };

    handleSync();
    window.addEventListener('settings-updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('settings-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [user]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Toggle Browser & Android Push notifications
  const toggleNotifications = async () => {
    if (!isPushSupported()) {
      showToast("This browser does not support push notifications.");
      return;
    }

    if (!notificationsEnabled) {
      const res = await subscribeUserToPush();
      if (res.success) {
        setNotificationsEnabled(true);
        showToast("Push notifications activated! You'll receive alerts even when the app is closed.");
      } else {
        showToast(res.message || "Notification permissions denied in browser settings.");
      }
    } else {
      await unsubscribeUserFromPush();
      setNotificationsEnabled(false);
      showToast("Push notifications disabled.");
    }
  };

  // PWA install trigger
  const installPwaApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsPwaInstalled(true);
        localStorage.setItem('pwa_app_downloaded', 'true');
        setDeferredPrompt(null);
        window.dispatchEvent(new Event('settings-updated'));
        showToast("App installed to your device!");
      }
    } else {
      showToast("Web app is already added or installable via browser menu.");
    }
  };

  // Toggle Personalized Ads
  const toggleAdsConsent = () => {
    const nextValue = adsConsent === 'granted' ? 'denied' : 'granted';
    localStorage.setItem('google_ads_personalized_consent', nextValue);
    setAdsConsent(nextValue);
    syncAnalyticsConsent(nextValue === 'granted', { explicitRevoke: nextValue === 'denied' });
    window.dispatchEvent(new Event('settings-updated'));

    if (window.hasOwnProperty('adsbygoogle')) {
      try {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).requestNonPersonalizedAds = nextValue === 'granted' ? 0 : 1;
      } catch (e) {
        console.warn(e);
      }
    }
    showToast(nextValue === 'granted' ? "Personalized advertisements enabled." : "Non-personalized ads mode activated.");
  };

  // Toggle Newsletter
  const handleToggleNewsletter = async () => {
    if (!user) {
      const confirmSignIn = window.confirm(
        "To manage newsletter alerts, please sign in with your Google account. Would you like to sign in now?"
      );
      if (confirmSignIn) {
        await signInWithGoogleSafe();
      }
      return;
    }

    setIsSubscribing(true);
    try {
      if (isSubscribed) {
        const result = await api.unsubscribeEmail();
        if (result !== true) {
          showToast("Unable to update newsletter settings. Check connection.");
          return;
        }
        setIsSubscribed(false);
        setSubDocId(null);
        localStorage.removeItem('newsletter_subscribed');
        if (user.email) {
          localStorage.removeItem('cn_sub_' + user.email.toLowerCase());
        }
        window.dispatchEvent(new Event('settings-updated'));
        showToast("Unsubscribed from newsletter alerts.");
      } else {
        if (!user.email) {
          showToast("Unable to update newsletter settings. Check connection.");
          return;
        }
        const normalizedEmail = user.email.toLowerCase();
        const result = await api.subscribeEmail(normalizedEmail);
        if (result !== true) {
          showToast("Unable to update newsletter settings. Check connection.");
          return;
        }
        setIsSubscribed(true);
        setSubDocId('subscribed');
        localStorage.setItem('newsletter_subscribed', 'true');
        localStorage.setItem('cn_sub_' + normalizedEmail, 'true');
        window.dispatchEvent(new Event('settings-updated'));
        void trackNewsletterSubscribe(normalizedEmail);
        showToast("Subscribed to breaking news alerts!");
      }
    } catch (err) {
      console.error("Newsletter error:", err);
      showToast("Unable to update newsletter settings. Check connection.");
    } finally {
      setIsSubscribing(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950" id="settings-page-view">
      {/* Top Header with liquid glass Back button and short heading */}
      <ProfilePageNavbar title="Settings" />

      {/* Main Settings Body */}
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="mb-6 p-3.5 bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-semibold rounded-xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-2 duration-200">
            <span>{toastMessage}</span>
            <button 
              onClick={() => setToastMessage(null)}
              className="ml-3 text-slate-400 hover:text-white dark:hover:text-slate-950"
            >
              ✕
            </button>
          </div>
        )}

        <div className="space-y-4 sm:space-y-5">
          {/* Section: Appearance */}
          <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <Sun className="h-5 w-5 text-amber-500 shrink-0 dark:hidden" />
                <MoonStar className="h-5 w-5 text-indigo-400 shrink-0 hidden dark:block" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Theme Appearance</h3>
              </div>
              <GlassThemeToggle />
            </div>
          </div>

          {/* Section: Notifications */}
          <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <Bell className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Push Notifications</h3>
              </div>
              <ToggleSwitch 
                checked={notificationsEnabled}
                onChange={toggleNotifications}
                ariaLabel="Toggle Push Notifications"
                id="push-notifications-toggle"
              />
            </div>

            {/* PWA Home Screen Action */}
            {deferredPrompt && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                <button
                  type="button"
                  onClick={installPwaApp}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Web App to Home Screen</span>
                </button>
              </div>
            )}

            {isPwaInstalled && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                <span>Installed on device (standalone app active)</span>
              </div>
            )}
          </div>

          {/* Section: Newsletter */}
          <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <Newspaper className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Newsletter Alerts</h3>
              </div>
              <ToggleSwitch 
                checked={isSubscribed}
                onChange={handleToggleNewsletter}
                disabled={isSubscribing}
                ariaLabel="Toggle Newsletter Alerts"
                id="newsletter-toggle"
              />
            </div>
          </div>

          {/* Section: Personalized Ads */}
          <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 sm:p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <Shield className="h-5 w-5 text-purple-600 dark:text-purple-400 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Personalized Ads Consent</h3>
              </div>
              <ToggleSwitch 
                checked={adsConsent === 'granted'}
                onChange={toggleAdsConsent}
                ariaLabel="Toggle Personalized Ads"
                id="ads-consent-toggle"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
