import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createDefaultWorkspace, createDemoTransactions } from './demoData';
import { deleteUserPilotEvents } from './analyticsLogger';
import { FinMateCategory, FinanceWorkspace, TransactionItem } from '../types/finance';

function localKey(uid: string): string {
  return `finmate_user_data_${uid}`;
}

interface LocalStoredState {
  workspace: FinanceWorkspace;
  transactions: TransactionItem[];
}

function readLocalState(uid: string): LocalStoredState | null {
  try {
    const raw = window.localStorage.getItem(localKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as LocalStoredState;
  } catch {
    return null;
  }
}

function writeLocalState(uid: string, state: LocalStoredState): void {
  try {
    window.localStorage.setItem(localKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadUserFinanceState(
  uid: string,
  canSyncFirestore: boolean,
): Promise<{ workspace: FinanceWorkspace; transactions: TransactionItem[]; isNewUser: boolean }> {
  if (!canSyncFirestore) {
    const existing = readLocalState(uid);
    if (existing) {
      return {
        workspace: existing.workspace,
        transactions: existing.transactions,
        isNewUser: false,
      };
    }
    const workspace = createDefaultWorkspace(uid);
    const transactions = createDemoTransactions(uid);
    writeLocalState(uid, { workspace, transactions });
    return { workspace, transactions, isNewUser: true };
  }

  const wsRef = doc(db, 'users', uid, 'workspace', 'main');
  let wsSnap;
  try {
    wsSnap = await getDoc(wsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/workspace/main`);
  }

  if (!wsSnap.exists()) {
    const workspace = createDefaultWorkspace(uid);
    const transactions = createDemoTransactions(uid);
    await saveWorkspaceState(uid, workspace, true);
    await seedTransactionsBatch(uid, transactions, true);
    return { workspace, transactions, isNewUser: true };
  }

  const rawWs = wsSnap.data() as Record<string, unknown>;
  const workspace: FinanceWorkspace = {
    uid,
    onboarded: Boolean(rawWs.onboarded),
    onboardingVersion: rawWs.onboardingVersion === 'B' ? 'B' : 'A',
    smsAccessGranted: Boolean(rawWs.smsAccessGranted),
    smsDeclineReason: (rawWs.smsDeclineReason as FinanceWorkspace['smsDeclineReason']) || '',
    monthlyAllowance: Number(rawWs.monthlyAllowance ?? 12000),
    allowanceCreditDay: Number(rawWs.allowanceCreditDay ?? 1),
    fixedExpenses: Number(rawWs.fixedExpenses ?? 0),
    otherIncome: Number(rawWs.otherIncome ?? 0),
    incomeSources: Array.isArray(rawWs.incomeSources)
      ? rawWs.incomeSources.map(String).slice(0, 5)
      : [],
    goalName: String(rawWs.goalName ?? 'Savings Goal'),
    goalTarget: Number(rawWs.goalTarget ?? 3000),
    goalSaved: Number(rawWs.goalSaved ?? 0),
    goalTargetDate: String(rawWs.goalTargetDate ?? new Date().toISOString().slice(0, 10)),
    priceBucket: rawWs.priceBucket === 149 ? 149 : 99,
    trialStarted: Boolean(rawWs.trialStarted),
    trialStartDate: String(rawWs.trialStartDate ?? ''),
    dailyBannerEnabled: Boolean(rawWs.dailyBannerEnabled),
    dailyReminderEnabled: Boolean(rawWs.dailyReminderEnabled),
    autoCatTotal: Number(rawWs.autoCatTotal ?? 0),
    autoCatMisses: Number(rawWs.autoCatMisses ?? 0),
  };

  let txSnap;
  try {
    txSnap = await getDocs(collection(db, 'users', uid, 'transactions'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
  }

  const transactions: TransactionItem[] = txSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id ?? d.id),
        uid,
        amount: Number(data.amount ?? 0),
        type: data.type === 'credit' ? 'credit' : 'debit',
        merchant: String(data.merchant ?? 'UPI Merchant'),
        vpa: String(data.vpa ?? ''),
        upiRef: String(data.upiRef ?? ''),
        category: (data.category as FinMateCategory) || 'Others',
        date: String(data.date ?? new Date().toISOString().slice(0, 10)),
        source: (data.source as TransactionItem['source']) || 'demo',
        rawAlert: data.rawAlert ? String(data.rawAlert) : undefined,
        wasCorrected: Boolean(data.wasCorrected),
      } satisfies TransactionItem;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return { workspace, transactions, isNewUser: false };
}

export async function saveWorkspaceState(
  uid: string,
  workspace: FinanceWorkspace,
  canSyncFirestore: boolean,
): Promise<void> {
  const existingLocal = readLocalState(uid);
  writeLocalState(uid, {
    workspace,
    transactions: existingLocal?.transactions ?? [],
  });

  if (!canSyncFirestore) return;

  const path = `users/${uid}/workspace/main`;
  const payload: Record<string, unknown> = {
    uid,
    onboarded: Boolean(workspace.onboarded),
    onboardingVersion: workspace.onboardingVersion,
    smsAccessGranted: Boolean(workspace.smsAccessGranted),
    smsDeclineReason: (workspace.smsDeclineReason || '').slice(0, 40),
    monthlyAllowance: Math.max(0, Number(workspace.monthlyAllowance) || 0),
    allowanceCreditDay: Math.max(1, Math.min(31, Math.round(workspace.allowanceCreditDay || 1))),
    fixedExpenses: Math.max(0, Number(workspace.fixedExpenses) || 0),
    otherIncome: Math.max(0, Number(workspace.otherIncome) || 0),
    incomeSources: workspace.incomeSources.slice(0, 5).map((s) => s.slice(0, 40)),
    goalName: workspace.goalName.slice(0, 80),
    goalTarget: Math.max(0, Number(workspace.goalTarget) || 0),
    goalSaved: Math.max(0, Number(workspace.goalSaved) || 0),
    goalTargetDate: workspace.goalTargetDate.slice(0, 20),
    priceBucket: workspace.priceBucket === 149 ? 149 : 99,
    trialStarted: Boolean(workspace.trialStarted),
    trialStartDate: (workspace.trialStartDate || '').slice(0, 32),
    dailyBannerEnabled: Boolean(workspace.dailyBannerEnabled),
    dailyReminderEnabled: Boolean(workspace.dailyReminderEnabled),
    autoCatTotal: Math.max(0, Math.round(workspace.autoCatTotal || 0)),
    autoCatMisses: Math.max(0, Math.round(workspace.autoCatMisses || 0)),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'workspace', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function seedTransactionsBatch(
  uid: string,
  transactions: TransactionItem[],
  canSyncFirestore: boolean,
): Promise<void> {
  if (!canSyncFirestore || transactions.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const tx of transactions) {
      const txPayload: Record<string, unknown> = {
        id: tx.id,
        uid,
        amount: tx.amount,
        type: tx.type,
        merchant: tx.merchant.slice(0, 120),
        vpa: tx.vpa.slice(0, 120),
        upiRef: tx.upiRef.slice(0, 64),
        category: tx.category,
        date: tx.date.slice(0, 20),
        source: tx.source,
        wasCorrected: Boolean(tx.wasCorrected),
        createdAt: serverTimestamp(),
      };
      if (tx.rawAlert) {
        txPayload.rawAlert = tx.rawAlert.slice(0, 400);
      }
      batch.set(doc(db, 'users', uid, 'transactions', tx.id), txPayload);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions`);
  }
}

export async function addUserTransaction(
  uid: string,
  tx: TransactionItem,
  allTransactions: TransactionItem[],
  workspace: FinanceWorkspace,
  canSyncFirestore: boolean,
): Promise<void> {
  writeLocalState(uid, { workspace, transactions: allTransactions });
  if (!canSyncFirestore) return;

  const payload: Record<string, unknown> = {
    id: tx.id,
    uid,
    amount: tx.amount,
    type: tx.type,
    merchant: tx.merchant.slice(0, 120),
    vpa: tx.vpa.slice(0, 120),
    upiRef: tx.upiRef.slice(0, 64),
    category: tx.category,
    date: tx.date.slice(0, 20),
    source: tx.source,
    wasCorrected: Boolean(tx.wasCorrected),
    createdAt: serverTimestamp(),
  };
  if (tx.rawAlert) {
    payload.rawAlert = tx.rawAlert.slice(0, 400);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'transactions', tx.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/transactions/${tx.id}`);
  }
}

export async function updateTransactionCategory(
  uid: string,
  txId: string,
  category: FinMateCategory,
  allTransactions: TransactionItem[],
  workspace: FinanceWorkspace,
  canSyncFirestore: boolean,
): Promise<void> {
  writeLocalState(uid, { workspace, transactions: allTransactions });
  if (!canSyncFirestore) return;

  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), {
      category,
      wasCorrected: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/transactions/${txId}`);
  }
}

export async function resetUserDemoData(
  uid: string,
  currentWorkspace: FinanceWorkspace,
  canSyncFirestore: boolean,
): Promise<{ workspace: FinanceWorkspace; transactions: TransactionItem[] }> {
  if (canSyncFirestore) {
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'transactions'));
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}/transactions`);
    }
  }

  const freshWs: FinanceWorkspace = {
    ...createDefaultWorkspace(uid),
    onboarded: true,
    onboardingVersion: currentWorkspace.onboardingVersion,
    smsAccessGranted: currentWorkspace.smsAccessGranted,
    priceBucket: currentWorkspace.priceBucket,
    dailyBannerEnabled: currentWorkspace.dailyBannerEnabled,
  };
  const freshTx = createDemoTransactions(uid);

  writeLocalState(uid, { workspace: freshWs, transactions: freshTx });
  await saveWorkspaceState(uid, freshWs, canSyncFirestore);
  await seedTransactionsBatch(uid, freshTx, canSyncFirestore);

  return { workspace: freshWs, transactions: freshTx };
}

export async function deleteAllUserData(
  uid: string,
  canSyncFirestore: boolean,
): Promise<{ workspace: FinanceWorkspace; transactions: TransactionItem[] }> {
  window.localStorage.removeItem(localKey(uid));
  await deleteUserPilotEvents(uid, canSyncFirestore);

  if (canSyncFirestore) {
    try {
      const txSnap = await getDocs(collection(db, 'users', uid, 'transactions'));
      if (!txSnap.empty) {
        const batch = writeBatch(db);
        txSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      await deleteDoc(doc(db, 'users', uid, 'workspace', 'main'));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }

  const blankWs: FinanceWorkspace = {
    ...createDefaultWorkspace(uid),
    onboarded: false,
    monthlyAllowance: 10000,
    fixedExpenses: 0,
    otherIncome: 0,
    incomeSources: [],
    goalName: '',
    goalTarget: 3000,
    goalSaved: 0,
    autoCatTotal: 0,
    autoCatMisses: 0,
  };

  writeLocalState(uid, { workspace: blankWs, transactions: [] });
  if (canSyncFirestore) {
    await saveWorkspaceState(uid, blankWs, true);
  }
  return { workspace: blankWs, transactions: [] };
}
