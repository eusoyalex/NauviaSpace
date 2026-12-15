import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type { AppState } from "./types";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Required startup connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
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
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export const WORKSPACE_SECTION_KEYS = [
  "courses",
  "curriculum",
  "dailyKit",
  "expenses",
  "birthdays",
  "body",
  "health",
  "exams",
  "tasks",
  "todos",
  "pomodoro",
] as const;

export type WorkspaceSectionKey = (typeof WORKSPACE_SECTION_KEYS)[number];

/**
 * Deeply strips undefined properties because Firestore rejects undefined values.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Enforces firebase-blueprint.json & firestore.rules constraints before writing profile.
 */
function sanitizeProfilePayload(state: AppState, user: User) {
  const allowedThemes = ["nauvia", "papel", "negro", "azul"] as const;
  const theme = allowedThemes.includes(state.settings.theme) ? state.settings.theme : "nauvia";
  const settings: Record<string, unknown> = {
    theme,
    spaceName: String(state.settings.spaceName || "Nauvia").slice(0, 80),
    defaultMinGrade: Math.max(0, Math.min(20, Number(state.settings.defaultMinGrade) || 10.5)),
    cycleGoalAverage: Math.max(0, Math.min(20, Number(state.settings.cycleGoalAverage) || 15)),
    cycleGoalLabel: String(state.settings.cycleGoalLabel || "Tercio Superior").slice(0, 80),
    showSunday: Boolean(state.settings.showSunday),
    examWeekMode: Boolean(state.settings.examWeekMode),
    birthdayNotifiedKeys: (state.settings.birthdayNotifiedKeys || [])
      .filter((k): k is string => typeof k === "string")
      .slice(-40)
      .map((k) => k.slice(0, 64)),
  };
  if (typeof state.settings.lastBackupAt === "string" && state.settings.lastBackupAt.trim()) {
    settings.lastBackupAt = state.settings.lastBackupAt.slice(0, 32);
  }

  return {
    displayName: String(user.displayName || "Estudiante").slice(0, 120),
    activeCycle: String(state.activeCycle || "2026-I").slice(0, 32),
    cycles: (state.cycles || ["2026-I"])
      .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      .slice(0, 30)
      .map((c) => c.slice(0, 64)),
    todoLists: (state.todoLists || ["Hoy", "Personal"])
      .filter((l): l is string => typeof l === "string" && l.trim().length > 0)
      .slice(0, 30)
      .map((l) => l.slice(0, 64)),
    settings,
  };
}

export function extractSectionMap(state: AppState): Record<WorkspaceSectionKey, Record<string, unknown>> {
  return {
    courses: stripUndefined({ items: state.courses }),
    curriculum: stripUndefined((state.curriculum ?? {}) as unknown as Record<string, unknown>),
    dailyKit: stripUndefined((state.dailyKit ?? {}) as unknown as Record<string, unknown>),
    expenses: stripUndefined(state.expenses as unknown as Record<string, unknown>),
    birthdays: stripUndefined({ items: state.birthdays }),
    body: stripUndefined(state.body as unknown as Record<string, unknown>),
    health: stripUndefined(state.health as unknown as Record<string, unknown>),
    exams: stripUndefined({ items: state.exams }),
    tasks: stripUndefined({ items: state.tasks }),
    todos: stripUndefined({ items: state.todos ?? [] }),
    pomodoro: stripUndefined({ items: state.pomodoroSessions }),
  };
}

export function computeSectionHashes(state: AppState): Record<WorkspaceSectionKey | "profile", string> {
  const sections = extractSectionMap(state);
  const profileObj = {
    activeCycle: state.activeCycle,
    cycles: state.cycles,
    todoLists: state.todoLists,
    settings: state.settings,
  };
  return {
    profile: JSON.stringify(profileObj),
    courses: JSON.stringify(sections.courses),
    curriculum: JSON.stringify(sections.curriculum),
    dailyKit: JSON.stringify(sections.dailyKit),
    expenses: JSON.stringify(sections.expenses),
    birthdays: JSON.stringify(sections.birthdays),
    body: JSON.stringify(sections.body),
    health: JSON.stringify(sections.health),
    exams: JSON.stringify(sections.exams),
    tasks: JSON.stringify(sections.tasks),
    todos: JSON.stringify(sections.todos),
    pomodoro: JSON.stringify(sections.pomodoro),
  };
}

/**
 * Ensures the parent /users/{uid} workspace doc exists (Master Gate), then upserts changed sections.
 */
