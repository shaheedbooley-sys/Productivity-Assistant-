import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import type {
  ActivityEntry,
  AiHealthStatus,
  TaskItem,
  TaskPriority,
  WorkspacePreferences,
} from '../types/workwise.ts';

const PREFS_STORAGE_KEY = 'workwise_prefs_v1';
const TASKS_STORAGE_KEY = 'workwise_tasks_v1';
const ACTIVITIES_STORAGE_KEY = 'workwise_activities_v1';

function formatLocalDateOffset(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const DEFAULT_PREFS: WorkspacePreferences = {
  displayName: 'Workspace Member',
  workingHoursStart: '09:00',
  workingHoursEnd: '17:00',
  defaultEmailTone: 'Professional',
  disclaimerAcknowledged: false,
};

function createStarterTasks(): TaskItem[] {
  const today = formatLocalDateOffset(0);
  const tomorrow = formatLocalDateOffset(1);
  const twoDays = formatLocalDateOffset(2);
  return [
    {
      id: 'starter-1',
      title: 'Finalize Q4 operations review deck',
      description: 'Update executive summary metrics and verify budget figures before leadership sync.',
      deadline: today,
      estimatedMinutes: 60,
      priority: 'high',
      completed: false,
      scheduledSlot: '09:30 - 10:30',
      scheduledDay: today,
    },
    {
      id: 'starter-2',
      title: 'Send client onboarding follow-up email',
      description: 'Confirm kickoff agenda, shared deliverables timeline, and primary point of contact.',
      deadline: today,
      estimatedMinutes: 25,
      priority: 'medium',
      completed: false,
      scheduledSlot: '11:00 - 11:25',
      scheduledDay: today,
    },
    {
      id: 'starter-3',
      title: 'Review vendor renewal terms',
      description: 'Compare annual pricing options and list open questions for procurement.',
      deadline: tomorrow,
      estimatedMinutes: 45,
      priority: 'medium',
      completed: false,
      scheduledSlot: '',
      scheduledDay: '',
    },
    {
      id: 'starter-4',
      title: 'Prepare sprint retrospective notes',
      description: 'Collect team feedback items and prioritize top two process improvements.',
      deadline: twoDays,
      estimatedMinutes: 30,
      priority: 'low',
      completed: true,
      scheduledSlot: '15:00 - 15:30',
      scheduledDay: today,
    },
  ];
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface WorkspaceContextValue {
  user: User | null;
  authReady: boolean;
  isSyncingCloud: boolean;
  aiHealth: AiHealthStatus;
  preferences: WorkspacePreferences;
  tasks: TaskItem[];
  activities: ActivityEntry[];
  toasts: ToastNotice[];
  notify: (type: ToastNotice['type'], message: string) => void;
  dismissToast: (id: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => Promise<void>;
  addTask: (input: {
    title: string;
    description: string;
    deadline: string;
    estimatedMinutes: number;
    priority: TaskPriority;
  }) => Promise<void>;
  toggleTaskCompletion: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  applyScheduleToTasks: (
    updates: Array<{
      taskId: string;
      priority: TaskPriority;
      scheduledSlot: string;
      scheduledDay: string;
    }>,
  ) => Promise<void>;
  logActivity: (entry: {
    tool: ActivityEntry['tool'];
    title: string;
    detail: string;
  }) => Promise<void>;
  resetLocalWorkspace: () => void;
  refreshAiHealth: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function timestampToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [aiHealth, setAiHealth] = useState<AiHealthStatus>({
    configured: true,
    modelLabel: 'Gemini 4 Hydrogen',
  });
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const [preferences, setPreferences] = useState<WorkspacePreferences>(() => {
    try {
      const saved = localStorage.getItem(PREFS_STORAGE_KEY);
      if (saved) return { ...DEFAULT_PREFS, ...(JSON.parse(saved) as Partial<WorkspacePreferences>) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PREFS;
  });

  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const saved = localStorage.getItem(TASKS_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as TaskItem[];
    } catch {
      // ignore storage errors
    }
    const starters = createStarterTasks();
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(starters));
    } catch {
      // ignore
    }
    return starters;
  });

  const [activities, setActivities] = useState<ActivityEntry[]>(() => {
    try {
      const saved = localStorage.getItem(ACTIVITIES_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as ActivityEntry[];
    } catch {
      // ignore
    }
    return [];
  });

  const notify = useCallback((type: ToastNotice['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshAiHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as AiHealthStatus;
        setAiHealth(data);
      }
    } catch {
      // ignore transient network check errors
    }
  }, []);

  useEffect(() => {
    void refreshAiHealth();
  }, [refreshAiHealth]);

  // Persist local state when not authenticated
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore
    }
  }, [preferences, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(ACTIVITIES_STORAGE_KEY, JSON.stringify(activities));
    } catch {
      // ignore
    }
  }, [activities, user]);

  const loadCloudWorkspace = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    setIsSyncingCloud(true);
    try {
      const userRef = doc(db, 'users', uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      if (!userSnap.exists()) {
        const initialName = (firebaseUser.displayName || 'Workspace Member').trim().slice(0, 80) || 'Workspace Member';
        const initialPrefs: WorkspacePreferences = {
          displayName: initialName,
          workingHoursStart: '09:00',
          workingHoursEnd: '17:00',
          defaultEmailTone: 'Professional',
          disclaimerAcknowledged: false,
        };
        try {
          await setDoc(userRef, {
            ownerId: uid,
            ...initialPrefs,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
        }
        setPreferences(initialPrefs);
      } else {
        const data = userSnap.data();
        setPreferences({
          displayName: String(data.displayName || 'Workspace Member'),
          workingHoursStart: String(data.workingHoursStart || '09:00'),
          workingHoursEnd: String(data.workingHoursEnd || '17:00'),
          defaultEmailTone: (data.defaultEmailTone as WorkspacePreferences['defaultEmailTone']) || 'Professional',
          disclaimerAcknowledged: Boolean(data.disclaimerAcknowledged),
        });
      }

      const tasksPath = `users/${uid}/tasks`;
      try {
        const tasksQuery = query(
          collection(db, tasksPath),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        );
        const taskDocs = await getDocs(tasksQuery);
        const loadedTasks: TaskItem[] = taskDocs.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            title: String(d.title || ''),
            description: String(d.description || ''),
            deadline: String(d.deadline || ''),
            estimatedMinutes: Number(d.estimatedMinutes || 30),
            priority: (d.priority as TaskPriority) || 'medium',
            completed: Boolean(d.completed),
            scheduledSlot: String(d.scheduledSlot || ''),
            scheduledDay: String(d.scheduledDay || ''),
            createdAt: timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        });
        setTasks(loadedTasks);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, tasksPath);
      }

      const activitiesPath = `users/${uid}/activities`;
      try {
        const actQuery = query(
          collection(db, activitiesPath),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(20),
        );
        const actDocs = await getDocs(actQuery);
        const loadedActivities: ActivityEntry[] = actDocs.docs.map((snap) => {
          const d = snap.data();
          return {
            id: snap.id,
            tool: (d.tool as ActivityEntry['tool']) || 'email',
            title: String(d.title || ''),
            detail: String(d.detail || ''),
            createdAt: timestampToIso(d.createdAt),
          };
        });
        setActivities(loadedActivities);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, activitiesPath);
      }
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadCloudWorkspace(firebaseUser).catch((err) => {
          console.error('Failed to load cloud workspace:', err);
        });
      }
    });
    return unsubscribe;
  }, [loadCloudWorkspace]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('success', 'Signed in with Google. Your workspace is now cloud-synced.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to complete sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        notify('error', 'Google sign-in could not be completed. Please try again.');
      }
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      try {
        const savedPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
        setPreferences(savedPrefs ? { ...DEFAULT_PREFS, ...(JSON.parse(savedPrefs) as Partial<WorkspacePreferences>) } : DEFAULT_PREFS);
        const savedTasks = localStorage.getItem(TASKS_STORAGE_KEY);
        setTasks(savedTasks ? (JSON.parse(savedTasks) as TaskItem[]) : createStarterTasks());
        const savedActs = localStorage.getItem(ACTIVITIES_STORAGE_KEY);
        setActivities(savedActs ? (JSON.parse(savedActs) as ActivityEntry[]) : []);
      } catch {
        setPreferences(DEFAULT_PREFS);
        setTasks(createStarterTasks());
        setActivities([]);
      }
      notify('info', 'Signed out. Switched back to local browser workspace.');
    } catch {
      notify('error', 'Unable to sign out right now.');
    }
  }, [notify]);

  const updatePreferences = useCallback(
    async (patch: Partial<WorkspacePreferences>) => {
      const next: WorkspacePreferences = {
        ...preferences,
        ...patch,
        displayName: (patch.displayName ?? preferences.displayName).trim().slice(0, 80) || 'Workspace Member',
      };
      setPreferences(next);

      if (user) {
        const path = `users/${user.uid}`;
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            displayName: next.displayName,
            workingHoursStart: next.workingHoursStart,
            workingHoursEnd: next.workingHoursEnd,
            defaultEmailTone: next.defaultEmailTone,
            disclaimerAcknowledged: next.disclaimerAcknowledged,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
      notify('success', 'Workspace preferences saved.');
    },
    [notify, preferences, user],
  );

  const addTask = useCallback(
    async (input: {
      title: string;
      description: string;
      deadline: string;
      estimatedMinutes: number;
      priority: TaskPriority;
    }) => {
      const cleanTitle = input.title.trim().slice(0, 160);
      if (!cleanTitle) return;

      const cleanDesc = input.description.trim().slice(0, 800);
      const cleanDeadline = input.deadline.trim().slice(0, 40);
      const cleanMinutes = Math.max(5, Math.min(1440, Math.round(input.estimatedMinutes || 30)));

      if (user) {
        const tasksCol = collection(db, 'users', user.uid, 'tasks');
        const newDocRef = doc(tasksCol);
        const path = `users/${user.uid}/tasks/${newDocRef.id}`;
        try {
          await setDoc(newDocRef, {
            ownerId: user.uid,
            title: cleanTitle,
            description: cleanDesc,
            deadline: cleanDeadline,
            estimatedMinutes: cleanMinutes,
            priority: input.priority,
            completed: false,
            scheduledSlot: '',
            scheduledDay: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setTasks((prev) => [
            {
              id: newDocRef.id,
              title: cleanTitle,
              description: cleanDesc,
              deadline: cleanDeadline,
              estimatedMinutes: cleanMinutes,
              priority: input.priority,
              completed: false,
              scheduledSlot: '',
              scheduledDay: '',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            ...prev,
          ]);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        const newTask: TaskItem = {
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle,
          description: cleanDesc,
          deadline: cleanDeadline,
          estimatedMinutes: cleanMinutes,
          priority: input.priority,
          completed: false,
          scheduledSlot: '',
          scheduledDay: '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setTasks((prev) => [newTask, ...prev]);
      }
    },
    [user],
  );

  const toggleTaskCompletion = useCallback(
    async (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      const nextCompleted = !target.completed;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, completed: nextCompleted, updatedAt: new Date().toISOString() } : t,
        ),
      );

      if (user) {
        const path = `users/${user.uid}/tasks/${taskId}`;
        try {
          await updateDoc(doc(db, 'users', user.uid, 'tasks', taskId), {
            completed: nextCompleted,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [tasks, user],
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      if (user) {
        const path = `users/${user.uid}/tasks/${taskId}`;
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'tasks', taskId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
    },
    [user],
  );

  const applyScheduleToTasks = useCallback(
    async (
      updates: Array<{
        taskId: string;
        priority: TaskPriority;
        scheduledSlot: string;
        scheduledDay: string;
      }>,
    ) => {
      const updateMap = new Map(updates.map((u) => [u.taskId, u]));
      setTasks((prev) =>
        prev.map((task) => {
          const match = updateMap.get(task.id);
          if (!match) return task;
          return {
            ...task,
            priority: match.priority,
            scheduledSlot: match.scheduledSlot.slice(0, 80),
            scheduledDay: match.scheduledDay.slice(0, 40),
            updatedAt: new Date().toISOString(),
          };
        }),
      );

      if (user && updates.length > 0) {
        const batch = writeBatch(db);
        const existingIds = new Set(tasks.map((t) => t.id));
        let hasUpdates = false;
        for (const u of updates) {
          if (!existingIds.has(u.taskId)) continue;
          hasUpdates = true;
          batch.update(doc(db, 'users', user.uid, 'tasks', u.taskId), {
            priority: u.priority,
            scheduledSlot: u.scheduledSlot.slice(0, 80),
            scheduledDay: u.scheduledDay.slice(0, 40),
            updatedAt: serverTimestamp(),
          });
        }
        if (hasUpdates) {
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/tasks`);
          }
        }
      }
    },
    [tasks, user],
  );

  const logActivity = useCallback(
    async (entry: { tool: ActivityEntry['tool']; title: string; detail: string }) => {
      const cleanTitle = entry.title.trim().slice(0, 160);
      const cleanDetail = entry.detail.trim().slice(0, 240);
      if (!cleanTitle) return;

      if (user) {
        const actCol = collection(db, 'users', user.uid, 'activities');
        const newDocRef = doc(actCol);
        const path = `users/${user.uid}/activities/${newDocRef.id}`;
        try {
          await setDoc(newDocRef, {
            ownerId: user.uid,
            tool: entry.tool,
            title: cleanTitle,
            detail: cleanDetail,
            createdAt: serverTimestamp(),
          });
          setActivities((prev) => [
            {
              id: newDocRef.id,
              tool: entry.tool,
              title: cleanTitle,
              detail: cleanDetail,
              createdAt: new Date().toISOString(),
            },
            ...prev.slice(0, 19),
          ]);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        setActivities((prev) => [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tool: entry.tool,
            title: cleanTitle,
            detail: cleanDetail,
            createdAt: new Date().toISOString(),
          },
          ...prev.slice(0, 19),
        ]);
      }
    },
    [user],
  );

  const resetLocalWorkspace = useCallback(() => {
    const freshTasks = createStarterTasks();
    setPreferences(DEFAULT_PREFS);
    setTasks(freshTasks);
    setActivities([]);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(DEFAULT_PREFS));
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(freshTasks));
      localStorage.setItem(ACTIVITIES_STORAGE_KEY, JSON.stringify([]));
    } catch {
      // ignore
    }
    notify('info', 'Local workspace reset to default starter state.');
  }, [notify]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      user,
      authReady,
      isSyncingCloud,
      aiHealth,
      preferences,
      tasks,
      activities,
      toasts,
      notify,
      dismissToast,
      signInWithGoogle,
      signOutUser,
      updatePreferences,
      addTask,
      toggleTaskCompletion,
      deleteTask,
      applyScheduleToTasks,
      logActivity,
      resetLocalWorkspace,
      refreshAiHealth,
    }),
    [
      activities,
      addTask,
      aiHealth,
      applyScheduleToTasks,
      authReady,
      deleteTask,
      dismissToast,
      isSyncingCloud,
      logActivity,
      notify,
      preferences,
      refreshAiHealth,
      resetLocalWorkspace,
      signInWithGoogle,
      signOutUser,
      tasks,
      toasts,
      toggleTaskCompletion,
      updatePreferences,
      user,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
