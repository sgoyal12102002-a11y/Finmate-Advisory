import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  OnboardingVersion,
  PilotEvent,
  PilotEventType,
  SmsDeclineReason,
} from '../types/finance';

const LOCAL_EVENTS_KEY = 'finmate_pilot_events_v1';

function readLocalEvents(): PilotEvent[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PilotEvent[]) : [];
  } catch {
    return [];
  }
}

function writeLocalEvents(events: PilotEvent[]): void {
  try {
    window.localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(events.slice(-500)));
  } catch {
    // Ignore storage quota errors
  }
}

export interface LogPilotEventInput {
  userId: string;
  canSyncFirestore: boolean;
  eventType: PilotEventType;
  onboardingVersion?: OnboardingVersion;
  declineReason?: SmsDeclineReason;
  priceShown?: 99 | 149;
  accuracyPercent?: number;
}

export async function logPilotEvent(input: LogPilotEventInput): Promise<PilotEvent> {
  const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const evt: PilotEvent = {
    id,
    userId: input.userId,
    eventType: input.eventType,
    onboardingVersion: input.onboardingVersion,
    declineReason: input.declineReason,
    priceShown: input.priceShown,
    accuracyPercent: input.accuracyPercent,
    timestampIso: new Date().toISOString(),
  };

  const existing = readLocalEvents();
  existing.push(evt);
  writeLocalEvents(existing);

  if (input.canSyncFirestore) {
    const payload: Record<string, unknown> = {
      id,
      userId: input.userId,
      eventType: input.eventType,
      createdAt: serverTimestamp(),
    };
    if (input.onboardingVersion) {
      payload.onboardingVersion = input.onboardingVersion;
    }
    if (input.declineReason) {
      payload.declineReason = input.declineReason;
    }
    if (input.priceShown === 99 || input.priceShown === 149) {
      payload.priceShown = input.priceShown;
    }
    if (typeof input.accuracyPercent === 'number' && Number.isFinite(input.accuracyPercent)) {
      payload.accuracyPercent = Number(input.accuracyPercent.toFixed(1));
    }

    try {
      await setDoc(doc(db, 'pilotEvents', id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pilotEvents/${id}`);
    }
  }

  return evt;
}

export async function fetchPilotEvents(
  userId: string,
  isAdminUser: boolean,
  canSyncFirestore: boolean,
): Promise<PilotEvent[]> {
  if (!canSyncFirestore) {
    return readLocalEvents().filter((e) => e.userId === userId);
  }

  try {
    const colRef = collection(db, 'pilotEvents');
    const q = isAdminUser
      ? query(colRef, limit(400))
      : query(colRef, where('userId', '==', userId), limit(400));
    const snap = await getDocs(q);
    const rows: PilotEvent[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: String(data.id ?? d.id),
        userId: String(data.userId ?? ''),
        eventType: data.eventType as PilotEventType,
        onboardingVersion: data.onboardingVersion as OnboardingVersion | undefined,
        declineReason: data.declineReason as SmsDeclineReason | undefined,
        priceShown:
          data.priceShown === 99 || data.priceShown === 149
            ? (data.priceShown as 99 | 149)
            : undefined,
        accuracyPercent:
          typeof data.accuracyPercent === 'number' ? data.accuracyPercent : undefined,
        timestampIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
      };
    });
    return rows.sort((a, b) => a.timestampIso.localeCompare(b.timestampIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'pilotEvents');
  }
}

export async function deleteUserPilotEvents(
  userId: string,
  canSyncFirestore: boolean,
): Promise<void> {
  const remaining = readLocalEvents().filter((e) => e.userId !== userId);
  writeLocalEvents(remaining);

  if (!canSyncFirestore) return;

  try {
    const q = query(
      collection(db, 'pilotEvents'),
      where('userId', '==', userId),
      limit(200),
    );
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'pilotEvents');
  }
}

export function exportPilotEventsCsv(events: PilotEvent[]): void {
  const header = [
    'id',
    'userId',
    'eventType',
    'onboardingVersion',
    'declineReason',
    'priceShown',
    'accuracyPercent',
    'timestampIso',
  ];
  const rows = events.map((e) =>
    [
      e.id,
      e.userId,
      e.eventType,
      e.onboardingVersion ?? '',
      e.declineReason ?? '',
      e.priceShown ?? '',
      e.accuracyPercent ?? '',
      e.timestampIso,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `finmate-pilot-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
