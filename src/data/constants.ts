import type { LensongCloudState } from '../types/lensong';

export const ORIGIN_PROVINCES = [
  'สกลนคร',
  'อุดรธานี',
  'ขอนแก่น',
  'นครราชสีมา',
  'กรุงเทพมหานคร',
  'ชลบุรี',
  'ระยอง',
  'หนองคาย',
];

export const DEST_PROVINCES = [
  'ชลบุรี',
  'กรุงเทพมหานคร',
  'ระยอง',
  'นครราชสีมา',
  'ขอนแก่น',
  'อุดรธานี',
  'สกลนคร',
  'เวียงจันทน์ (สปป.ลาว)',
];

export const TRUCK_TYPES = [
  '4 ล้อตู้ทึบ/คอก',
  '6 ล้อตู้ทึบ/คอก',
  '10 ล้อพื้นเรียบ/คอก',
  'เทรลเลอร์ / หัวลาก',
  'รถห้องเย็น',
];

export const CONTRACT_TYPES = [
  { value: 'SPOT_ONEWAY', label: '⚡ เหมาเที่ยวเดียว (1%)' },
  { value: 'SPOT_ROUNDTRIP', label: '🔄 เหมาไป-กลับ (1%)' },
  { value: 'LTL_SHARED', label: '📦 ฝากส่งไม่เต็มคัน LTL (1%)' },
  { value: 'LEASE_DAILY', label: '📅 เช่ารายวัน (5%)' },
  { value: 'LEASE_MONTHLY', label: '📆 เช่ารายเดือน (5%)' },
  { value: 'LEASE_YEARLY', label: '🏢 เช่ารายปี (5%)' },
];

export const PAYMENT_TERMS = [
  'ลงเสร็จโอน (COD)',
  'โอน 100% ก่อนออกรถ',
  'น้ำมัน 25% + 75% ก่อนลง',
  'เครดิตวางบิล 15-30 วัน',
];

export const BANK_LIST = [
  'กสิกรไทย (KBank)',
  'ไทยพาณิชย์ (SCB)',
  'กรุงไทย (KTB)',
  'กรุงเทพ (BBL)',
  'ธ.ก.ส. (BAAC)',
  'พร้อมเพย์',
];

export const PROVINCE_DISTANCE_MAP: Record<string, number> = {
  'สกลนคร-ชลบุรี': 685,
  'สกลนคร-กรุงเทพมหานคร': 645,
  'สกลนคร-ระยอง': 730,
  'สกลนคร-นครราชสีมา': 390,
  'สกลนคร-ขอนแก่น': 205,
  'สกลนคร-อุดรธานี': 160,
  'อุดรธานี-ชลบุรี': 610,
  'อุดรธานี-กรุงเทพมหานคร': 565,
  'อุดรธานี-เวียงจันทน์ (สปป.ลาว)': 85,
  'หนองคาย-เวียงจันทน์ (สปป.ลาว)': 25,
  'ขอนแก่น-กรุงเทพมหานคร': 445,
  'ขอนแก่น-ชลบุรี': 490,
  'นครราชสีมา-ชลบุรี': 285,
  'นครราชสีมา-กรุงเทพมหานคร': 260,
  'กรุงเทพมหานคร-ชลบุรี': 85,
  'กรุงเทพมหานคร-ระยอง': 180,
};

export function getRouteDistanceKm(origin: string, dest: string): number {
  if (!origin || !dest || origin === dest) return 45;
  return (
    PROVINCE_DISTANCE_MAP[`${origin}-${dest}`] ||
    PROVINCE_DISTANCE_MAP[`${dest}-${origin}`] ||
    420
  );
}

export function getRecommendedFreightRate(
  origin: string,
  dest: string,
  truckType: string,
  contractType: string
): { km: number; recommended: number } {
  const km = getRouteDistanceKm(origin, dest);
  let ratePerKm = 18.2;
  let minBase = 2500;
  if (truckType.includes('4 ล้อ')) {
    ratePerKm = 11.5;
    minBase = 1500;
  } else if (truckType.includes('10 ล้อ')) {
    ratePerKm = 24.5;
    minBase = 3800;
  } else if (truckType.includes('เทรลเลอร์') || truckType.includes('หัวลาก')) {
    ratePerKm = 32.0;
    minBase = 5500;
  } else if (truckType.includes('ห้องเย็น')) {
    ratePerKm = 34.0;
    minBase = 5800;
  }

  let recommended = Math.max(minBase, Math.round((km * ratePerKm) / 100) * 100);
  if (dest.includes('ลาว')) recommended += 3500;
  if (contractType === 'LTL_SHARED') recommended = Math.round((recommended * 0.45) / 100) * 100;
  if (contractType === 'SPOT_ROUNDTRIP') recommended = Math.round((recommended * 1.75) / 100) * 100;
  if (contractType === 'LEASE_DAILY')
    recommended = truckType.includes('4 ล้อ') ? 3200 : truckType.includes('6 ล้อ') ? 4500 : 6500;
  if (contractType === 'LEASE_MONTHLY')
    recommended = truckType.includes('4 ล้อ') ? 48000 : truckType.includes('6 ล้อ') ? 68000 : 95000;
  if (contractType === 'LEASE_YEARLY')
    recommended = truckType.includes('4 ล้อ') ? 550000 : truckType.includes('6 ล้อ') ? 780000 : 1100000;

  return { km, recommended };
}

