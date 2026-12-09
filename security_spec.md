# FamilyGuard Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only Isolation**: Every parent document (`/users/{userId}`), private PII profile (`/users/{userId}/private/{docId}`), child profile (`/users/{userId}/children/{childId}`), and safe zone (`/users/{userId}/safeZones/{zoneId}`) can only be read or mutated by the authenticated parent whose `request.auth.uid == userId` and whose email is verified (`request.auth.token.email_verified == true`).
2. **Master Gate Relational Sync**: A child profile or safe zone cannot be created or accessed unless the parent account document `/users/{userId}` exists.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, and `createdAt` can never be mutated after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **No Shadow Fields or Oversized Strings**: Every document enforces exact key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and explicit `.size()` limits on all strings and path IDs (`^[a-zA-Z0-9_\-]+$`).
5. **PII Isolation**: Parent email addresses are isolated in `/users/{userId}/private/profile` and strictly blocked from non-owner reads.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous client attempts `get /users/parentA/children/child1`.
2. **Cross-Tenant Read**: Authenticated `parentB` attempts `get /users/parentA/private/profile` (PII theft).
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/parentA`.
4. **Identity Spoofing on Create**: `parentA` creates `/users/parentA/children/child1` with `ownerId: "parentB"`.
5. **Shadow Field Injection**: `parentA` creates `/users/parentA` with extra ghost field `isAdmin: true`.
6. **ID Poisoning**: `parentA` attempts to create `/users/parentA/children/child$invalid!!` or a 200-char document ID.
7. **Orphaned Subcollection Write**: `parentA` creates `/users/parentA/children/child1` when `/users/parentA` does not exist.
8. **Immutable Field Mutation**: `parentA` updates `/users/parentA/children/child1` attempting to alter `ownerId` or `createdAt`.
9. **Client Timestamp Forgery**: `parentA` creates `/users/parentA/children/child1` with a forged past/future `createdAt` instead of `request.time`.
10. **Value Poisoning on Update**: `parentA` updates `dailyLimitMinutes` to `"99999"` (wrong type) or `999999` (out of range).
11. **Oversized String DoS**: `parentA` writes a 10,000-character `name` or `avatar` field into `/users/parentA/children/child1`.
12. **Unauthorized List Scraping**: `parentB` runs a `list` query against `/users/parentA/children` without matching `userId == request.auth.uid`.
