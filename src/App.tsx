import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  FleetTruck,
  Job,
  LensongCloudState,
  Member,
  MemberDocs,
  MemberRole,
  SavedWarehouse,
  ShopConfig,
  ViewTab,
} from './types/lensong';
import {
  INITIAL_CLOUD_STATE,
  compressImageFile,
  formatDetentionTime,
  getPlatformServiceFeeByTruck,
  getRecommendedFreightRate,
  getThaiDateTimeNow,
} from './data/constants';
import {
  LOCAL_MEMBER_KEY,
  listenLensongCloudState,
  loadCloudBackup,
  saveLensongCloudState,
  uploadLensongImage,
} from './services/firebase';
import {
  TRUCKLINK_JOBS_ALTER_SQL,
  TRUCKLINK_USERS_ALTER_SQL,
  createSupabaseConnection,
  loadSupabaseConfig,
  saveSupabaseConfig,
  syncJobsToSupabase,
  syncMemberToSupabase,
  type SupabaseConfig,
} from './services/supabase';
import { ShipperView } from './components/ShipperView';
import { CarrierView } from './components/CarrierView';
import { FleetMapView } from './components/FleetMapView';
import { ProfileTaxView } from './components/ProfileTaxView';
import {
  AddTruckModal,
  AdminModal,
  AdminPasswordModal,
  AuthModal,
  AutoTaxVoucherModal,
  BlacklistReportModal,
  CloudSyncModal,
  CounterOfferModal,
  ImagePreviewModal,
  JobChatModal,
  RulesModal,
  TaxKycModal,
  TopupModal,
} from './components/Modals';

interface LocalSession {
  currentMember: Member | null;
  freeJobQuota: number;
  carrierWallet: number;
}

function loadLocalSession(): LocalSession {
  try {
    const raw = localStorage.getItem(LOCAL_MEMBER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        currentMember: parsed.currentMember || null,
        freeJobQuota: typeof parsed.freeJobQuota === 'number' ? parsed.freeJobQuota : 3,
        carrierWallet: typeof parsed.carrierWallet === 'number' ? parsed.carrierWallet : 0,
      };
    }
  } catch {
    // ignore
  }
  return { currentMember: null, freeJobQuota: 3, carrierWallet: 0 };
}

