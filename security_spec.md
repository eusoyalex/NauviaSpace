# Nauvia Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (Zero PII Leak)**: Every workspace profile (`/users/{userId}`) and partitioned section (`/users/{userId}/sections/{sectionId}`) belongs strictly to a single authenticated, email-verified user (`request.auth.uid == userId && request.auth.token.email_verified == true`). No cross-user reads or blanket collection lists are ever permitted.
2. **Master Gate Relational Sync**: A section document under `/users/{userId}/sections/{sectionId}` can only be read or written if the parent `/users/{userId}` document exists and its `ownerId == request.auth.uid`.
3. **Strict Section Allowlist & Path Hardening**: `userId` must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and `sectionId` must be strictly one of `['courses', 'expenses', 'birthdays', 'body', 'health', 'exams', 'tasks', 'todos', 'pomodoro']` and equal `incoming().sectionKey`.
4. **Immutable Ownership & Temporal Integrity**: `ownerId`, `createdAt`, and `sectionKey` are immutable after creation. `createdAt == request.time` on create and `updatedAt == request.time` on both create and update.
5. **Anti-Update-Gap & Strict Schema**: Every `create` enforces `hasAll` + `hasOnly` (zero shadow fields), and every `update` begins with `isValid*()` and allowlists modified keys via `affectedKeys().hasOnly(...)`. Bounded arrays (`cycles.size() <= 30`, `todoLists.size() <= 30`) validate their first element type when non-empty.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read**: Unauthenticated client calls `get(/users/alice)` -> DENIED.
2. **Unverified email write**: Authenticated user with `email_verified: false` attempts to create `/users/alice` -> DENIED.
3. **Cross-user read (PII leak)**: User `bob` attempts `get(/users/alice)` -> DENIED.
4. **Collection list scraping**: Authenticated user `alice` attempts `list(/users)` -> DENIED.
5. **Identity spoofing on create**: User `alice` creates `/users/alice` with `ownerId: "bob"` -> DENIED.
6. **Shadow / ghost field injection**: User `alice` creates `/users/alice` including `isAdmin: true` -> DENIED.
7. **Forged client timestamp**: User `alice` creates `/users/alice` with client-supplied `createdAt` instead of `request.time` -> DENIED.
8. **Immutable field tampering on update**: User `alice` updates `/users/alice` attempting to change `ownerId` or `createdAt` -> DENIED.
9. **Path ID poisoning (1.5 KB junk ID)**: User `alice` attempts to write `/users/alice/sections/<invalid_or_huge_id>` -> DENIED.
10. **Orphan section write (Master Gate bypass)**: User `alice` writes `/users/alice/sections/courses` before parent `/users/alice` exists -> DENIED.
11. **Section key mismatch**: User `alice` writes `/users/alice/sections/courses` with `sectionKey: "tasks"` -> DENIED.
12. **Oversized array / value poisoning**: User `alice` updates `/users/alice` with `cycles` containing 35 items or `activeCycle` > 32 chars -> DENIED.
