import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Holding, TradeRecord } from '../types';

export interface UserProfile {
  uid: string;
  displayName: string;
  handle: string;
  email: string;
  photoURL?: string;
  cashBalance: number;
}

export function sanitizeDocId(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || 'ITEM';
}

export function sanitizeHandle(raw: string, fallbackUid?: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  if (cleaned.length >= 2) return cleaned;
  const suffix = (fallbackUid || 'user').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toLowerCase();
  return `xfund_${suffix || 'member'}`;
}

export function sanitizeDisplayName(raw: string): string {
  const trimmed = raw.trim().slice(0, 60);
  return trimmed || 'XFUND Investor';
}

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      displayName: sanitizeDisplayName(String(data.displayName || 'XFUND Investor')),
      handle: sanitizeHandle(String(data.handle || 'member'), uid),
      email: String(data.email || ''),
      ...(typeof data.photoURL === 'string' && data.photoURL ? { photoURL: data.photoURL } : {}),
      cashBalance: clampNumber(Number(data.cashBalance) || 0, 0, 1_000_000_000),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(
  user: User,
  cashBalance: number
): Promise<UserProfile> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const rawEmail = (user.email || '').trim().slice(0, 254);
  const emailPrefix = rawEmail.includes('@') ? rawEmail.split('@')[0] : 'member';
  const displayName = sanitizeDisplayName(user.displayName || emailPrefix);
  const handle = sanitizeHandle(emailPrefix, uid);
  const photoURL = user.photoURL && user.photoURL.length <= 500 ? user.photoURL : undefined;
  const safeCash = Number(clampNumber(cashBalance, 0, 1_000_000_000).toFixed(2));

  const payload: Record<string, unknown> = {
    uid,
    displayName,
    handle,
    email: rawEmail,
    cashBalance: safeCash,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoURL) {
    payload.photoURL = photoURL;
  }

  try {
    await setDoc(doc(db, 'users', uid), payload);
    return { uid, displayName, handle, email: rawEmail, photoURL, cashBalance: safeCash };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfileDetails(
  uid: string,
  displayName: string,
  handle: string,
  photoURL?: string
): Promise<{ displayName: string; handle: string }> {
  const path = `users/${uid}`;
  const safeName = sanitizeDisplayName(displayName);
  const safeHandle = sanitizeHandle(handle, uid);
  const payload: Record<string, unknown> = {
    displayName: safeName,
    handle: safeHandle,
    updatedAt: serverTimestamp(),
  };
  if (photoURL && photoURL.length <= 500) {
    payload.photoURL = photoURL;
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
    return { displayName: safeName, handle: safeHandle };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserCashBalance(uid: string, cashBalance: number): Promise<void> {
  const path = `users/${uid}`;
  const safeCash = Number(clampNumber(cashBalance, 0, 1_000_000_000).toFixed(2));
  try {
    await updateDoc(doc(db, 'users', uid), {
      cashBalance: safeCash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserHoldings(uid: string): Promise<Holding[]> {
  const path = `users/${uid}/holdings`;
  try {
    const q = query(
      collection(db, 'users', uid, 'holdings'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const shares = Number(data.shares);
        if (!Number.isFinite(shares) || shares <= 0) return null;
        return {
          symbol: String(data.symbol || d.id).toUpperCase().slice(0, 12),
          name: String(data.name || data.symbol || d.id).slice(0, 100),
          shares: Number(shares.toFixed(6)),
          avgCost: clampNumber(Number(data.avgCost) || 0, 0, 10_000_000),
          addedAt: Number(data.addedAt) || Date.now(),
        } as Holding;
      })
      .filter((h): h is Holding => h !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserHolding(uid: string, holding: Holding): Promise<void> {
  const docId = sanitizeDocId(holding.symbol);
  const path = `users/${uid}/holdings/${docId}`;
  const ref = doc(db, 'users', uid, 'holdings', docId);
  const safeShares = clampNumber(holding.shares, 0, 1_000_000_000);
  const safeCost = clampNumber(holding.avgCost, 0, 10_000_000);
  const safeName = (holding.name || holding.symbol).trim().slice(0, 100) || holding.symbol;
  const safeSymbol = holding.symbol.trim().toUpperCase().slice(0, 12);

  if (safeShares <= 0) {
    try {
      await deleteDoc(ref);
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: safeName,
        shares: Number(safeShares.toFixed(6)),
        avgCost: Number(safeCost.toFixed(4)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        symbol: safeSymbol,
        name: safeName,
        shares: Number(safeShares.toFixed(6)),
        avgCost: Number(safeCost.toFixed(4)),
        addedAt: Number(holding.addedAt) || Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserHolding(uid: string, symbol: string): Promise<void> {
  const docId = sanitizeDocId(symbol);
  const path = `users/${uid}/holdings/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'holdings', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserTrades(uid: string): Promise<TradeRecord[]> {
  const path = `users/${uid}/trades`;
  try {
    const q = query(
      collection(db, 'users', uid, 'trades'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const side: 'BUY' | 'SELL' = data.side === 'SELL' ? 'SELL' : 'BUY';
        const shares = Number(data.shares);
        const executionPrice = Number(data.executionPrice);
        if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(executionPrice)) {
          return null;
        }
        const realized =
          typeof data.realizedPnL === 'number' && Number.isFinite(data.realizedPnL)
            ? data.realizedPnL
            : undefined;
        return {
          id: String(data.id || d.id),
          timestamp: Number(data.timestamp) || Date.now(),
          side,
          symbol: String(data.symbol || '').toUpperCase().slice(0, 12),
          companyName: String(data.companyName || data.symbol || '').slice(0, 100),
          shares: Number(shares.toFixed(6)),
          executionPrice: Number(executionPrice.toFixed(4)),
          totalDollarAmount: Number((Number(data.totalDollarAmount) || shares * executionPrice).toFixed(2)),
          ...(realized !== undefined ? { realizedPnL: Number(realized.toFixed(2)) } : {}),
        } as TradeRecord;
      })
      .filter((t): t is TradeRecord => t !== null)
      .sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendUserTrade(uid: string, trade: TradeRecord): Promise<void> {
  const safeId = trade.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || `t_${Date.now()}`;
  const path = `users/${uid}/trades/${safeId}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id: safeId,
    timestamp: Number(trade.timestamp) || Date.now(),
    side: trade.side === 'SELL' ? 'SELL' : 'BUY',
    symbol: trade.symbol.trim().toUpperCase().slice(0, 12),
    companyName: (trade.companyName || trade.symbol).trim().slice(0, 100) || trade.symbol,
    shares: Number(clampNumber(trade.shares, 0.000001, 1_000_000_000).toFixed(6)),
    executionPrice: Number(clampNumber(trade.executionPrice, 0, 10_000_000).toFixed(4)),
    totalDollarAmount: Number(clampNumber(trade.totalDollarAmount, 0, 1_000_000_000).toFixed(2)),
    createdAt: serverTimestamp(),
  };
  if (typeof trade.realizedPnL === 'number' && Number.isFinite(trade.realizedPnL)) {
    payload.realizedPnL = Number(clampNumber(trade.realizedPnL, -1_000_000_000, 1_000_000_000).toFixed(2));
  }

  try {
    await setDoc(doc(db, 'users', uid, 'trades', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearUserCloudPortfolio(
  uid: string,
  holdings: Holding[],
  trades: TradeRecord[]
): Promise<void> {
  await Promise.all([
    updateUserCashBalance(uid, 0),
    ...holdings.map((h) => deleteUserHolding(uid, h.symbol)),
    ...trades.slice(0, 200).map(async (t) => {
      const safeId = t.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
      if (!safeId) return;
      const path = `users/${uid}/trades/${safeId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'trades', safeId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }),
  ]);
}
