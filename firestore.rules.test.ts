/**
 * Phase 0 Security Rules Verification Specification (Dirty Dozen Adversarial Cases).
 * Designed to verify that every unauthorized read/write/spoof/poisoning attempt
 * against /users/{userId} and /users/{userId}/sections/{sectionId} returns PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: "get" | "list" | "create" | "update" | "delete";
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: "PERMISSION_DENIED";
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: "Unauthenticated get on /users/alice",
    operation: "get",
    path: "users/alice",
    auth: null,
    expected: "PERMISSION_DENIED",
  },
  {
    id: 2,
    name: "Unverified email create on /users/alice",
    operation: "create",
    path: "users/alice",
    auth: { uid: "alice", email_verified: false },
    payload: { ownerId: "alice", activeCycle: "2026-I", cycles: ["2026-I"], todoLists: ["Hoy"], settings: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 3,
    name: "Cross-user PII read by bob on /users/alice",
    operation: "get",
    path: "users/alice",
    auth: { uid: "bob", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 4,
    name: "Blanket collection list on /users",
    operation: "list",
    path: "users",
    auth: { uid: "alice", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 5,
    name: "Identity spoofing ownerId on create",
    operation: "create",
    path: "users/alice",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "bob", activeCycle: "2026-I", cycles: ["2026-I"], todoLists: ["Hoy"], settings: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 6,
    name: "Shadow field injection (isAdmin: true)",
    operation: "create",
    path: "users/alice",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "alice", isAdmin: true, activeCycle: "2026-I", cycles: ["2026-I"], todoLists: ["Hoy"], settings: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 7,
    name: "Forged client timestamp instead of serverTimestamp",
    operation: "create",
    path: "users/alice",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "alice", activeCycle: "2026-I", cycles: ["2026-I"], todoLists: ["Hoy"], settings: {}, createdAt: "2020-01-01" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 8,
    name: "Immutable ownerId tampering on update",
    operation: "update",
    path: "users/alice",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "bob" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 9,
    name: "Path variable poisoning on sections",
    operation: "create",
    path: "users/alice/sections/arbitrary_unlisted_id",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "alice", sectionKey: "arbitrary_unlisted_id", data: {} },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 10,
    name: "Orphan section write without parent user workspace (Master Gate)",
    operation: "create",
    path: "users/orphanUser/sections/courses",
    auth: { uid: "orphanUser", email_verified: true },
    payload: { ownerId: "orphanUser", sectionKey: "courses", data: { items: [] } },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 11,
    name: "Section key mismatch between path and payload",
    operation: "create",
    path: "users/alice/sections/courses",
    auth: { uid: "alice", email_verified: true },
    payload: { ownerId: "alice", sectionKey: "tasks", data: { items: [] } },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 12,
    name: "Oversized activeCycle value poisoning (> 32 chars)",
    operation: "update",
    path: "users/alice",
    auth: { uid: "alice", email_verified: true },
    payload: { activeCycle: "x".repeat(60) },
    expected: "PERMISSION_DENIED",
  },
];
