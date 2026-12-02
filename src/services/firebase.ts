import { initializeApp, getApps } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  onValue,
  off,
  type DataSnapshot,
} from 'firebase/database';
import {
  getStorage,
  ref as storageRef,
  uploadString,
  getDownloadURL,
} from 'firebase/storage';
import type { Job, LensongCloudState, Member } from '../types/lensong';
import { INITIAL_CLOUD_STATE } from '../data/constants';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAp1h6HAH9J4npoaor8JsG8F9lE8sIXCmE',
  authDomain: 'lansong-47a61.firebaseapp.com',
  databaseURL: 'https://lansong-47a61-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'lansong-47a61',
  storageBucket: 'lansong-47a61.firebasestorage.app',
  messagingSenderId: '910535288458',
  appId: '1:910535288458:web:7a97037082a985db32af73',
  measurementId: 'G-KY4ZSKRY7L',
};

const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
export const db = getDatabase(app);
export const storage = getStorage(app);

export const CLOUD_BACKUP_KEY = 'lensong_cloud_backup_v1';
export const LOCAL_MEMBER_KEY = 'lensong_local_member_v1';

// Strip undefined values recursively because Firebase Realtime Database rejects undefined properties.
function sanitizeForRtdb<T>(value: T): T {
  if (value === null || value === undefined) {
    return null as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForRtdb(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizeForRtdb(v);
      }
    }
    return out as T;
  }
  return value;
}

// Normalize RTDB data back to strict shapes (RTDB drops empty arrays and empty objects).
export function normalizeCloudState(raw: Partial<LensongCloudState> | null | undefined): LensongCloudState {
  const src = raw || {};
  const jobs: Job[] = Array.isArray(src.jobs)
    ? src.jobs.filter(Boolean).map((j) => ({
        id: j.id || `LS-${Date.now()}`,
        contractType: j.contractType || 'SPOT_ONEWAY',
        payerEntity: j.payerEntity === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'CORP',
        origin: j.origin || 'สกลนคร',
        dest: j.dest || 'ชลบุรี',
        multiDrop: j.multiDrop || '',
        date: j.date || new Date().toISOString().split('T')[0],
        time: j.time || '08:00',
        truckType: j.truckType || '6 ล้อตู้ทึบ/คอก',
        reqVehicleType: j.reqVehicleType || j.truckType || '6 ล้อตู้ทึบ/คอก',
        reqVehicleDetail: j.reqVehicleDetail || '',
        reqMinWidth: j.reqMinWidth ?? null,
        reqMinLength: j.reqMinLength ?? null,
        reqMinHeight: j.reqMinHeight ?? null,
        cargoWeightTon: j.cargoWeightTon ?? null,
        cargo: j.cargo || '',
        freightFee: Number(j.freightFee || 0),
        benchmarkFee: Number(j.benchmarkFee || j.freightFee || 0),
        laborFee: Number(j.laborFee || 0),
        extraFee: Number(j.extraFee || 0),
        isUrgentBoost: Boolean(j.isUrgentBoost),
        paymentTerm: j.paymentTerm || 'ลงเสร็จโอน (COD)',
        shipperPhone: j.shipperPhone || '',
        status: j.status === 'ACCEPTED' ? 'ACCEPTED' : 'OPEN',
        driverName: j.driverName || '',
        driverPlate: j.driverPlate || '',
        trackingStage: Number(j.trackingStage || 0),
        timestamps: j.timestamps || {},
        unloadingTransferConfirmed: Boolean(j.unloadingTransferConfirmed),
        unloadingTransferTime: j.unloadingTransferTime || '',
        detentionSeconds: Number(j.detentionSeconds || 0),
        detentionRunning: Boolean(j.detentionRunning),
        counterOffers: Array.isArray(j.counterOffers) ? j.counterOffers.filter(Boolean) : [],
        evidence: j.evidence || {},
        driverRating: Number(j.driverRating || 0),
        chats: Array.isArray(j.chats) ? j.chats.filter(Boolean) : [],
      }))
    : INITIAL_CLOUD_STATE.jobs;

  const registeredMembers: Member[] = Array.isArray(src.registeredMembers)
    ? src.registeredMembers.filter(Boolean).map((m) => ({
        ...m,
        docs: m.docs || {},
        truckWidth: m.truckWidth ?? null,
        truckLength: m.truckLength ?? null,
        truckHeight: m.truckHeight ?? null,
        maxWeightTon: m.maxWeightTon ?? null,
        freeJobQuota: typeof m.freeJobQuota === 'number' ? m.freeJobQuota : 3,
        walletBalance: typeof m.walletBalance === 'number' ? m.walletBalance : 0,
        referralCount: Number(m.referralCount || 0),
      }))
    : [];

  return {
    adminRevenue: typeof src.adminRevenue === 'number' ? src.adminRevenue : INITIAL_CLOUD_STATE.adminRevenue,
    adminRevenueLogs: Array.isArray(src.adminRevenueLogs)
      ? src.adminRevenueLogs.filter(Boolean)
      : INITIAL_CLOUD_STATE.adminRevenueLogs,
    registeredMembers,
    shopConfig: src.shopConfig
      ? { ...INITIAL_CLOUD_STATE.shopConfig, ...src.shopConfig }
      : INITIAL_CLOUD_STATE.shopConfig,
    savedWarehouses: Array.isArray(src.savedWarehouses)
      ? src.savedWarehouses.filter(Boolean)
      : INITIAL_CLOUD_STATE.savedWarehouses,
    blacklistRecords: Array.isArray(src.blacklistRecords)
      ? src.blacklistRecords.filter(Boolean)
      : INITIAL_CLOUD_STATE.blacklistRecords,
    jobs,
    fleetTrucks: Array.isArray(src.fleetTrucks)
      ? src.fleetTrucks.filter(Boolean)
      : INITIAL_CLOUD_STATE.fleetTrucks,
    updatedAt: src.updatedAt,
    lastUpdatedBy: src.lastUpdatedBy,
  };
}