function saveLocalSession(session: LocalSession) {
  try {
    localStorage.setItem(LOCAL_MEMBER_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export default function App() {
  const initialCloud = useRef<LensongCloudState>(loadCloudBackup() || INITIAL_CLOUD_STATE);
  const initialSession = useRef<LocalSession>(loadLocalSession());

  const [cloudState, setCloudState] = useState<LensongCloudState>(initialCloud.current);
  const cloudStateRef = useRef<LensongCloudState>(initialCloud.current);

  const [currentMember, setCurrentMember] = useState<Member | null>(
    initialSession.current.currentMember
  );
  const currentMemberRef = useRef<Member | null>(initialSession.current.currentMember);

  const [freeJobQuota, setFreeJobQuota] = useState<number>(initialSession.current.freeJobQuota);
  const [carrierWallet, setCarrierWallet] = useState<number>(initialSession.current.carrierWallet);

  const [activeTab, setActiveTab] = useState<ViewTab>('shipper');
  const [selectedMapJobId, setSelectedMapJobId] = useState<string>(
    initialCloud.current.jobs[0]?.id || 'LS-2601'
  );
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [isSupabaseConnected, setIsSupabaseConnected] = useState<boolean>(false);
  const supabaseClientRef = useRef<SupabaseClient | null>(null);
  const [bellAlertEnabled, setBellAlertEnabled] = useState<boolean>(true);
  const bellAlertRef = useRef<boolean>(true);

  const [toast, setToast] = useState<{
    open: boolean;
    title: string;
    msg: string;
    type: 'success' | 'error';
  }>({ open: false, title: '', msg: '', type: 'success' });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modal states
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [kycModalOpen, setKycModalOpen] = useState(false);
  const [kycRoleOverride, setKycRoleOverride] = useState<MemberRole | null>(null);
  const [chatJobId, setChatJobId] = useState<string | null>(null);
  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupSlipUrl, setTopupSlipUrl] = useState('');
  const [uploadingTopupSlip, setUploadingTopupSlip] = useState(false);
  const [addTruckModalOpen, setAddTruckModalOpen] = useState(false);
  const [bidJobId, setBidJobId] = useState<string | null>(null);
  const [blacklistModalOpen, setBlacklistModalOpen] = useState(false);
  const [voucherState, setVoucherState] = useState<{
    jobId: string | null;
    docType: '50TAWI' | 'RECEIPT';
  }>({ jobId: null, docType: '50TAWI' });
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [adminPwdModalOpen, setAdminPwdModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ url: string | null; title: string }>({
    url: null,
    title: '',
  });

  // Upload indicators
  const [uploadingEvidenceKey, setUploadingEvidenceKey] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null);

  const pendingActionRef = useRef<{
    roleNeeded: MemberRole;
    callback: () => void;
  } | null>(null);

  const seenJobIdsRef = useRef<Set<string>>(new Set(initialCloud.current.jobs.map((j) => j.id)));
  const hasHydratedFromCloudRef = useRef(false);

  const showToast = useCallback(
    (title: string, msg: string, type: 'success' | 'error' = 'success') => {
      setToast({ open: true, title, msg, type });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast((prev) => ({ ...prev, open: false }));
      }, 3400);
    },
    []
  );

  const playNotificationBell = useCallback(() => {
    if (!bellAlertRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // ignore WebAudio autoplay restrictions
    }
  }, []);

  // Persist local member session whenever member/quota/wallet changes
  useEffect(() => {
    currentMemberRef.current = currentMember;
    saveLocalSession({ currentMember, freeJobQuota, carrierWallet });
  }, [currentMember, freeJobQuota, carrierWallet]);

  // Commit state optimistically + push to Firebase Realtime Database (+ Supabase if connected)
  const commitCloudState = useCallback(
    (updater: (prev: LensongCloudState) => LensongCloudState) => {
      const next = updater(cloudStateRef.current);
      cloudStateRef.current = next;
      setCloudState(next);
      saveLensongCloudState(next).then((ok) => {
        if (!ok) {
          setSyncError('ไม่สามารถเขียนข้อมูลขึ้น Firebase RTDB ได้ (ตรวจสอบสิทธิ์หรืออินเทอร์เน็ต)');
        } else {
          setSyncError(null);
        }
      });
      if (supabaseClientRef.current) {
        syncJobsToSupabase(supabaseClientRef.current, next.jobs);
      }
      return next;
    },
    []
  );

  // Initialize Supabase connection on load if saved
  useEffect(() => {
    if (!supabaseConfig.url || !supabaseConfig.key) return;
    const client = createSupabaseConnection(supabaseConfig);
    if (!client) return;
    client
      .from('trucklink_jobs')
      .select('id')
      .limit(1)
      .then(({ error }) => {
        if (!error) {
          supabaseClientRef.current = client;
          setIsSupabaseConnected(true);
        }
      });
  }, [supabaseConfig]);

  // Subscribe to Firebase Realtime Database (lensong/state)
  useEffect(() => {
    const unsubscribe = listenLensongCloudState(
      (data, meta) => {
        if (!meta.exists) {
          // Seed RTDB on very first initialization
          saveLensongCloudState(cloudStateRef.current);
          hasHydratedFromCloudRef.current = true;
          return;
        }

        // Detect newly posted jobs arriving from other devices
        if (hasHydratedFromCloudRef.current) {
          const incomingNewJobs = data.jobs.filter((j) => !seenJobIdsRef.current.has(j.id));
          if (incomingNewJobs.length > 0) {
            playNotificationBell();
            const newest = incomingNewJobs[0];
            showToast(
              `🔔 มีงานใหม่เข้ากระดาน! (${newest.id})`,
              `${newest.origin} ➔ ${newest.dest} • ฿${newest.freightFee.toLocaleString()}`
            );
          }
        }
        seenJobIdsRef.current = new Set(data.jobs.map((j) => j.id));
        hasHydratedFromCloudRef.current = true;

        cloudStateRef.current = data;
        setCloudState(data);
        setSyncError(null);

        // Reconcile logged-in member with cloud registeredMembers (e.g. admin approval, referral bonus)
        const activeMem = currentMemberRef.current;
        if (activeMem) {
          const cloudMatch = data.registeredMembers.find((m) => m.id === activeMem.id);
          if (cloudMatch) {
            setCurrentMember(cloudMatch);
            if (typeof cloudMatch.freeJobQuota === 'number') {
              setFreeJobQuota(cloudMatch.freeJobQuota);
            }
          }
        }
      },
      (connected) => {
        setIsFirebaseConnected(connected);
      },
      (err) => {
        setSyncError(err.message || 'Firebase listen error');
      }
    );

    return unsubscribe;
  }, [playNotificationBell, showToast]);

  // Live detention clock ticker for active running timers
  const hasRunningTimer = cloudState.jobs.some((j) => j.detentionRunning);
  useEffect(() => {
    if (!hasRunningTimer) return;
    const timer = setInterval(() => {
      setCloudState((prev) => {
        const next: LensongCloudState = {
          ...prev,
          jobs: prev.jobs.map((j) =>
            j.detentionRunning ? { ...j, detentionSeconds: (j.detentionSeconds || 0) + 1 } : j
          ),
        };
        cloudStateRef.current = next;
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [hasRunningTimer]);

  const toggleBellNotification = () => {
    const next = !bellAlertEnabled;
    setBellAlertEnabled(next);
    bellAlertRef.current = next;
    if (next) {
      playNotificationBell();
      showToast('เปิดเสียงกระดิ่งแจ้งเตือนแล้ว', 'แจ้งเตือนทันทีเมื่อมีงานใหม่เข้าในระบบ แล่นส่ง');
    } else {
      showToast('ปิดเสียงกระดิ่งชั่วคราวแล้ว', 'กดไอคอนกระดิ่งอีกครั้งเพื่อเปิดเสียง');
    }
  };

  const ensureTaxKycReady = (roleNeeded: MemberRole, callback: () => void): boolean => {
    if (!currentMemberRef.current) {
      pendingActionRef.current = { roleNeeded, callback };
      setAuthModalOpen(true);
      showToast('กรุณาเข้าสู่ระบบก่อน', 'กดสมัครด่วนด้วย LINE รับสิทธิ์ฟรี 3 ครั้ง', 'error');
      return false;
    }
    if (!currentMemberRef.current.taxVerified) {
      pendingActionRef.current = { roleNeeded, callback };
      setKycRoleOverride(roleNeeded);
      setKycModalOpen(true);
      showToast(
        'ยืนยันหลักฐานภาษีครั้งเดียว',
        'กรอกเลข 13 หลักและแนบบัตรประชาชนก่อนดำเนินการ',
        'error'
      );
      return false;
    }
    return true;
  };

  // Auth handlers
  const handleQuickLineLogin = (role: MemberRole) => {
    const roleNames: Record<MemberRole, string> = {
      DRIVER: 'สมชาย LINE ขนส่ง',
      FLEET: 'บจก. สกลนครโลจิสติกส์',
      SHIPPER: 'โรงงานแปรรูปอีสาน',
    };
    const myRefCode = `LS-${Math.floor(1000 + Math.random() * 9000)}`;
    const newMember: Member = {
      id: `LINE-${Date.now()}`,
      role,
      name: roleNames[role] || 'สมาชิก LINE แล่นส่ง',
      phone: '',
      taxId: '',
      taxVerified: false,
      freeJobQuota: 3,
      walletBalance: carrierWallet,
      referralCode: myRefCode,
      referralCount: 0,
      docs: {},
    };
    setFreeJobQuota(3);
    setCurrentMember(newMember);
    commitCloudState((prev) => ({
      ...prev,
      registeredMembers: [newMember, ...prev.registeredMembers],
    }));
    setAuthModalOpen(false);
    showToast('เข้าสู่ระบบด้วย LINE สำเร็จ!', 'รับสิทธิ์กดรับงานฟรี 3 ครั้งทันที');
    if (pendingActionRef.current) {
      setKycRoleOverride(pendingActionRef.current.roleNeeded);
      setKycModalOpen(true);
    }
  };

  const handleMemberRegister = (name: string, phone: string, usedRef: string) => {
    const cleanDigits = phone.replace(/\D/g, '').slice(-4);
    const myRefCode = `LS-${cleanDigits || Math.floor(1000 + Math.random() * 9000)}`;
    const newMember: Member = {
      id: `MEM-${Date.now()}`,
      role: 'DRIVER',
      name,
      phone,
      taxId: '',
      taxVerified: false,
      freeJobQuota: 3,
      walletBalance: carrierWallet,
      referralCode: myRefCode,
      referralCount: 0,
      docs: {},
    };
    setFreeJobQuota(3);
    setCurrentMember(newMember);
    commitCloudState((prev) => {
      const updatedMembers = prev.registeredMembers.map((m) =>
        usedRef && m.referralCode === usedRef
          ? {
              ...m,
              freeJobQuota: (m.freeJobQuota || 0) + 1,
              referralCount: (m.referralCount || 0) + 1,
            }
          : m
      );
      return {
        ...prev,
        registeredMembers: [newMember, ...updatedMembers],
      };
    });
    setAuthModalOpen(false);
    showToast('เปิดบัญชีสำเร็จ!', 'รับสิทธิ์กดรับงานฟรี 3 ครั้งทันที');
    if (pendingActionRef.current) {
      setKycRoleOverride(pendingActionRef.current.roleNeeded);
      setKycModalOpen(true);
    }
  };

  const handleShareInvite = () => {
    const nextQuota = freeJobQuota + 1;
    setFreeJobQuota(nextQuota);
    if (currentMember) {
      const updatedMember: Member = {
        ...currentMember,
        freeJobQuota: nextQuota,
        referralCount: (currentMember.referralCount || 0) + 1,
      };
      setCurrentMember(updatedMember);
      commitCloudState((prev) => ({
        ...prev,
        registeredMembers: prev.registeredMembers.map((m) =>
          m.id === updatedMember.id ? updatedMember : m
        ),
      }));
    }
    showToast(
      'รับสิทธิ์กดรับงานฟรี +1 ครั้ง!',
      `แชร์เชิญเพื่อนเข้า LINE แล้ว (เหลือฟรี ${nextQuota} ครั้ง)`
    );
  };

  // Profile Avatar & KYC Uploads to Firebase Storage
  const handleUploadAvatar = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const compressed = await compressImageFile(file, 640);
      const baseMember: Member = currentMember || {
        id: `USER-${Date.now()}`,
        role: 'DRIVER',
        name: 'ผู้ใช้งาน แล่นส่ง',
        phone: '',
        taxId: '',
        taxVerified: false,
        freeJobQuota,
        referralCode: 'LS-8899',
        referralCount: 0,
        docs: {},
      };
      let finalUrl = compressed;
      try {
        finalUrl = await uploadLensongImage(
          'avatars',
          `${baseMember.id}_${Date.now()}.jpg`,
          compressed
        );
      } catch (err) {
        console.warn('Storage avatar upload fallback:', err);
      }

      const updated: Member = { ...baseMember, avatarUrl: finalUrl };
      setCurrentMember(updated);
      commitCloudState((prev) => {
        const exists = prev.registeredMembers.some((m) => m.id === updated.id);
        return {
          ...prev,
          registeredMembers: exists
            ? prev.registeredMembers.map((m) => (m.id === updated.id ? updated : m))
            : [updated, ...prev.registeredMembers],
        };
      });
      showToast('อัปเดตรูปโปรไฟล์ขึ้น Cloud แล้ว!', 'ซิงก์รูปภาพโปรไฟล์ของคุณเรียบร้อย');
    } catch {
      showToast('อัปโหลดรูปไม่สำเร็จ', 'กรุณาเลือกรูปภาพใหม่อีกครั้ง', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUploadKycDoc = async (docKey: keyof MemberDocs, file: File) => {
    if (!currentMember) return;
    setUploadingDocKey(docKey);
    try {
      const watermarked = await compressImageFile(
        file,
        1200,
        'ใช้สำหรับยืนยันตัวตนกับ แล่นส่ง (lensong) เท่านั้น'
      );
      let finalUrl = watermarked;
      try {
        finalUrl = await uploadLensongImage(
          `kyc/${currentMember.id}`,
          `${docKey}_${Date.now()}.jpg`,
          watermarked
        );
      } catch (err) {
        console.warn('Storage KYC upload fallback:', err);
      }

      const updated: Member = {
        ...currentMember,
        docs: { ...(currentMember.docs || {}), [docKey]: finalUrl },
      };
      setCurrentMember(updated);
      commitCloudState((prev) => ({
        ...prev,
        registeredMembers: prev.registeredMembers.map((m) =>
          m.id === updated.id ? updated : m
        ),
      }));
      showToast(
        'ประทับลายน้ำ PDPA & อัปโหลดขึ้น Cloud แล้ว',
        'ป้องกันการนำรูปเอกสารไปแอบอ้างใช้งานนอกระบบ'
      );
    } catch {
      showToast('อัปโหลดเอกสารไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง', 'error');
    } finally {
      setUploadingDocKey(null);
    }
  };

  const handleSaveKyc = (payload: Partial<Member>) => {
    if (!currentMember) return;
    const updated: Member = {
      ...currentMember,
      ...payload,
      taxVerified: true,
    };
    setCurrentMember(updated);
    commitCloudState((prev) => {
      const exists = prev.registeredMembers.some((m) => m.id === updated.id);
      return {
        ...prev,
        registeredMembers: exists
          ? prev.registeredMembers.map((m) => (m.id === updated.id ? updated : m))
          : [updated, ...prev.registeredMembers],
      };
    });
    setKycModalOpen(false);
    setKycRoleOverride(null);
    if (supabaseClientRef.current) {
      syncMemberToSupabase(supabaseClientRef.current, updated);
    }
    showToast('บันทึกข้อมูลโปรไฟล์ & หลักฐานแล้ว!', 'อัปเดตข้อมูลและปลดล็อกสิทธิ์ใช้งานเรียบร้อย');

    if (pendingActionRef.current) {
      const cb = pendingActionRef.current.callback;
      pendingActionRef.current = null;
      cb();
    }
  };

  const handleSwitchMemberRole = (newRole: MemberRole) => {
    if (!currentMember) {
      setAuthModalOpen(true);
      return;
    }
    const updated: Member = { ...currentMember, role: newRole };
    setCurrentMember(updated);
    commitCloudState((prev) => ({
      ...prev,
      registeredMembers: prev.registeredMembers.map((m) =>
        m.id === updated.id ? updated : m
      ),
    }));
    showToast(
      newRole === 'SHIPPER'
        ? 'สลับเป็นโหมดผู้จ้างงานแล้ว'
        : 'สลับเป็นโหมดผู้รับจ้าง / คนขับแล้ว',
      'หน้าโปรไฟล์และข้อมูลสำคัญถูกปรับตามบทบาทของคุณ'
    );
  };

  // Job operations
  const handleCreateJob = (payload: {
    contractType: string;
    payerEntity: 'CORP' | 'INDIVIDUAL';
    origin: string;
    dest: string;
    multiDrop: string;
    date: string;
    time: string;
    truckType: string;
    reqVehicleType: string;
    reqVehicleDetail: string;
    reqMinWidth: number | null;
    reqMinLength: number | null;
    reqMinHeight: number | null;
    cargoWeightTon: number | null;
    cargo: string;
    freightFee: number;
    laborFee: number;
    extraFee: number;
    isUrgentBoost: boolean;
    paymentTerm: string;
    shipperPhone: string;
  }) => {
    const execute = () => {
      const { recommended } = getRecommendedFreightRate(
        payload.origin,
        payload.dest,
        payload.truckType,
        payload.contractType
      );
      const jobId = `LS-${Math.floor(2603 + Math.random() * 7000)}`;
      seenJobIdsRef.current.add(jobId);

      const newJob: Job = {
        id: jobId,
        ...payload,
        benchmarkFee: recommended,
        status: 'OPEN',
        driverName: '',
        driverPlate: '',
        trackingStage: 0,
        timestamps: {},
        unloadingTransferConfirmed: false,
        detentionSeconds: 0,
        detentionRunning: false,
        counterOffers: [],
        evidence: {},
        driverRating: 0,
        chats: [
          {
            sender: 'ระบบ แล่นส่ง (lensong)',
            text: 'เปิดห้องแชทประสานงานเรียบร้อยแล้ว',
            time: 'เมื่อสักครู่',
          },
        ],
      };

      commitCloudState((prev) => ({
        ...prev,
        adminRevenue: prev.adminRevenue + (payload.isUrgentBoost ? 150 : 0),
        adminRevenueLogs: payload.isUrgentBoost
          ? [
              {
                id: `LS-REV-${Date.now()}`,
                jobId,
                type: 'ปักหมุดงานด่วน Boost',
                fee: 150,
                date: new Date().toISOString().split('T')[0],
              },
              ...prev.adminRevenueLogs,
            ]
          : prev.adminRevenueLogs,
        jobs: [newJob, ...prev.jobs],
      }));

      playNotificationBell();
      showToast(
        payload.isUrgentBoost ? '🚀 โพสต์งานด่วนพิเศษสำเร็จ!' : 'โพสต์ใบงาน แล่นส่ง สำเร็จ!',
        `รหัส ${newJob.id} (${newJob.origin} ➔ ${newJob.dest}) ซิงก์ขึ้น Cloud แล้ว`
      );
    };

    if (!ensureTaxKycReady('SHIPPER', execute)) return;
    execute();
  };

  const handleSaveWarehouse = (wh: SavedWarehouse) => {
    commitCloudState((prev) => ({
      ...prev,
      savedWarehouses: [wh, ...prev.savedWarehouses],
    }));
    showToast('บันทึกคลังสินค้าประจำแล้ว', wh.name);
  };

  const handleConfirmAutoMatchedTruck = (jobId: string, truckId: string) => {
    const truck = cloudStateRef.current.fleetTrucks.find((t) => t.id === truckId);
    if (!truck) return;
    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'ACCEPTED',
              driverName: `จับคู่อัตโนมัติ (${truck.plate})`,
              driverPlate: truck.plate,
            }
          : j
      ),
      fleetTrucks: prev.fleetTrucks.map((t) =>
        t.id === truckId ? { ...t, status: 'BUSY' } : t
      ),
    }));
    showToast('จับคู่รถอัตโนมัติสำเร็จ!', `ล็อกคิวรถ ${truck.plate} ให้ใบงาน ${jobId}`);
  };

  const handleSubmitCounterOffer = (jobId: string, offerAmount: number, reason: string) => {
    const mem = currentMemberRef.current;
    const plate =
      (mem && mem.truckPlate) ||
      cloudStateRef.current.fleetTrucks[0]?.plate ||
      '70-4589 สกลนคร';

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              counterOffers: [
                {
                  id: `BID-${Date.now()}`,
                  driverName: mem ? mem.name : 'คนขับรถร่วม แล่นส่ง',
                  driverPlate: plate,
                  offerAmount,
                  reason,
                  time: getThaiDateTimeNow(),
                },
                ...(j.counterOffers || []),
              ],
            }
          : j
      ),
    }));
    setBidJobId(null);
    showToast(
      'ส่งราคาต่อรองสำเร็จ!',
      `เสนอราคา ฿${offerAmount.toLocaleString()} ให้ผู้จ้างพิจารณาแล้ว`
    );
  };

  const handleAcceptCounterOffer = (jobId: string, bidId: string) => {
    const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
    const bid = job?.counterOffers.find((b) => b.id === bidId);
    if (!job || !bid) return;

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              freightFee: bid.offerAmount,
              status: 'ACCEPTED',
              driverName: bid.driverName,
              driverPlate: bid.driverPlate,
              trackingStage: 0,
            }
          : j
      ),
    }));
    showToast(
      'ตกลงราคาต่อรอง & ปิดดีลสำเร็จ!',
      `ยืนยันราคา ฿${bid.offerAmount.toLocaleString()} กับรถ ${bid.driverPlate}`
    );
  };

  const handleAcceptJob = (jobId: string) => {
    const execute = () => {
      const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
      if (!job || job.status !== 'OPEN') return;

      const serviceFee = getPlatformServiceFeeByTruck(job.truckType);
      let nextQuota = freeJobQuota;
      let nextWallet = carrierWallet;
      let revenueAdded = 0;

      if (nextQuota > 0) {
        nextQuota -= 1;
        setFreeJobQuota(nextQuota);
      } else if (nextWallet >= serviceFee) {
        nextWallet -= serviceFee;
        setCarrierWallet(nextWallet);
        revenueAdded = serviceFee;
      } else {
        showToast(
          `เครดิตไม่พอ (ค่าบริการ ${job.truckType} ฿${serviceFee})`,
          'เชิญเพื่อนใน LINE รับฟรี +1 ครั้ง หรือเติมเครดิต',
          'error'
        );
        setTopupModalOpen(true);
        return;
      }

      const mem = currentMemberRef.current;
      if (mem) {
        const updatedMem = { ...mem, freeJobQuota: nextQuota, walletBalance: nextWallet };
        setCurrentMember(updatedMem);
      }

      const plate =
        (mem && mem.truckPlate) ||
        cloudStateRef.current.fleetTrucks[0]?.plate ||
        '70-4589 สกลนคร';

      const targetTruck =
        cloudStateRef.current.fleetTrucks.find(
          (t) => t.status === 'READY' && t.kind === job.truckType
        ) || cloudStateRef.current.fleetTrucks[0];

      commitCloudState((prev) => ({
        ...prev,
        adminRevenue: prev.adminRevenue + revenueAdded,
        adminRevenueLogs:
          revenueAdded > 0
            ? [
                {
                  id: `LS-REV-${Date.now()}`,
                  jobId: job.id,
                  type: `ค่าเปิดดีล ${job.truckType}`,
                  fee: revenueAdded,
                  date: new Date().toISOString().split('T')[0],
                },
                ...prev.adminRevenueLogs,
              ]
            : prev.adminRevenueLogs,
        registeredMembers: mem
          ? prev.registeredMembers.map((m) =>
              m.id === mem.id
                ? { ...m, freeJobQuota: nextQuota, walletBalance: nextWallet }
                : m
            )
          : prev.registeredMembers,
        jobs: prev.jobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: 'ACCEPTED',
                driverName: mem ? mem.name : 'คนขับรถร่วม แล่นส่ง',
                driverPlate: plate,
                trackingStage: 0,
              }
            : j
        ),
        fleetTrucks: targetTruck
          ? prev.fleetTrucks.map((t) =>
              t.id === targetTruck.id ? { ...t, status: 'BUSY' } : t
            )
          : prev.fleetTrucks,
      }));

      playNotificationBell();
      showToast('รับงานสำเร็จ!', `ปลดล็อกเบอร์ผู้จ้าง: ${job.shipperPhone}`);
    };

    if (!ensureTaxKycReady('DRIVER', execute)) return;
    execute();
  };

  const handleToggleDetentionTimer = (jobId: string) => {
    const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
    if (!job) return;
    const nextRunning = !job.detentionRunning;

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId ? { ...j, detentionRunning: nextRunning } : j
      ),
    }));

    if (nextRunning) {
      showToast('เริ่มจับเวลารอขึ้น-ลงสินค้าแล้ว', 'หากรอเกิน 3 ชม. คิดค่าเสียเวลา 300 บ./ชม.');
    } else {
      showToast(
        'หยุดจับเวลารอคิวแล้ว',
        `เวลารอสะสม ${formatDetentionTime(job.detentionSeconds)}`
      );
    }
  };

  const handleAdvanceStage = (jobId: string, nextStage: number) => {
    const stamp = getThaiDateTimeNow();
    const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
    if (!job) return;

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => {
        if (j.id !== jobId) return j;
        const ts = { ...(j.timestamps || {}) };
        if (nextStage === 1) ts.loadingStart = stamp;
        if (nextStage === 2) ts.loadingEnd = stamp;
        if (nextStage === 3) ts.inTransit = stamp;
        if (nextStage === 4) ts.unloadingStart = stamp;
        if (nextStage === 5) ts.unloadingEnd = stamp;
        return {
          ...j,
          trackingStage: nextStage,
          timestamps: ts,
          detentionRunning: nextStage === 5 ? false : j.detentionRunning,
        };
      }),
      fleetTrucks:
        nextStage === 5
          ? prev.fleetTrucks.map((t, idx) =>
              t.plate === job.driverPlate || idx === 0
                ? { ...t, status: 'READY', location: job.dest }
                : t
            )
          : prev.fleetTrucks,
    }));

    showToast('บันทึกเวลาเดินรถสำเร็จ', `ขั้นที่ ${nextStage}: ${stamp}`);
  };

  const handleConfirmUnloadingTransfer = (jobId: string) => {
    const stamp = getThaiDateTimeNow();
    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? { ...j, unloadingTransferConfirmed: true, unloadingTransferTime: stamp }
          : j
      ),
    }));
    showToast(
      'ยืนยันโอนเงินลงเสร็จเรียบร้อย!',
      `แจ้งคนขับใบงาน ${jobId} เพื่อปิดงานและส่งมอบใบรับของแล้ว`
    );
  };

  const handleUploadEvidence = async (
    jobId: string,
    evidenceType: 'slipTransfer' | 'epod',
    file: File
  ) => {
    const key = `${jobId}-${evidenceType}`;
    setUploadingEvidenceKey(key);
    try {
      const compressed = await compressImageFile(file, 1280);
      let finalUrl = compressed;
      try {
        finalUrl = await uploadLensongImage(
          `evidence/${jobId}`,
          `${evidenceType}_${Date.now()}.jpg`,
          compressed
        );
      } catch (err) {
        console.warn('Storage evidence upload fallback:', err);
      }

      const uploadedAt = getThaiDateTimeNow();
      commitCloudState((prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                evidence: {
                  ...(j.evidence || {}),
                  [evidenceType]: { image: finalUrl, uploadedAt },
                },
              }
            : j
        ),
      }));

      showToast(
        'อัปโหลดหลักฐานขึ้น Firebase Storage สำเร็จ!',
        `ผูก${evidenceType === 'slipTransfer' ? 'สลิปโอนเงิน' : 'ใบรับของ e-POD'}เข้าใบงาน ${jobId} แล้ว`
      );
    } catch {
      showToast('อัปโหลดหลักฐานไม่สำเร็จ', 'กรุณาเลือกรูปภาพใหม่อีกครั้ง', 'error');
    } finally {
      setUploadingEvidenceKey(null);
    }
  };

  const handleRateDriver = (jobId: string, stars: number) => {
    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, driverRating: stars } : j)),
    }));
    showToast(`ให้คะแนน ${stars} ดาวสำเร็จ!`, 'บันทึกคะแนนประเมินคนขับในระบบ แล่นส่ง แล้ว');
  };

  // Chat handlers
  const handleSendChatMessage = (jobId: string, rawText: string) => {
    const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
    if (!job) return;
    let msg = rawText;
    if (job.status === 'OPEN' && /(0\d{8,9}|line|ไอดี)/i.test(msg)) {
      msg = '[ระบบ แล่นส่ง สงวนเบอร์โทร/LINE จนกว่าจะยืนยันรับงาน]';
      showToast('สงวนเบอร์โทรก่อนรับงาน', 'เบอร์โทรจะปลดล็อกอัตโนมัติเมื่อกดรับงาน', 'error');
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const sender = currentMember ? currentMember.name : 'ผู้ใช้งาน';

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? { ...j, chats: [...(j.chats || []), { sender, text: msg, time: hhmm }] }
          : j
      ),
    }));
  };

  const handleSendGpsPin = (jobId: string) => {
    const job = cloudStateRef.current.jobs.find((j) => j.id === jobId);
    if (!job) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    const sender = currentMember ? currentMember.name : 'พิกัด GPS';

    commitCloudState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              chats: [
                ...(j.chats || []),
                {
                  sender,
                  text: `📍 ส่งหมุดพิกัด GPS: (${job.origin} ➔ ${job.dest})`,
                  time: hhmm,
                },
              ],
            }
          : j
      ),
    }));
  };

  // Topup with Firebase Storage slip upload
  const handleSelectTopupSlip = async (file: File) => {
    setUploadingTopupSlip(true);
    try {
      const compressed = await compressImageFile(file, 1080);
      let finalUrl = compressed;
      try {
        finalUrl = await uploadLensongImage('slips', `topup_${Date.now()}.jpg`, compressed);
      } catch (err) {
        console.warn('Storage slip upload fallback:', err);
      }
      setTopupSlipUrl(finalUrl);
      showToast('แนบสลิปเรียบร้อยแล้ว', 'กดยืนยันเติมเครดิตด้านล่าง');
    } catch {
      showToast('อ่านรูปสลิปไม่สำเร็จ', 'กรุณาลองใหม่อีกครั้ง', 'error');
    } finally {
      setUploadingTopupSlip(false);
    }
  };

  const handleConfirmTopup = (amount: number) => {
    const nextWallet = carrierWallet + amount;
    setCarrierWallet(nextWallet);
    const mem = currentMemberRef.current;
    if (mem) {
      setCurrentMember({ ...mem, walletBalance: nextWallet });
    }
    commitCloudState((prev) => ({
      ...prev,
      adminRevenue: prev.adminRevenue + amount,
      adminRevenueLogs: [
        {
          id: `LS-REV-${Date.now()}`,
          jobId: 'TOPUP-QR',
          type: 'เติมเครดิตผ่าน QR พร้อมเพย์',
          fee: amount,
          date: new Date().toISOString().split('T')[0],
          slipUrl: topupSlipUrl || undefined,
        },
        ...prev.adminRevenueLogs,
      ],
      registeredMembers: mem
        ? prev.registeredMembers.map((m) =>
            m.id === mem.id ? { ...m, walletBalance: nextWallet } : m
          )
        : prev.registeredMembers,
    }));
    setTopupSlipUrl('');
    setTopupModalOpen(false);
    showToast('เติมเครดิตสำเร็จ!', `เพิ่ม +฿${amount.toLocaleString()} เข้ากระเป๋าเรียบร้อย`);
  };

  // Fleet handlers
  const handleAddTruck = (truck: Omit<FleetTruck, 'id' | 'status'>) => {
    commitCloudState((prev) => ({
      ...prev,
      fleetTrucks: [
        { id: `TRK-${Date.now()}`, ...truck, status: 'READY' },
        ...prev.fleetTrucks,
      ],
    }));
    setAddTruckModalOpen(false);
    showToast('เพิ่มรถเข้ากองรถแล้ว', 'พร้อมจับคู่อัตโนมัติทันที');
  };

  const handleToggleTruckStatus = (truckId: string) => {
    const truck = cloudStateRef.current.fleetTrucks.find((t) => t.id === truckId);
    if (!truck) return;
    const nextStatus = truck.status === 'READY' ? 'MAINTENANCE' : 'READY';
    commitCloudState((prev) => ({
      ...prev,
      fleetTrucks: prev.fleetTrucks.map((t) =>
        t.id === truckId ? { ...t, status: nextStatus } : t
      ),
    }));
    showToast(
      'อัปเดตสถานะรถแล้ว',
      `${truck.plate} (${nextStatus === 'READY' ? 'รถว่าง' : 'ซ่อมบำรุง'})`
    );
  };

  // Blacklist
  const handleSubmitBlacklist = (target: string, issue: string, detail: string) => {
    commitCloudState((prev) => ({
      ...prev,
      blacklistRecords: [
        {
          id: `BL-${Date.now()}`,
          target,
          issue,
          detail,
          status: 'UNDER_REVIEW',
        },
        ...prev.blacklistRecords,
      ],
    }));
    setBlacklistModalOpen(false);
    showToast(
      'บันทึกรายงานคู่ค้าแล้ว',
      'ข้อมูลถูกส่งเข้าศูนย์เฝ้าระวังเครดิต แล่นส่ง เรียบร้อย',
      'error'
    );
  };

  // CSV Exports
  const handleExportTaxCsv = (mode: 'PND3' | 'PND53') => {
    const rows = [
      ['แบบยื่น', 'รหัสงาน', 'วันที่', 'เส้นทาง', 'ค่าขนส่ง/เช่า', 'ค่าแรงยกของ', 'ภาษีหัก', 'ยอดสุทธิ'],
      ...cloudState.jobs.map((j) => {
        const isCorp = j.payerEntity !== 'INDIVIDUAL';
        const isLease = (j.contractType || '').startsWith('LEASE_');
        const wht = isCorp
          ? Math.round(j.freightFee * (isLease ? 0.05 : 0.01)) + Math.round(j.laborFee * 0.03)
          : 0;
        const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
        return [
          mode,
          j.id,
          j.date,
          `${j.origin}-${j.dest}`,
          j.freightFee,
          j.laborFee,
          wht,
          total - wht,
        ];
      }),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lensong_${mode.toLowerCase()}.csv`;
    a.click();
    showToast(`ส่งออกไฟล์ ${mode} สำเร็จ`, 'ดาวน์โหลดตารางภาษีเรียบร้อย');
  };

  const handleExportAdminTaxCsv = () => {
    const rows = [
      ['รหัสรายการ', 'วันที่', 'ใบงานอ้างอิง', 'ประเภทรายรับ', 'ยอดเงิน (บาท)', 'หักเหมา 60%', 'เงินได้สุทธิ (40%)'],
      ...cloudState.adminRevenueLogs.map((r) => [
        r.id,
        r.date,
        r.jobId,
        r.type,
        r.fee,
        Math.round(r.fee * 0.6),
        Math.round(r.fee * 0.4),
      ]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lensong_admin_tax_report.csv';
    a.click();
    showToast('ส่งออกรายงานภาษีแอดมินสำเร็จ', 'ดาวน์โหลดตารางรายรับ ภ.ง.ด.90/94 เรียบร้อย');
  };

  // Admin actions
  const handleSaveAdminSettings = (nextShop: ShopConfig) => {
    commitCloudState((prev) => ({ ...prev, shopConfig: nextShop }));
    showToast('บันทึกการตั้งค่าแอดมินแล้ว', 'อัปเดตพร้อมเพย์รับโอนและแบนเนอร์โฆษณาเรียบร้อย');
  };

  const handleApproveKycAdmin = (memberId: string) => {
    const target = cloudStateRef.current.registeredMembers.find((m) => m.id === memberId);
    if (!target) return;
    commitCloudState((prev) => ({
      ...prev,
      registeredMembers: prev.registeredMembers.map((m) =>
        m.id === memberId ? { ...m, approved: true, taxVerified: true } : m
      ),
    }));
    showToast('อนุมัติ KYC เรียบร้อย', target.name);
  };

  // Force sync
  const handleForceSync = async () => {
    const ok = await saveLensongCloudState(cloudStateRef.current);
    if (supabaseClientRef.current) {
      await syncJobsToSupabase(supabaseClientRef.current, cloudStateRef.current.jobs);
      if (currentMemberRef.current) {
        await syncMemberToSupabase(supabaseClientRef.current, currentMemberRef.current);
      }
    }
    if (ok) {
      setSyncError(null);
      showToast('ซิงก์ข้อมูลขึ้น Firebase สำเร็จ!', 'ข้อมูลทั้งหมดอัปเดตตรงกันทุกเครื่องแล้ว');
    } else {
      showToast('ซิงก์ข้อมูลไม่สำเร็จ', 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต', 'error');
    }
  };

  const handleConnectSupabase = async (cfg: SupabaseConfig) => {
    saveSupabaseConfig(cfg);
    setSupabaseConfig(cfg);
    const client = createSupabaseConnection(cfg);
    if (!client) {
      showToast('URL หรือ Key ไม่ถูกต้อง', 'กรุณาตรวจสอบการตั้งค่า Supabase', 'error');
      return;
    }
    const { error } = await client.from('trucklink_jobs').select('id').limit(1);
    if (error) {
      showToast('เชื่อมต่อ Supabase ไม่สำเร็จ', error.message, 'error');
      return;
    }
    supabaseClientRef.current = client;
    setIsSupabaseConnected(true);
    await syncJobsToSupabase(client, cloudStateRef.current.jobs);
    if (currentMemberRef.current) {
      await syncMemberToSupabase(client, currentMemberRef.current);
    }
    showToast('เชื่อมต่อ Supabase สำเร็จ!', 'ซิงก์ข้อมูล trucklink_users และ trucklink_jobs แล้ว');
  };

  const handleDisconnectSupabase = () => {
    saveSupabaseConfig({ url: '', key: '' });
    setSupabaseConfig({ url: '', key: '' });
    supabaseClientRef.current = null;
    setIsSupabaseConnected(false);
    showToast('ตัดการเชื่อมต่อ Supabase แล้ว', 'ยังคงซิงก์ผ่าน Firebase RTDB ตามปกติ');
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(
        `${TRUCKLINK_USERS_ALTER_SQL}\n\n${TRUCKLINK_JOBS_ALTER_SQL}`
      );
      showToast('คัดลอกคำสั่ง SQL แล้ว', 'นำไปวางและกด Run ใน Supabase SQL Editor ได้เลย');
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติ', 'กรุณาเลือกคัดลอกข้อความ SQL จากหน้าจอ', 'error');
    }
  };

  const inviteCode = currentMember?.referralCode || 'LS-8899';
  const baseUrl = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
  const inviteLineHref = `https://line.me/R/msg/text/?${encodeURIComponent(
    `🚛 ชวนใช้แอป แล่นส่ง (lensong) หางานรถบรรทุกโอนตรงไม่หัก % สมัครใหม่รับสิทธิ์กดรับงานฟรี 3 ครั้ง! กดสมัคร: ${baseUrl}?ref=${inviteCode}`
  )}`;

  const activeChatJob = cloudState.jobs.find((j) => j.id === chatJobId) || null;
  const activeBidJob = cloudState.jobs.find((j) => j.id === bidJobId) || null;
  const activeVoucherJob = cloudState.jobs.find((j) => j.id === voucherState.jobId) || null;

  return (
    <div className="w-full max-w-[440px] min-h-screen bg-slate-100 flex flex-col relative shadow-2xl border-x border-slate-800 overflow-x-hidden">
      {/* แถบหัวแอปด้านบน (Top Header Bar) */}
      <header className="sticky top-0 z-40 bg-slate-900 text-white px-3.5 py-3 flex items-center justify-between gap-2 border-b border-slate-800 shadow-md">
        <div
          className="flex items-center gap-2.5 min-w-0 cursor-pointer select-none"
          onDoubleClick={() => setAdminPwdModalOpen(true)}
          title="ดับเบิลคลิกเปิดศูนย์ควบคุมรายได้แอดมิน"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-900 font-extrabold text-base shrink-0 shadow">
            <i className="fa-solid fa-truck-fast" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1">
              <span className="font-extrabold text-base text-white leading-none truncate">
                แล่นส่ง
              </span>
              <span className="text-[11px] font-bold text-amber-400 tracking-wide">lensong</span>
            </div>
            <div className="text-[10px] text-slate-300 truncate mt-0.5">
              โอนตรง 100% • ไม่หักเปอร์เซ็นต์
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleBellNotification}
            className={`w-8 h-8 rounded-xl bg-slate-800 ${
              bellAlertEnabled ? 'text-emerald-400' : 'text-slate-500'
            } border border-slate-700 flex items-center justify-center text-xs`}
            title="เสียงกระดิ่งแจ้งเตือนงานใหม่"
          >
            <i className={`fa-solid ${bellAlertEnabled ? 'fa-bell' : 'fa-bell-slash'}`} />
          </button>

          <button
            type="button"
            onClick={() => setCloudModalOpen(true)}
            className="bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-bold px-2 py-1.5 rounded-xl flex items-center gap-1"
            title="สถานะการซิงก์ Firebase Realtime Database"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isFirebaseConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span>{isFirebaseConnected ? 'Firebase Live' : 'Offline'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminPwdModalOpen(true)}
            className="w-8 h-8 rounded-xl bg-slate-800 text-amber-400 border border-slate-700 flex items-center justify-center text-xs"
            title="หลังบ้านรายได้ & ภาษีแอดมิน"
          >
            <i className="fa-solid fa-shield-halved" />
          </button>

          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="bg-[#06C755] hover:bg-[#05b34c] text-white font-bold text-[11px] px-2.5 py-2 rounded-xl flex items-center gap-1 max-w-[110px] shadow"
          >
            <i className="fa-brands fa-line text-sm shrink-0" />
            <span className="truncate">
              {currentMember ? currentMember.name.split(' ')[0] : 'เข้าสู่ระบบ'}
            </span>
          </button>
        </div>
      </header>

      {/* แถบป้ายโฆษณาพันธมิตร */}
      <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="bg-amber-400 text-slate-900 text-[9px] font-extrabold px-1.5 py-0.5 rounded shrink-0">
            PARTNER
          </span>
          <span className="font-bold text-slate-800 truncate">
            {cloudState.shopConfig.adsText}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setRulesModalOpen(true)}
          className="text-[10px] font-bold text-amber-900 underline shrink-0"
        >
          ดูสิทธิ์
        </button>
      </div>

      {/* แถบแจ้งเตือนลอยด้านบน */}
      {toast.open && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[408px]">
          <div className="bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-start gap-2.5 text-xs">
            <i
              className={`fa-solid ${
                toast.type === 'error'
                  ? 'fa-triangle-exclamation text-amber-400'
                  : 'fa-circle-check text-emerald-400'
              } text-base mt-0.5 shrink-0`}
            />
            <div className="flex-1 min-w-0">
              <div className="font-bold text-xs truncate">{toast.title}</div>
              <div className="text-slate-300 text-[11px] mt-0.5 leading-snug break-words">
                {toast.msg}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* การ์ดสถานะสมาชิก โควตาฟรี 3+1 ครั้ง & กระเป๋าเครดิต */}
      <div className="bg-slate-900 text-white px-3.5 pb-3.5 pt-2 space-y-2.5 rounded-b-3xl shadow">
        <div className="bg-slate-800/90 border border-slate-700 rounded-2xl p-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate">
              {currentMember ? currentMember.name : 'ผู้เยี่ยมชม (โหมดทดลองใช้งาน)'}
            </div>
            <div
              className={`text-[10px] truncate mt-0.5 ${
                currentMember?.taxVerified
                  ? 'text-emerald-400 font-bold'
                  : 'text-amber-400 font-medium'
              }`}
            >
              {currentMember
                ? currentMember.taxVerified
                  ? '✅ ยืนยันหลักฐานภาษี & KYC เรียบร้อย'
                  : '⏳ กดปุ่ม "ยืนยันตัวตน" เพื่อกรอกเลข 13 หลัก'
                : 'กดเข้าสู่ระบบด้วย LINE รับสิทธิ์กดรับงานฟรี 3 ครั้ง'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentMember) {
                setAuthModalOpen(true);
              } else {
                setKycRoleOverride(null);
                setKycModalOpen(true);
              }
            }}
            className="bg-amber-400 hover:bg-amber-300 text-slate-900 text-[11px] font-extrabold px-3 py-1.5 rounded-xl shrink-0"
          >
            ยืนยันตัวตน
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-2 flex items-center justify-between gap-1">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">สิทธิ์กดรับงานฟรี</div>
              <div className="text-xs font-extrabold text-[#06C755]">ฟรี {freeJobQuota} ครั้ง</div>
            </div>
            <button
              type="button"
              onClick={() => setTopupModalOpen(true)}
              className="bg-slate-700 hover:bg-slate-600 text-amber-300 text-[10px] font-bold px-2 py-1 rounded-lg shrink-0"
            >
              เครดิต ฿{carrierWallet.toLocaleString()}
            </button>
          </div>

          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-2 flex items-center justify-between gap-1">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400">ชวนเพื่อนรับฟรี +1</div>
              <div className="text-xs font-mono font-extrabold text-sky-400 truncate">
                {inviteCode}
              </div>
            </div>
            <a
              href={inviteLineHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleShareInvite}
              className="bg-[#06C755] hover:bg-[#05b34c] text-white text-[10px] font-bold px-2.5 py-1 rounded-lg shrink-0 flex items-center gap-1"
            >
              <i className="fa-brands fa-line" /> เชิญ
            </a>
          </div>
        </div>
      </div>

      {/* พื้นที่เนื้อหาหลัก 4 แท็บ */}
      <div className="flex-1 px-3.5 pt-4 pb-24 space-y-4 overflow-x-hidden">
        {activeTab === 'shipper' && (
          <ShipperView
            jobs={cloudState.jobs}
            fleetTrucks={cloudState.fleetTrucks}
            savedWarehouses={cloudState.savedWarehouses}
            uploadingKey={uploadingEvidenceKey}
            onCreateJob={handleCreateJob}
            onSaveWarehouse={handleSaveWarehouse}
            onConfirmAutoMatchedTruck={handleConfirmAutoMatchedTruck}
            onAcceptCounterOffer={handleAcceptCounterOffer}
            onOpenRouteMap={(jobId) => {
              setSelectedMapJobId(jobId);
              setActiveTab('fleet');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenChat={(jobId) => setChatJobId(jobId)}
            onOpenTaxVoucher={(jobId, docType) => setVoucherState({ jobId, docType })}
            onAdvanceStage={handleAdvanceStage}
            onConfirmUnloadingTransfer={handleConfirmUnloadingTransfer}
            onUploadEvidence={handleUploadEvidence}
            onRateDriver={handleRateDriver}
            onPreviewImage={(url, title) => setPreviewImage({ url, title })}
            onNotifyLineShare={(jobId) =>
              showToast('เปิดหน้าต่างแชร์ใบงานเข้า LINE แล้ว', `พร้อมส่งสรุปงาน ${jobId} เข้ากลุ่มรถบรรทุก`)
            }
          />
        )}

        {activeTab === 'carrier' && (
          <CarrierView
            jobs={cloudState.jobs}
            freeJobQuota={freeJobQuota}
            lineShareHref={inviteLineHref}
            uploadingKey={uploadingEvidenceKey}
            onShareInvite={handleShareInvite}
            onAcceptJob={handleAcceptJob}
            onOpenCounterOffer={(jobId) => setBidJobId(jobId)}
            onOpenRouteMap={(jobId) => {
              setSelectedMapJobId(jobId);
              setActiveTab('fleet');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenChat={(jobId) => setChatJobId(jobId)}
            onToggleDetentionTimer={handleToggleDetentionTimer}
            onAdvanceStage={handleAdvanceStage}
            onConfirmUnloadingTransfer={handleConfirmUnloadingTransfer}
            onUploadEvidence={handleUploadEvidence}
            onPreviewImage={(url, title) => setPreviewImage({ url, title })}
          />
        )}

        {activeTab === 'fleet' && (
          <FleetMapView
            jobs={cloudState.jobs}
            selectedJobId={selectedMapJobId}
            onSelectJobId={setSelectedMapJobId}
            fleetTrucks={cloudState.fleetTrucks}
            onTriggerSos={() =>
              showToast(
                'ส่งแจ้งเตือนฉุกเฉินแล้ว!',
                'แจ้งพิกัดขอความช่วยเหลือไปยังแอดมินและเครือข่ายรถ แล่นส่ง ใกล้เคียงแล้ว',
                'error'
              )
            }
            onOpenAddTruck={() => setAddTruckModalOpen(true)}
            onToggleTruckStatus={handleToggleTruckStatus}
          />
        )}

        {activeTab === 'tax' && (
          <ProfileTaxView
            currentMember={currentMember}
            jobs={cloudState.jobs}
            blacklistRecords={cloudState.blacklistRecords}
            uploadingAvatar={uploadingAvatar}
            onUploadAvatar={handleUploadAvatar}
            onOpenTaxKyc={() => {
              if (!currentMember) setAuthModalOpen(true);
              else {
                setKycRoleOverride(null);
                setKycModalOpen(true);
              }
            }}
            onSwitchRole={handleSwitchMemberRole}
            onOpenBlacklistReport={() => setBlacklistModalOpen(true)}
            onExportTaxCsv={handleExportTaxCsv}
            onOpenTaxVoucher={(jobId, docType) => setVoucherState({ jobId, docType })}
            onPreviewImage={(url, title) => setPreviewImage({ url, title })}
          />
        )}
      </div>

      {/* แถบเมนูนำทางด้านล่าง 4 ปุ่ม */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] z-40 bg-white border-t border-slate-200 grid grid-cols-4 py-2 px-1 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        {[
          { key: 'shipper' as ViewTab, icon: 'fa-building', label: 'ผู้จ้างงาน' },
          { key: 'carrier' as ViewTab, icon: 'fa-truck', label: 'คนขับรถ' },
          { key: 'fleet' as ViewTab, icon: 'fa-map-location-dot', label: 'แผนที่/รถ' },
          { key: 'tax' as ViewTab, icon: 'fa-user-shield', label: 'โปรไฟล์/ภาษี' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex flex-col items-center justify-center py-0.5 ${
              activeTab === tab.key ? 'text-amber-600 font-bold' : 'text-slate-400 font-medium'
            }`}
          >
            <i className={`fa-solid ${tab.icon} text-base`} />
            <span className="text-[10px] mt-1">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onQuickLineLogin={handleQuickLineLogin}
        onRegister={handleMemberRegister}
      />

      <TaxKycModal
        open={kycModalOpen}
        member={currentMember}
        roleOverride={kycRoleOverride}
        uploadingDocKey={uploadingDocKey}
        onClose={() => {
          setKycModalOpen(false);
          setKycRoleOverride(null);
        }}
        onUploadKycDoc={handleUploadKycDoc}
        onSaveKyc={handleSaveKyc}
      />

      <JobChatModal
        job={activeChatJob}
        onClose={() => setChatJobId(null)}
        onSendMessage={handleSendChatMessage}
        onSendGpsPin={handleSendGpsPin}
      />

      <TopupModal
        open={topupModalOpen}
        shopConfig={cloudState.shopConfig}
        uploadingSlip={uploadingTopupSlip}
        slipPreviewUrl={topupSlipUrl}
        onClose={() => setTopupModalOpen(false)}
        onSelectSlipFile={handleSelectTopupSlip}
        onConfirmTopup={handleConfirmTopup}
      />

      <AddTruckModal
        open={addTruckModalOpen}
        onClose={() => setAddTruckModalOpen(false)}
        onAddTruck={handleAddTruck}
      />

      <CounterOfferModal
        job={activeBidJob}
        onClose={() => setBidJobId(null)}
        onSubmitBid={handleSubmitCounterOffer}
      />

      <BlacklistReportModal
        open={blacklistModalOpen}
        onClose={() => setBlacklistModalOpen(false)}
        onSubmitReport={handleSubmitBlacklist}
      />

      <AutoTaxVoucherModal
        job={activeVoucherJob}
        docType={voucherState.docType}
        onClose={() => setVoucherState({ jobId: null, docType: '50TAWI' })}
      />

      <RulesModal open={rulesModalOpen} onClose={() => setRulesModalOpen(false)} />

      <AdminPasswordModal
        open={adminPwdModalOpen}
        onClose={() => setAdminPwdModalOpen(false)}
        onSuccess={() => {
          setAdminPwdModalOpen(false);
          setAdminModalOpen(true);
        }}
      />

      <AdminModal
        open={adminModalOpen}
        adminRevenue={cloudState.adminRevenue}
        adminRevenueLogs={cloudState.adminRevenueLogs}
        shopConfig={cloudState.shopConfig}
        registeredMembers={cloudState.registeredMembers}
        onClose={() => setAdminModalOpen(false)}
        onExportAdminTaxCsv={handleExportAdminTaxCsv}
        onSaveSettings={handleSaveAdminSettings}
        onApproveKyc={handleApproveKycAdmin}
        onPreviewImage={(url, title) => setPreviewImage({ url, title })}
      />

      <CloudSyncModal
        open={cloudModalOpen}
        isConnected={isFirebaseConnected}
        lastSyncedAt={cloudState.updatedAt}
        syncError={syncError}
        supabaseConfig={supabaseConfig}
        isSupabaseConnected={isSupabaseConnected}
        onClose={() => setCloudModalOpen(false)}
        onForceSync={handleForceSync}
        onConnectSupabase={handleConnectSupabase}
        onDisconnectSupabase={handleDisconnectSupabase}
        onCopySql={handleCopySql}
      />

      <ImagePreviewModal
        imageUrl={previewImage.url}
        title={previewImage.title}
        onClose={() => setPreviewImage({ url: null, title: '' })}
      />
    </div>
  );
}
