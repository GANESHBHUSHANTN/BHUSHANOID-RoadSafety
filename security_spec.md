# BHUSHANOID Firestore Security Specification

## Data Invariants
1. **Default Deny**: All unmatched paths are denied for both read and write.
2. **Owner-Only Profiles (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId`) can read, create, or update their own profile. No `list` access is permitted. No email/PII fields are allowed.
3. **Owner-Only Snapshots (`/snapshots/{snapshotId}`)**: Every snapshot must have `ownerId == request.auth.uid`. Reads, updates, deletes, and list queries strictly verify `resource.data.ownerId == request.auth.uid`.
4. **Strict Validation Blueprints**: Both `create` and `update` call `isValidUser` / `isValidSnapshot` with exact `hasAll` / `hasOnly` key checks, bounded string lengths, numeric ranges, and `request.time` timestamp integrity.
5. **Immutable Identity**: `uid`, `ownerId`, and `createdAt` cannot change on update.

## Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/snapshots/{id}`.
2. Cross-user `get` on `/users/otherUid`.
3. Cross-user `list` on `/snapshots` without `where('ownerId', '==', auth.uid)`.
4. Spoofed `ownerId` on snapshot create (`ownerId: 'victimUid'`).
5. Shadow field injection on snapshot create (`isAdmin: true`).
6. Shadow field injection on user profile update (`role: 'admin'`).
7. Invalid ID poisoning (`/snapshots/` with 200-char ID or invalid characters).
8. Oversized title (>120 chars) or notes (>600 chars) on snapshot create.
9. Out-of-range `avgRiskScore` (150 or -5) on snapshot create.
10. Client-forged `createdAt` timestamp not equal to `request.time`.
11. Mutating immutable `ownerId` or `createdAt` during snapshot update.
12. Write by user with `email_verified == false`.
