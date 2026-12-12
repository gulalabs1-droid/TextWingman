// Browser-side Sentry, loaded on demand. The SDK is
// about 115 KB gzipped, so it is kept out of every page's first load: it
// starts once the browser is idle, or straight away when an error needs
// reporting. Nothing is downloaded when no DSN is configured.

type SentryModule = typeof import('@sentry/nextjs');
import { analyticsPage } from '@/lib/analytics-privacy';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

let loaded: SentryModule | undefined;
let loading: Promise<SentryModule | undefined> | undefined;

export function loadSentry(): Promise<SentryModule | undefined> {
  if (!SENTRY_DSN || typeof window === 'undefined') return Promise.resolve(undefined);
  loading ??= import('@sentry/nextjs')
    .then((Sentry) => {
      Sentry.init({
        dsn: SENTRY_DSN,
        // Capture 10% of transactions for performance monitoring
        tracesSampleRate: 0.1,
        // Conversation inputs and screenshot previews must never be recorded.
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,
        sendDefaultPii: false,
        beforeBreadcrumb() { return null; },
        beforeSend(event) {
          if (analyticsPage(window.location.pathname) === '/share/[slug]') return null;
          event.request = undefined;
          event.user = undefined;
          event.extra = undefined;
          event.message = undefined;
          for (const exception of event.exception?.values || []) {
            exception.value = exception.type || 'Client error';
            for (const frame of exception.stacktrace?.frames || []) frame.vars = undefined;
          }
          return event;
        },
        beforeSendTransaction(event) {
          if (analyticsPage(window.location.pathname) === '/share/[slug]') return null;
          event.request = undefined;
          event.user = undefined;
          if (event.transaction?.startsWith('/')) event.transaction = analyticsPage(event.transaction);
          return event;
        },
        // Filter out noisy/expected errors
        ignoreErrors: [
          'ResizeObserver loop limit exceeded',
          'ResizeObserver loop completed with undelivered notifications',
          'Non-Error promise rejection captured',
          'Network request failed',
          'Failed to fetch',
          'Load failed',
        ],
        environment: process.env.NODE_ENV,
      });
      loaded = Sentry;
      return Sentry;
    })
    .catch(() => undefined);
  return loading;
}

/** The SDK if it has finished loading, for synchronous hooks. */
export function loadedSentry(): SentryModule | undefined {
  return loaded;
}

/** Report an error caught by an error boundary. */
export function reportError(error: unknown) {
  void loadSentry().then((Sentry) => Sentry?.captureException(error));
}