export async function syncChangedWorkspaceToCloud(
  user: User,
  state: AppState,
  prevHashes: Partial<Record<WorkspaceSectionKey | "profile", string>>,
  knownExistingDocs: Set<string>
): Promise<Record<WorkspaceSectionKey | "profile", string>> {
  const uid = user.uid;
  const nextHashes = computeSectionHashes(state);
  const profilePath = `users/${uid}`;
  const profileRef = doc(db, "users", uid);

  // 1. Ensure parent workspace document exists first (Master Gate)
  const profileChanged = prevHashes.profile !== nextHashes.profile;
  if (!knownExistingDocs.has("profile") || profileChanged) {
    const profileFields = sanitizeProfilePayload(state, user);
    try {
      let existsRemote = knownExistingDocs.has("profile");
      if (!existsRemote) {
        const snap = await getDoc(profileRef);
        existsRemote = snap.exists();
      }

      if (existsRemote) {
        knownExistingDocs.add("profile");
        if (profileChanged) {
          await updateDoc(profileRef, {
            ...profileFields,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(profileRef, {
          ownerId: uid,
          ...profileFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingDocs.add("profile");
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
  }

  // 2. Write only sections whose content hash actually changed
  const sectionMap = extractSectionMap(state);
  for (const key of WORKSPACE_SECTION_KEYS) {
    if (prevHashes[key] === nextHashes[key] && knownExistingDocs.has(key)) {
      continue;
    }
    const sectionPath = `users/${uid}/sections/${key}`;
    const sectionRef = doc(db, "users", uid, "sections", key);
    try {
      let existsRemote = knownExistingDocs.has(key);
      if (!existsRemote) {
        const snap = await getDoc(sectionRef);
        existsRemote = snap.exists();
      }
      if (existsRemote) {
        knownExistingDocs.add(key);
        if (prevHashes[key] !== nextHashes[key]) {
          await updateDoc(sectionRef, {
            data: sectionMap[key],
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(sectionRef, {
          ownerId: uid,
          sectionKey: key,
          data: sectionMap[key],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingDocs.add(key);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, sectionPath);
    }
  }

  return nextHashes;
}

export interface RemoteWorkspaceSnapshot {
  exists: boolean;
  partialState: Partial<AppState>;
  existingDocKeys: Set<string>;
}

/**
 * Loads the user's cloud profile and all partitioned sections once on sign-in.
 */
export async function loadWorkspaceFromCloud(user: User): Promise<RemoteWorkspaceSnapshot> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const existingDocKeys = new Set<string>();

  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, "users", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    return { exists: false, partialState: {}, existingDocKeys };
  }

  existingDocKeys.add("profile");
  const p = profileSnap.data();
  const partial: Partial<AppState> = {};
  if (typeof p.activeCycle === "string") partial.activeCycle = p.activeCycle;
  if (Array.isArray(p.cycles)) partial.cycles = p.cycles as string[];
  if (Array.isArray(p.todoLists)) partial.todoLists = p.todoLists as string[];
  if (p.settings && typeof p.settings === "object") {
    partial.settings = p.settings as AppState["settings"];
  }

  const sectionsPath = `users/${uid}/sections`;
  try {
    const q = query(
      collection(db, "users", uid, "sections"),
      where("ownerId", "==", uid),
      limit(15)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const key = docSnap.id as WorkspaceSectionKey;
      existingDocKeys.add(key);
      applySectionDocToPartial(key, docSnap.data()?.data, partial);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sectionsPath);
  }

  return { exists: true, partialState: partial, existingDocKeys };
}

function applySectionDocToPartial(
  key: WorkspaceSectionKey,
  data: unknown,
  partial: Partial<AppState>
) {
  if (!data || typeof data !== "object") return;
  const obj = data as Record<string, unknown>;
  switch (key) {
    case "courses":
      if (Array.isArray(obj.items)) partial.courses = obj.items as AppState["courses"];
      break;
    case "curriculum":
      if (Array.isArray(obj.courses)) partial.curriculum = obj as unknown as AppState["curriculum"];
      break;
    case "dailyKit":
      if (Array.isArray(obj.checklistItems) || Array.isArray(obj.notes)) {
        partial.dailyKit = obj as unknown as AppState["dailyKit"];
      }
      break;
    case "expenses":
      partial.expenses = obj as unknown as AppState["expenses"];
      break;
    case "birthdays":
      if (Array.isArray(obj.items)) partial.birthdays = obj.items as AppState["birthdays"];
      break;
    case "body":
      partial.body = obj as unknown as AppState["body"];
      break;
    case "health":
      partial.health = obj as unknown as AppState["health"];
      break;
    case "exams":
      if (Array.isArray(obj.items)) partial.exams = obj.items as AppState["exams"];
      break;
    case "tasks":
      if (Array.isArray(obj.items)) partial.tasks = obj.items as AppState["tasks"];
      break;
    case "todos":
      if (Array.isArray(obj.items)) partial.todos = obj.items as AppState["todos"];
      break;
    case "pomodoro":
      if (Array.isArray(obj.items)) partial.pomodoroSessions = obj.items as AppState["pomodoroSessions"];
      break;
  }
}

/**
 * Live listener for cross-device updates (PC <-> Mobile).
 * Strictly gated on auth and bounded with limit(15).
 */
export function subscribeWorkspaceCloud(
  user: User,
  onRemoteUpdate: (partial: Partial<AppState>, existingKeys: string[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const sectionsPath = `users/${uid}/sections`;

  const unsubProfile = onSnapshot(
    doc(db, "users", uid),
    (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const p = snap.data();
      const partial: Partial<AppState> = {};
      if (typeof p.activeCycle === "string") partial.activeCycle = p.activeCycle;
      if (Array.isArray(p.cycles)) partial.cycles = p.cycles as string[];
      if (Array.isArray(p.todoLists)) partial.todoLists = p.todoLists as string[];
      if (p.settings && typeof p.settings === "object") {
        partial.settings = p.settings as AppState["settings"];
      }
      onRemoteUpdate(partial, ["profile"]);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, profilePath);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  const q = query(
    collection(db, "users", uid, "sections"),
    where("ownerId", "==", uid),
    limit(15)
  );
  const unsubSections = onSnapshot(
    q,
    (snap) => {
      if (snap.metadata.hasPendingWrites || snap.empty) return;
      const partial: Partial<AppState> = {};
      const keys: string[] = [];
      snap.forEach((docSnap) => {
        const key = docSnap.id as WorkspaceSectionKey;
        keys.push(key);
        applySectionDocToPartial(key, docSnap.data()?.data, partial);
      });
      onRemoteUpdate(partial, keys);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, sectionsPath);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  return () => {
    unsubProfile();
    unsubSections();
  };
}
