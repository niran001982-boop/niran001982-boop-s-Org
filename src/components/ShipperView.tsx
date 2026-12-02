import React, { useState, useMemo } from 'react';
import type { FleetTruck, Job, SavedWarehouse } from '../types/lensong';
import {
  CONTRACT_TYPES,
  DEST_PROVINCES,
  ORIGIN_PROVINCES,
  PAYMENT_TERMS,
  TRUCK_TYPES,
  getRecommendedFreightRate,
} from '../data/constants';
import { TrackingTimeline } from './TrackingTimeline';

interface ShipperViewProps {
  jobs: Job[];
  fleetTrucks: FleetTruck[];
  savedWarehouses: SavedWarehouse[];
  uploadingKey: string | null;
  onCreateJob: (payload: {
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
  }) => void;
  onSaveWarehouse: (wh: SavedWarehouse) => void;
  onConfirmAutoMatchedTruck: (jobId: string, truckId: string) => void;
  onAcceptCounterOffer: (jobId: string, bidId: string) => void;
  onOpenRouteMap: (jobId: string) => void;
  onOpenChat: (jobId: string) => void;
  onOpenTaxVoucher: (jobId: string, docType: '50TAWI' | 'RECEIPT') => void;
  onAdvanceStage: (jobId: string, nextStage: number) => void;
  onConfirmUnloadingTransfer: (jobId: string) => void;
  onUploadEvidence: (jobId: string, evidenceType: 'slipTransfer' | 'epod', file: File) => void;
  onRateDriver: (jobId: string, stars: number) => void;
  onPreviewImage: (url: string, title: string) => void;
  onNotifyLineShare: (jobId: string) => void;
}