export function getPlatformServiceFeeByTruck(truckType: string): number {
  const t = truckType || '';
  if (t.includes('4 ล้อ')) return 100;
  if (t.includes('6 ล้อ')) return 200;
  if (t.includes('10 ล้อ')) return 300;
  if (t.includes('เทรลเลอร์') || t.includes('หัวลาก') || t.includes('ห้องเย็น')) return 500;
  return 200;
}

export function getThaiDateTimeNow(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear() + 543;
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${hh}:${mm} น.`;
}

export function formatDetentionTime(sec: number): string {
  const s = sec || 0;
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  const extraHours = Math.max(0, Math.floor((s - 10800) / 3600));
  return `${hh}:${mm}:${ss} (ค่าเสียเวลา ฿${extraHours * 300})`;
}

export function compressImageFile(
  file: File,
  maxDim = 1280,
  watermarkText?: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('รูปแบบไฟล์รูปภาพไม่ถูกต้อง'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        if (watermarkText) {
          const fontSize = Math.max(16, Math.round(width / 22));
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.rotate(-0.35);
          ctx.font = `bold ${fontSize}px Prompt, sans-serif`;
          ctx.fillStyle = 'rgba(225, 29, 72, 0.55)';
          ctx.textAlign = 'center';
          ctx.fillText(watermarkText, 0, 0);
          ctx.restore();
        }

        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const INITIAL_CLOUD_STATE: LensongCloudState = {
  adminRevenue: 1850,
  adminRevenueLogs: [
    { id: 'LS-REV-01', jobId: 'LS-2600', type: 'ค่าเปิดดีล 6 ล้อ', fee: 200, date: '2026-11-29' },
    { id: 'LS-REV-02', jobId: 'LS-2599', type: 'ค่าเปิดดีล เทรลเลอร์', fee: 500, date: '2026-11-28' },
    { id: 'LS-REV-03', jobId: 'LS-2598', type: 'ปักหมุดงานด่วน Boost', fee: 150, date: '2026-11-28' },
  ],
  registeredMembers: [],
  shopConfig: {
    name: 'หจก. แล่นส่ง โลจิสติกส์ (lensong)',
    promptpay: '089-999-8888',
    adsText: 'ประกันภัยสินค้าขนส่ง แล่นส่ง แคร์ คุ้มครองสูงสุด 1 ล้านบาท',
  },
  savedWarehouses: [
    { name: 'คลังสินค้าสกลนคร → ชลบุรี', origin: 'สกลนคร', dest: 'ชลบุรี', cargo: 'สินค้าเกษตรแปรรูป 6 ตัน' },
    { name: 'คลังอุดรธานี → เวียงจันทน์ (สปป.ลาว)', origin: 'อุดรธานี', dest: 'เวียงจันทน์ (สปป.ลาว)', cargo: 'วัสดุก่อสร้าง 12 ตัน' },
  ],
  blacklistRecords: [
    {
      id: 'BL-01',
      target: 'บจก. เอบีซี เทรดดิ้งปลอม (ตัวอย่าง)',
      issue: 'ค้างชำระค่าขนส่งเกินกำหนด',
      detail: 'ระบบระงับบัญชีผู้จ้างชั่วคราวจนกว่าจะเคลียร์ยอด',
      status: 'SUSPENDED',
    },
  ],
  jobs: [
    {
      id: 'LS-2601',
      contractType: 'SPOT_ONEWAY',
      payerEntity: 'CORP',
      origin: 'สกลนคร',
      dest: 'ชลบุรี',
      multiDrop: '',
      date: '2026-11-30',
      time: '08:00',
      truckType: '6 ล้อตู้ทึบ/คอก',
      cargo: 'สินค้าเกษตรแปรรูป 6 ตัน',
      freightFee: 12500,
      benchmarkFee: 12500,
      laborFee: 500,
      extraFee: 0,
      isUrgentBoost: true,
      paymentTerm: 'ลงเสร็จโอน (COD)',
      shipperPhone: '089-123-4567',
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
      chats: [{ sender: 'ระบบ แล่นส่ง (lensong)', text: 'เปิดห้องแชทประสานงานใบงาน LS-2601 เรียบร้อยแล้ว', time: '08:00' }],
    },
    {
      id: 'LS-2602',
      contractType: 'SPOT_ROUNDTRIP',
      payerEntity: 'CORP',
      origin: 'อุดรธานี',
      dest: 'เวียงจันทน์ (สปป.ลาว)',
      multiDrop: 'ผ่านด่านหนองคาย',
      date: '2026-12-01',
      time: '09:30',
      truckType: '10 ล้อพื้นเรียบ/คอก',
      cargo: 'อุปกรณ์โรงงาน 12 ตัน',
      freightFee: 18500,
      benchmarkFee: 18500,
      laborFee: 1000,
      extraFee: 0,
      isUrgentBoost: false,
      paymentTerm: 'โอน 100% ก่อนออกรถ',
      shipperPhone: '081-987-6543',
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
      chats: [{ sender: 'ระบบ แล่นส่ง (lensong)', text: 'ใบงานข้ามพรมแดน LS-2602 พร้อมวิ่งผ่านด่านหนองคาย', time: '09:00' }],
    },
  ],
  fleetTrucks: [
    { id: 'TRK-01', plate: '70-4589 สกลนคร', kind: '6 ล้อตู้ทึบ/คอก', location: 'สกลนคร', status: 'READY' },
    { id: 'TRK-02', plate: '71-1120 อุดรธานี', kind: '10 ล้อพื้นเรียบ/คอก', location: 'อุดรธานี', status: 'READY' },
  ],
};
