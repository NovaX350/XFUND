import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const authPopupResolver = browserPopupRedirectResolver;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Explicitly keep Auth state in localStorage so mobile Safari retains signed-in sessions
void setPersistence(auth, browserLocalPersistence).catch(() => {});

export interface AuthEnvironmentInfo {
  isIOS: boolean;
  isIOSStandalone: boolean;
  isInIframe: boolean;
  currentHost: string;
  currentUrl: string;
  domainAuthorized: boolean | null;
  authorizedDomains: string[];
}

function isHostAuthorized(host: string, allowedDomains: string[]): boolean {
  const lower = host.trim().toLowerCase();
  if (!lower) return false;
  return allowedDomains.some((entry) => {
    const clean = entry.trim().toLowerCase();
    if (!clean) return false;
    return lower === clean || lower.endsWith(`.${clean}`);
  });
}

export async function checkAuthEnvironment(): Promise<AuthEnvironmentInfo> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && /mobile/i.test(ua));
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : null;
  const isStandaloneMedia =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isIOSStandalone = isIOS && (Boolean(nav?.standalone) || isStandaloneMedia);
  let isInIframe = false;
  try {
    isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    isInIframe = true;
  }
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  let authorizedDomains: string[] = [];
  let domainAuthorized: boolean | null = null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    );
    if (res.ok) {
      const data = (await res.json()) as { authorizedDomains?: string[] };
      if (Array.isArray(data.authorizedDomains)) {
        authorizedDomains = data.authorizedDomains;
        domainAuthorized = isHostAuthorized(currentHost, authorizedDomains);
      }
    }
  } catch {
    domainAuthorized = null;
  }

  return {
    isIOS,
    isIOSStandalone,
    isInIframe,
    currentHost,
    currentUrl,
    domainAuthorized,
    authorizedDomains,
  };
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