export const ShipperView: React.FC<ShipperViewProps> = ({
  jobs,
  fleetTrucks,
  savedWarehouses,
  uploadingKey,
  onCreateJob,
  onSaveWarehouse,
  onConfirmAutoMatchedTruck,
  onAcceptCounterOffer,
  onOpenRouteMap,
  onOpenChat,
  onOpenTaxVoucher,
  onAdvanceStage,
  onConfirmUnloadingTransfer,
  onUploadEvidence,
  onRateDriver,
  onPreviewImage,
  onNotifyLineShare,
}) => {
  const today = new Date().toISOString().split('T')[0];

  const [warehouseName, setWarehouseName] = useState('');
  const [showWarehouseMenu, setShowWarehouseMenu] = useState(false);
  const [contractType, setContractType] = useState('SPOT_ONEWAY');
  const [truckType, setTruckType] = useState('6 ล้อตู้ทึบ/คอก');
  const [origin, setOrigin] = useState('สกลนคร');
  const [dest, setDest] = useState('ชลบุรี');
  const [multiDrop, setMultiDrop] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('08:00');
  const [cargo, setCargo] = useState('');
  const [reqVehicleDetail, setReqVehicleDetail] = useState('');
  const [reqMinWidth, setReqMinWidth] = useState('');
  const [reqMinLength, setReqMinLength] = useState('');
  const [reqMinHeight, setReqMinHeight] = useState('');
  const [cargoWeightTon, setCargoWeightTon] = useState('');
  const [payerEntity, setPayerEntity] = useState<'CORP' | 'INDIVIDUAL'>('CORP');
  const [freightFee, setFreightFee] = useState(12500);
  const [laborFee, setLaborFee] = useState(0);
  const [extraFee, setExtraFee] = useState(0);
  const [paymentTerm, setPaymentTerm] = useState('ลงเสร็จโอน (COD)');
  const [phone, setPhone] = useState('089-123-4567');
  const [isUrgentBoost, setIsUrgentBoost] = useState(false);

  const { km, recommended } = useMemo(
    () => getRecommendedFreightRate(origin, dest, truckType, contractType),
    [origin, dest, truckType, contractType]
  );

  const handleRouteChange = (
    nextOrigin: string,
    nextDest: string,
    nextTruck: string,
    nextContract: string
  ) => {
    setOrigin(nextOrigin);
    setDest(nextDest);
    setTruckType(nextTruck);
    setContractType(nextContract);
    const rate = getRecommendedFreightRate(nextOrigin, nextDest, nextTruck, nextContract);
    setFreightFee(rate.recommended);
  };

  const isCorp = payerEntity === 'CORP';
  const isLease = contractType.startsWith('LEASE_');
  const minViable = Math.round(recommended * 0.85);
  const showLowRateWarn = freightFee > 0 && freightFee < minViable;
  const whtMain = isCorp ? Math.round(freightFee * (isLease ? 0.05 : 0.01)) : 0;
  const whtLabor = isCorp ? Math.round(laborFee * 0.03) : 0;
  const netTransfer = freightFee + laborFee + extraFee - whtMain - whtLabor;

  const sortedJobs = useMemo(
    () => [...jobs].sort((a, b) => (b.isUrgentBoost ? 1 : 0) - (a.isUrgentBoost ? 1 : 0)),
    [jobs]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateJob({
      contractType,
      payerEntity,
      origin,
      dest,
      multiDrop: multiDrop.trim(),
      date,
      time,
      truckType,
      reqVehicleType: truckType,
      reqVehicleDetail: reqVehicleDetail.trim(),
      reqMinWidth: reqMinWidth ? Number(reqMinWidth) : null,
      reqMinLength: reqMinLength ? Number(reqMinLength) : null,
      reqMinHeight: reqMinHeight ? Number(reqMinHeight) : null,
      cargoWeightTon: cargoWeightTon ? Number(cargoWeightTon) : null,
      cargo: cargo.trim(),
      freightFee: Number(freightFee || 0),
      laborFee: Number(laborFee || 0),
      extraFee: Number(extraFee || 0),
      isUrgentBoost,
      paymentTerm,
      shipperPhone: phone.trim(),
    });
  };

  const findAutoMatchedTruck = (job: Job) => {
    if (job.status !== 'OPEN') return null;
    const fitsSpec = (t: FleetTruck) => {
      if (t.status !== 'READY' || t.kind !== job.truckType) return false;
      if (job.reqMinWidth && t.truckWidth && t.truckWidth < job.reqMinWidth) return false;
      if (job.reqMinLength && t.truckLength && t.truckLength < job.reqMinLength) return false;
      if (job.reqMinHeight && t.truckHeight && t.truckHeight < job.reqMinHeight) return false;
      if (job.cargoWeightTon && t.maxWeightTon && t.maxWeightTon < job.cargoWeightTon) return false;
      return true;
    };
    return (
      fleetTrucks.find((t) => fitsSpec(t) && t.location === job.origin) ||
      fleetTrucks.find((t) => fitsSpec(t)) ||
      null
    );
  };

  const getLineShareHref = (job: Job) => {
    const total = job.freightFee + job.laborFee + Number(job.extraFee || 0);
    const baseUrl = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
    const text = [
      `🚛 ด่วน! หารถบรรทุกโอนตรง 100% ผ่านแอป แล่นส่ง (lensong) รหัส ${job.id}`,
      `📍 เส้นทาง: ${job.origin} ➔ ${job.dest}`,
      `🚚 ประเภทรถ: ${job.truckType} | สินค้า: ${job.cargo}`,
      `📅 นัดขึ้นของ: ${job.date} เวลา ${job.time} น.`,
      `💰 ค่าเที่ยวโอนตรง: ฿${total.toLocaleString()} (${job.paymentTerm})`,
      `👉 กดรับงานฟรี 3 ครั้งแรก: ${baseUrl}`,
    ].join('\n');
    return `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
  };

  return (
    <main className="space-y-4">
      <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div>
            <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold">
              LENSONG SHIPPER
            </span>
            <h2 className="text-sm font-extrabold text-slate-900 mt-1">
              สร้างใบประกาศหารถ / สัญญาเช่า
            </h2>
          </div>
          <span className="text-[11px] font-bold text-emerald-600">โพสต์ฟรี 100%!</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
          {/* คลังสินค้าประจำ */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-1.5">
            <label className="block text-[10px] font-bold text-amber-950">
              🏭 คลังสินค้าประจำ (เลือกหรือพิมพ์บันทึกใหม่)
            </label>
            <div className="flex gap-1.5 relative">
              <input
                type="text"
                value={warehouseName}
                onChange={(e) => setWarehouseName(e.target.value)}
                placeholder="ระบุชื่อคลังสินค้า / โรงงาน..."
                className="flex-1 min-w-0 bg-white border border-amber-300 rounded-xl px-2.5 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowWarehouseMenu((v) => !v)}
                className="bg-amber-200 text-amber-950 font-bold px-2.5 py-2 rounded-xl text-[11px] shrink-0"
              >
                เลือก ▾
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveWarehouse({
                    name: warehouseName.trim() || `${origin} → ${dest}`,
                    origin,
                    dest,
                    cargo: cargo || 'สินค้าทั่วไป',
                  });
                }}
                className="bg-slate-900 text-white font-bold px-2.5 py-2 rounded-xl text-[11px] shrink-0"
                title="บันทึกคลังสินค้าประจำ"
              >
                <i className="fa-solid fa-bookmark" />
              </button>

              {showWarehouseMenu && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {savedWarehouses.map((w, idx) => (
                    <button
                      key={`${w.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setWarehouseName(w.name);
                        setCargo(w.cargo);
                        handleRouteChange(w.origin, w.dest, truckType, contractType);
                        setShowWarehouseMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50"
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* รูปแบบการจ้าง & ประเภทรถ */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                รูปแบบการจ้างงาน
              </label>
              <select
                value={contractType}
                onChange={(e) => handleRouteChange(origin, dest, truckType, e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-[11px] font-semibold"
              >
                {CONTRACT_TYPES.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {ct.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                ประเภทรถบรรทุก
              </label>
              <select
                value={truckType}
                onChange={(e) => handleRouteChange(origin, dest, e.target.value, contractType)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-[11px] font-semibold"
              >
                {TRUCK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* ต้นทาง - ปลายทาง */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                ต้นทาง (จังหวัด)
              </label>
              <select
                value={origin}
                onChange={(e) => handleRouteChange(e.target.value, dest, truckType, contractType)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-xs"
              >
                {ORIGIN_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                ปลายทาง (จังหวัด)
              </label>
              <select
                value={dest}
                onChange={(e) => handleRouteChange(origin, e.target.value, truckType, contractType)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-xs"
              >
                {DEST_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* จุดแวะส่ง & วันเวลา */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                จุดแวะส่ง (Multi-Drop)
              </label>
              <input
                type="text"
                value={multiDrop}
                onChange={(e) => setMultiDrop(e.target.value)}
                placeholder="เช่น แวะลงโคราช (ถ้ามี)"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                วันที่ & เวลานัดขึ้นของ
              </label>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="date"
                  value={date}
                  min={today}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-1.5 py-2 text-[11px]"
                />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-1.5 py-2 text-[11px]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 mb-1">
              รายละเอียดสินค้า / น้ำหนักรวม
            </label>
            <input
              type="text"
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
              required
              placeholder="เช่น สินค้าเกษตรแปรรูป 6 ตัน / พาเลท 8 ตัว"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs"
            />
          </div>

          {/* สเปคขนาดรถขั้นต่ำ & น้ำหนักสินค้า (สำหรับ trucklink_jobs) */}
          <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-2.5 space-y-2">
            <div className="text-[10px] font-bold text-indigo-950">
              📐 สเปคตัวถังรถที่ต้องการ & น้ำหนักสินค้า (ไม่บังคับ)
            </div>
            <input
              type="text"
              value={reqVehicleDetail}
              onChange={(e) => setReqVehicleDetail(e.target.value)}
              placeholder="รายละเอียดตัวถังที่ต้องการ เช่น ตู้ทึบเปิดข้าง / คอกสูง / ผ้าใบ"
              className="w-full bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs"
            />
            <div className="grid grid-cols-4 gap-1.5">
              <div>
                <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                  กว้าง ≥ (ม.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={reqMinWidth}
                  onChange={(e) => setReqMinWidth(e.target.value)}
                  placeholder="2.20"
                  className="w-full bg-white border border-indigo-200 rounded-lg px-1.5 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                  ยาว ≥ (ม.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={reqMinLength}
                  onChange={(e) => setReqMinLength(e.target.value)}
                  placeholder="6.00"
                  className="w-full bg-white border border-indigo-200 rounded-lg px-1.5 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                  สูง ≥ (ม.)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={reqMinHeight}
                  onChange={(e) => setReqMinHeight(e.target.value)}
                  placeholder="2.30"
                  className="w-full bg-white border border-indigo-200 rounded-lg px-1.5 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                  หนัก (ตัน)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={cargoWeightTon}
                  onChange={(e) => setCargoWeightTon(e.target.value)}
                  placeholder="6.0"
                  className="w-full bg-white border border-indigo-200 rounded-lg px-1.5 py-1 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* คำนวณราคา + ราคากลาง + ภาษี */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between text-[10px]">
              <span className="bg-slate-200 text-slate-800 font-bold px-2 py-0.5 rounded-full">
                ระยะทาง ~{km} กม.
              </span>
              <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                ราคากลางแนะนำ ฿{recommended.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  สถานะผู้จ่ายเงิน
                </label>
                <select
                  value={payerEntity}
                  onChange={(e) => setPayerEntity(e.target.value as 'CORP' | 'INDIVIDUAL')}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-[11px]"
                >
                  <option value="CORP">🏢 นิติบุคคล (หักภาษี)</option>
                  <option value="INDIVIDUAL">👤 บุคคลธรรมดา (ไม่หัก)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  ค่าขนส่ง / ค่าเช่า (บาท)
                </label>
                <input
                  type="number"
                  value={freightFee}
                  min={500}
                  onChange={(e) => setFreightFee(Number(e.target.value || 0))}
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-extrabold text-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  ค่าแรงคนยก (หัก 3%)
                </label>
                <input
                  type="number"
                  value={laborFee}
                  min={0}
                  onChange={(e) => setLaborFee(Number(e.target.value || 0))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  ค่าใช้จ่ายเพิ่มหน้างาน
                </label>
                <input
                  type="number"
                  value={extraFee}
                  min={0}
                  onChange={(e) => setExtraFee(Number(e.target.value || 0))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                />
              </div>
            </div>

            {showLowRateWarn && (
              <div className="bg-rose-50 border border-rose-200 rounded-lg p-2 text-[10px] text-rose-800">
                ⚠️ <b>ราคาต่ำกว่าต้นทุนรถวิ่งไม่ได้!</b> (ราคากลางเส้นทางนี้อยู่ที่{' '}
                <b>฿{recommended.toLocaleString()}</b>) หากตั้งต่ำกว่า{' '}
                <b>฿{minViable.toLocaleString()}</b> รถอาจไม่กดรับงาน หรือคนขับจะส่งราคาต่อรองกลับมา
              </div>
            )}

            <div className="text-[10px] text-slate-700 bg-white rounded-lg p-2 border border-slate-200">
              {isCorp ? (
                <>
                  หักภาษี {isLease ? '5%' : '1%'}: <b>฿{whtMain.toLocaleString()}</b> • หัก 3%:{' '}
                  <b>฿{whtLabor.toLocaleString()}</b> • โอนสุทธิ:{' '}
                  <b className="text-emerald-700">฿{netTransfer.toLocaleString()}</b>
                </>
              ) : (
                <>
                  บุคคลธรรมดาไม่หัก ณ ที่จ่าย • ยอดโอนเต็ม 100%:{' '}
                  <b className="text-emerald-700">฿{netTransfer.toLocaleString()}</b>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                เงื่อนไขโอนตรง 100%
              </label>
              <select
                value={paymentTerm}
                onChange={(e) => setPaymentTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2 text-[11px]"
              >
                {PAYMENT_TERMS.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                เบอร์ติดต่อหน้างาน
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-xl p-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isUrgentBoost}
              onChange={(e) => setIsUrgentBoost(e.target.checked)}
              className="w-4 h-4 accent-rose-600"
            />
            <div className="text-[11px] leading-tight">
              <span className="font-extrabold text-rose-900">
                🚀 ปักหมุดงานด่วนพิเศษ (+฿150)
              </span>
              <span className="block text-[10px] text-rose-700">
                ดันใบงานอยู่บนสุด + ยิงเสียงกระดิ่งแจ้งเตือนรถว่างทันที
              </span>
            </div>
          </label>

          <button
            type="submit"
            className="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold py-3 rounded-xl shadow text-xs"
          >
            <i className="fa-solid fa-paper-plane mr-1" /> โพสต์ใบงาน แล่นส่ง & จับคู่อัตโนมัติ
          </button>
        </form>
      </section>

      {/* กระดานใบงานของผู้จ้าง */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-extrabold text-slate-800">กระดานติดตามใบงานผู้จ้าง</h3>
          <span className="bg-slate-900 text-amber-400 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
            {sortedJobs.length} ใบงาน
          </span>
        </div>

        <div className="space-y-3">
          {sortedJobs.map((j) => {
            const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
            const benchmark =
              j.benchmarkFee ||
              getRecommendedFreightRate(j.origin, j.dest, j.truckType, j.contractType).recommended;
            const isUnderPriced = j.status === 'OPEN' && j.freightFee < Math.round(benchmark * 0.85);
            const autoTruck = findAutoMatchedTruck(j);
            const bids = j.counterOffers || [];
            const ev = j.evidence || {};
            const isUploadingSlip = uploadingKey === `${j.id}-slipTransfer`;
            const isUploadingEpod = uploadingKey === `${j.id}-epod`;

            return (
              <div
                key={j.id}
                className={`bg-white rounded-2xl p-3.5 border ${
                  j.isUrgentBoost
                    ? 'border-rose-400 ring-2 ring-rose-400/20'
                    : isUnderPriced
                    ? 'border-rose-300'
                    : 'border-slate-200'
                } shadow-sm space-y-2.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-extrabold bg-slate-900 text-amber-400 px-2 py-0.5 rounded">
                      {j.id}
                    </span>
                    {j.isUrgentBoost && (
                      <span className="text-[10px] font-extrabold bg-rose-600 text-white px-2 py-0.5 rounded-full">
                        🚀 งานด่วนพิเศษ
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-bold ${
                      j.status === 'OPEN' ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {j.status === 'OPEN' ? '⏳ รอรถรับงาน' : `✅ ${j.driverPlate}`}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-slate-900 truncate">
                      {j.origin} ➔ {j.dest}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {j.reqVehicleType || j.truckType}
                      {j.reqVehicleDetail ? ` (${j.reqVehicleDetail})` : ''} • {j.cargo}
                      {j.multiDrop ? ` • แวะ: ${j.multiDrop}` : ''}
                    </div>
                    {(j.reqMinWidth || j.reqMinLength || j.reqMinHeight || j.cargoWeightTon) && (
                      <div className="text-[10px] font-mono text-indigo-700 font-semibold mt-0.5">
                        สเปครถ ≥ {j.reqMinWidth || '-'}×{j.reqMinLength || '-'}×
                        {j.reqMinHeight || '-'} ม. • น้ำหนัก {j.cargoWeightTon || '-'} ตัน
                      </div>
                    )}
                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                      {j.paymentTerm}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-emerald-600">
                      ฿{total.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-slate-400">
                      กลาง ฿{benchmark.toLocaleString()}
                    </div>
                  </div>
                </div>

                {isUnderPriced && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-2 text-[10px] text-rose-800 font-semibold">
                    ⚠️ ราคาต่ำกว่าราคากลาง (฿{benchmark.toLocaleString()}) รถอาจวิ่งไม่ได้
                    รอพิจารณาข้อเสนอราคาจากคนขับ
                  </div>
                )}

                {j.status === 'OPEN' && bids.length > 0 && (
                  <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-2.5 space-y-1.5 text-[11px]">
                    <div className="font-extrabold text-indigo-950">
                      💬 ข้อเสนอต่อรองราคาจากคนขับ ({bids.length} ราย):
                    </div>
                    {bids.map((b) => (
                      <div
                        key={b.id}
                        className="bg-white border border-indigo-100 rounded-lg p-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {b.driverName} ({b.driverPlate})
                          </div>
                          <div className="font-extrabold text-indigo-700">
                            เสนอ ฿{b.offerAmount.toLocaleString()}{' '}
                            <span className="font-normal text-slate-500">- {b.reason}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAcceptCounterOffer(j.id, b.id)}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-2.5 py-1.5 rounded-lg text-[10px] shrink-0"
                        >
                          ตกลงราคานี้
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {autoTruck && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-900 font-bold truncate">
                      จับคู่อัตโนมัติ: {autoTruck.plate}
                    </span>
                    <button
                      type="button"
                      onClick={() => onConfirmAutoMatchedTruck(j.id, autoTruck.id)}
                      className="bg-emerald-600 text-white font-bold px-2.5 py-1 rounded-lg shrink-0"
                    >
                      ยืนยันรถ
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenRouteMap(j.id)}
                    className="bg-slate-100 text-slate-800 font-bold text-[11px] px-2.5 py-1.5 rounded-xl"
                  >
                    แผนที่
                  </button>
                  <a
                    href={getLineShareHref(j)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onNotifyLineShare(j.id)}
                    className="bg-[#06C755]/15 text-[#059640] font-bold text-[11px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1"
                  >
                    <i className="fa-brands fa-line" /> แชร์เข้า LINE
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenChat(j.id)}
                    className="bg-slate-100 text-slate-800 font-bold text-[11px] px-2.5 py-1.5 rounded-xl"
                  >
                    แชท ({(j.chats || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTaxVoucher(j.id, '50TAWI')}
                    className="bg-purple-50 text-purple-800 font-bold text-[11px] px-2.5 py-1.5 rounded-xl"
                  >
                    50 ทวิ
                  </button>
                </div>

                {j.status === 'ACCEPTED' && (
                  <>
                    <TrackingTimeline
                      job={j}
                      isCarrier={false}
                      onAdvanceStage={onAdvanceStage}
                      onConfirmUnloadingTransfer={onConfirmUnloadingTransfer}
                    />

                    <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2 grid grid-cols-2 gap-1.5 text-[10px]">
                      <div className="space-y-1">
                        <label className="block bg-white border border-amber-300 rounded-lg p-1.5 text-center cursor-pointer">
                          <div className="font-bold text-slate-800">
                            {isUploadingSlip
                              ? '⏳ กำลังอัปโหลด...'
                              : ev.slipTransfer
                              ? '✅ เปลี่ยนสลิปโอน'
                              : '+ แนบสลิปโอนเงิน'}
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploadingSlip}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onUploadEvidence(j.id, 'slipTransfer', file);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                        {ev.slipTransfer?.image && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewImage(ev.slipTransfer!.image, `สลิปโอนเงิน ${j.id}`)
                            }
                            className="w-full bg-amber-100 text-amber-900 font-bold py-1 rounded-lg flex items-center justify-center gap-1"
                          >
                            <i className="fa-solid fa-image" /> ดูสลิป ({ev.slipTransfer.uploadedAt})
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="block bg-white border border-emerald-300 rounded-lg p-1.5 text-center cursor-pointer">
                          <div className="font-bold text-emerald-800">
                            {isUploadingEpod
                              ? '⏳ กำลังอัปโหลด...'
                              : ev.epod
                              ? '✅ อัปโหลด e-POD ใหม่'
                              : '+ ใบรับของ e-POD'}
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploadingEpod}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onUploadEvidence(j.id, 'epod', file);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                        {ev.epod?.image && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewImage(ev.epod!.image, `ใบรับของ e-POD ${j.id}`)
                            }
                            className="w-full bg-emerald-100 text-emerald-900 font-bold py-1 rounded-lg flex items-center justify-center gap-1"
                          >
                            <i className="fa-solid fa-file-image" /> ดู e-POD ({ev.epod.uploadedAt})
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {j.trackingStage === 5 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-950">ให้คะแนนคนขับ:</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onRateDriver(j.id, st)}
                          className={`text-sm ${
                            (j.driverRating || 0) >= st ? 'text-amber-400' : 'text-slate-300'
                          }`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
