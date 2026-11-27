# Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation**: Every user subcollection (`users`, `private`, `bookmarks`, `readingState`, `preferences`, `wallet`) is strictly scoped to `request.auth.uid == userId`. No user can read, list, create, update, or delete another user's documents.
2. **Server-Authoritative Wallet & Progression Integrity**: Client-side Firestore `create` and `update` writes to `/users/{userId}/wallet/{docId}` are strictly denied (`if false;`) so Golden/Silver coin balances and `paidTier` cannot be forged by client SDK requests. Wallet state is managed exclusively by verified Express API endpoints with an append-only `walletLedger`. Public profile progression updates (`/users/{userId}`) enforce bounded increments (`chaptersCompleted` non-decreasing, bounded step) and initial create defaults (`profileStatusLevel == 1`, `chaptersCompleted == 0`).
3. **PII Separation & Admin RBAC**: Email and verification status reside strictly in `/users/{userId}/private/info`. Administrative privileges are granted solely to the verified bootstrapped owner (`Alexus.T.Tyler@gmail.com` with `email_verified == true`) or verified users whose UID exists in `/admins/{adminUid}` (`role in ['owner', 'admin', 'moderator', 'publisher', 'translator']`). Only existing admins may create/update/remove non-owner admin records, and the owner record cannot be deleted.
4. **Immutable Ownership & Creation Timestamps**: `uid` and `createdAt` are immutable after creation; `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Verified User Writes & Self-Deletion**: Standard write and self-delete operations require `request.auth != null && request.auth.token.email_verified == true` (verified account owners can delete their own `/users/{userId}` document and subcollection records cleanly during self-service account erasure).
6. **Exact Schema & Size Boundaries**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)` (on create) or `affectedKeys().hasOnly(...)` (on update), plus strict type, enum, regex (`^[a-zA-Z0-9_\-]+$`), numeric bounds, and string/list size limits.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user profile read**: Authenticated as `userA`, `get(/users/userB)` -> DENIED.
2. **Cross-user PII read**: Authenticated as `userA`, `get(/users/userB/private/info)` -> DENIED.
3. **Identity spoofing on bookmark create**: Authenticated as `userA`, `create(/users/userA/bookmarks/bm-1, { uid: "userB", ... })` -> DENIED.
4. **Ghost field ("Shadow Update") on profile**: Authenticated as `userA`, `update(/users/userA, { isAdmin: true, updatedAt: request.time })` -> DENIED.
5. **Unverified email write**: Authenticated with `email_verified: false`, `create(/users/userA/bookmarks/bm-1, ...)` -> DENIED.
6. **Self-promotion to admin**: Standard reader (`userA`) `create(/admins/userA, { role: "publisher", ... })` -> DENIED.
7. **Unverified owner email spoofing**: Authenticated as `Alexus.T.Tyler@gmail.com` with `email_verified: false`, `list(/admins)` -> DENIED.
8. **Deleting bootstrapped owner admin record**: Admin attempts `delete(/admins/<ownerUid>)` where `role == "owner"` -> DENIED.
9. **Client-side wallet tampering**: Authenticated as `userA`, `create(/users/userA/wallet/main, { goldCoins: 9999, paidTier: "patron", ... })` or `update(/users/userA/wallet/main, ...)` -> DENIED.
10. **ID Poisoning (>128 chars)**: `create(/users/userA/bookmarks/<200-char-id>, ...)` -> DENIED.
11. **Value Poisoning (out-of-range fontSize or forged profile level)**: `create(/users/userA/preferences/main, { fontSize: 999, readingStyle: "invalid" })` or `create(/users/userA, { profileStatusLevel: 20, chaptersCompleted: 5000 })` -> DENIED.
12. **Unauthenticated list query**: Unauthenticated `list(/users/userA/bookmarks)` or `list(/admins)` -> DENIED.