export function loadCloudBackup(): LensongCloudState | null {
  try {
    const raw = localStorage.getItem(CLOUD_BACKUP_KEY);
    if (!raw) return null;
    return normalizeCloudState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveLensongCloudState(stateObj: LensongCloudState): Promise<boolean> {
  const payload = sanitizeForRtdb({
    ...stateObj,
    updatedAt: Date.now(),
  });
  try {
    localStorage.setItem(CLOUD_BACKUP_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
  try {
    await set(ref(db, 'lensong/state'), payload);
    return true;
  } catch (err) {
    console.error('Firebase sync error:', err);
    return false;
  }
}

export function listenLensongCloudState(
  onDataCallback: (data: LensongCloudState, meta: { exists: boolean }) => void,
  onStatusCallback?: (connected: boolean) => void,
  onErrorCallback?: (error: Error) => void
): () => void {
  const stateRef = ref(db, 'lensong/state');
  const connectedRef = ref(db, '.info/connected');

  const handleStateSnapshot = (snapshot: DataSnapshot) => {
    if (snapshot.exists()) {
      const normalized = normalizeCloudState(snapshot.val());
      try {
        localStorage.setItem(CLOUD_BACKUP_KEY, JSON.stringify(normalized));
      } catch {
        // ignore
      }
      onDataCallback(normalized, { exists: true });
    } else {
      onDataCallback(normalizeCloudState(INITIAL_CLOUD_STATE), { exists: false });
    }
  };

  const handleConnectedSnapshot = (snapshot: DataSnapshot) => {
    if (onStatusCallback) {
      onStatusCallback(Boolean(snapshot.val()));
    }
  };

  onValue(
    stateRef,
    handleStateSnapshot,
    (error) => {
      console.error('Firebase RTDB listen error:', error);
      if (onStatusCallback) onStatusCallback(false);
      if (onErrorCallback) onErrorCallback(error);
    }
  );

  onValue(connectedRef, handleConnectedSnapshot);

  return () => {
    off(stateRef, 'value', handleStateSnapshot);
    off(connectedRef, 'value', handleConnectedSnapshot);
  };
}

export async function uploadLensongImage(
  folderName: string,
  fileName: string,
  dataUrl: string
): Promise<string> {
  const cleanFolder = folderName.replace(/[^a-zA-Z0-9/_-]/g, '_');
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileRef = storageRef(storage, `lensong/${cleanFolder}/${cleanName}`);
  await uploadString(fileRef, dataUrl, 'data_url');
  return await getDownloadURL(fileRef);
}

// Expose helpers on window for full compatibility with the user's integration contract
declare global {
  interface Window {
    saveLensongCloudState?: (stateObj: LensongCloudState) => Promise<boolean>;
    listenLensongCloudState?: (onDataCallback: (data: LensongCloudState) => void) => () => void;
    uploadLensongImage?: (folderName: string, fileName: string, dataUrl: string) => Promise<string>;
  }
}

if (typeof window !== 'undefined') {
  window.saveLensongCloudState = saveLensongCloudState;
  window.listenLensongCloudState = (cb) =>
    listenLensongCloudState((data) => {
      if (typeof cb === 'function') cb(data);
    });
  window.uploadLensongImage = uploadLensongImage;
}
