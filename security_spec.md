# XFUND Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}`, `/users/{userId}/holdings/{holdingId}`, and `/users/{userId}/trades/{tradeId}` can ONLY be read, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **No PII Listing**: `users` collection forbids `list` queries entirely so no user can enumerate other users' emails or handles.
3. **Immutable Ownership & Timestamps**: `uid` / `ownerId`, `symbol`, `id`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Immutable Trade Ledger**: Trades in `/users/{userId}/trades/{tradeId}` are append-only (`update` is strictly forbidden; owner may `delete` only when clearing their account/history).
5. **Bounded Types & Strict Keys**: Every write validates exact required and allowed keys (no shadow fields) and enforces string length, numeric range, and regex constraints.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Cross-user profile read**: User B calls `get(/users/userA)`.
2. **User directory scrape**: Any user calls `list(/users)`.
3. **Identity spoofing on profile create**: User A creates `/users/userA` with `{ uid: "userB", ... }`.
4. **Shadow field injection**: User A creates `/users/userA` with extra field `{ isAdmin: true }`.
5. **Unverified email write**: User A with `email_verified: false` attempts to create `/users/userA`.
6. **Negative cash balance**: User A updates `/users/userA` with `{ cashBalance: -500 }`.
7. **Client-spoofed timestamp**: User A creates `/users/userA` with `{ createdAt: new Date('2020-01-01') }`.
8. **ID poisoning**: User A creates `/users/userA/holdings/{1500-char-id}`.
9. **Cross-user holding write**: User B creates `/users/userA/holdings/NVDA` with `{ ownerId: "userB" }`.
10. **Holding symbol mutation**: User A updates `/users/userA/holdings/NVDA` with `{ symbol: "AAPL" }`.
11. **Trade ledger tampering**: User A calls `update(/users/userA/trades/t1, { executionPrice: 0.01 })`.
12. **Oversized handle / invalid type**: User A updates `/users/userA` with `{ displayName: "A".repeat(200) }` or `{ shares: "ten" }`.
