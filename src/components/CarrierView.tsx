import React, { useState, useMemo } from 'react';
import type { Job } from '../types/lensong';
import {
  DEST_PROVINCES,
  ORIGIN_PROVINCES,
  formatDetentionTime,
  getPlatformServiceFeeByTruck,
  getRecommendedFreightRate,
  getRouteDistanceKm,
} from '../data/constants';
import { TrackingTimeline } from './TrackingTimeline';

interface CarrierViewProps {
  jobs: Job[];
  freeJobQuota: number;
  lineShareHref: string;
  uploadingKey: string | null;
  onShareInvite: () => void;
  onAcceptJob: (jobId: string) => void;
  onOpenCounterOffer: (jobId: string) => void;
  onOpenRouteMap: (jobId: string) => void;
  onOpenChat: (jobId: string) => void;
  onToggleDetentionTimer: (jobId: string) => void;
  onAdvanceStage: (jobId: string, nextStage: number) => void;
  onConfirmUnloadingTransfer: (jobId: string) => void;
  onUploadEvidence: (jobId: string, evidenceType: 'slipTransfer' | 'epod', file: File) => void;
  onPreviewImage: (url: string, title: string) => void;
}

export const CarrierView: React.FC<CarrierViewProps> = ({
  jobs,
  freeJobQuota,
  lineShareHref,
  uploadingKey,
  onShareInvite,
  onAcceptJob,
  onOpenCounterOffer,
  onOpenRouteMap,
  onOpenChat,
  onToggleDetentionTimer,
  onAdvanceStage,
  onConfirmUnloadingTransfer,
  onUploadEvidence,
  onPreviewImage,
}) => {
  const [originFilter, setOriginFilter] = useState('ALL');
  const [destPinFilter, setDestPinFilter] = useState('ALL');
  const [fuelPerKm, setFuelPerKm] = useState(6.2);
  const [tollFee, setTollFee] = useState(0);

  const sortedJobs = useMemo(
    () => [...jobs].sort((a, b) => (b.isUrgentBoost ? 1 : 0) - (a.isUrgentBoost ? 1 : 0)),
    [jobs]
  );

  const activeJobs = useMemo(
    () => sortedJobs.filter((j) => j.status === 'ACCEPTED'),
    [sortedJobs]
  );

  const openJobs = useMemo(
    () =>
      sortedJobs.filter(
        (j) =>
          j.status === 'OPEN' &&
          (originFilter === 'ALL' || j.origin === originFilter) &&
          (destPinFilter === 'ALL' || j.dest === destPinFilter)
      ),
    [sortedJobs, originFilter, destPinFilter]
  );

  return (
    <main className="space-y-4">
      {/* เรดาร์ปักหมุดหาเที่ยวกลับ & คำนวณกำไรสุทธิต่อเที่ยว */}
      <section className="bg-slate-900 text-white rounded-2xl p-3.5 shadow space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-bold">
              LENSONG BACKHAUL RADAR
            </span>
            <h2 className="text-sm font-extrabold mt-1">เรดาร์หาเที่ยวกลับ & คำนวณกำไรสุทธิ</h2>
          </div>
          <a
            href={lineShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onShareInvite}
            className="bg-[#06C755] text-white font-bold text-[10px] px-2.5 py-2 rounded-xl flex items-center gap-1 shrink-0 shadow"
          >
            <i className="fa-brands fa-line text-sm" /> เชิญรับฟรี +1
          </a>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-xl px-2 py-2 text-[11px] text-white"
          >
            <option value="ALL">จุดขึ้นของ: ทุกจังหวัด</option>
            {ORIGIN_PROVINCES.map((p) => (
              <option key={p} value={p}>
                ขึ้นของ: {p}
              </option>
            ))}
          </select>
          <select
            value={destPinFilter}
            onChange={(e) => setDestPinFilter(e.target.value)}
            className="w-full bg-slate-800 border border-emerald-600/60 rounded-xl px-2 py-2 text-[11px] text-emerald-300 font-semibold"
          >
            <option value="ALL">🎯 ปักหมุดปลายทาง: ทั้งหมด</option>
            {DEST_PROVINCES.map((p) => (
              <option key={p} value={p}>
                กลับ: {p}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-slate-800/80 border border-slate-700 rounded-xl p-2 text-[11px]">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[10px]">ค่าน้ำมัน/กม.:</span>
            <input
              type="number"
              value={fuelPerKm}
              step={0.1}
              min={1}
              onChange={(e) => setFuelPerKm(Number(e.target.value || 0))}
              className="w-16 bg-slate-900 border border-slate-600 rounded-lg px-1.5 py-1 text-right font-bold text-amber-400 text-xs"
            />
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[10px]">ค่าทางด่วน/ด่าน:</span>
            <input
              type="number"
              value={tollFee}
              step={50}
              min={0}
              onChange={(e) => setTollFee(Number(e.target.value || 0))}
              className="w-20 bg-slate-900 border border-slate-600 rounded-lg px-1.5 py-1 text-right font-bold text-sky-400 text-xs"
            />
          </div>
        </div>
      </section>

      {/* งานที่คนขับรับแล้ว */}
      {activeJobs.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-extrabold text-slate-800 px-1">
            🚛 งานที่กำลังวิ่ง (บันทึกเวลา 5 ขั้นตอน & จับเวลารอคิว)
          </h3>
          <div className="space-y-3">
            {activeJobs.map((j) => {
              const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
              const ev = j.evidence || {};
              const isUploadingEpod = uploadingKey === `${j.id}-epod`;

              return (
                <div
                  key={j.id}
                  className="bg-white rounded-2xl p-3.5 border border-emerald-300 shadow-sm space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 truncate">
                      {j.id} • {j.origin} ➔ {j.dest}
                    </span>
                    <span className="text-sm font-extrabold text-emerald-600 shrink-0">
                      ฿{total.toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span>
                      โทรผู้จ้าง: <b className="text-slate-900">{j.shipperPhone}</b>
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenRouteMap(j.id)}
                        className="bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-lg"
                      >
                        แผนที่
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChat(j.id)}
                        className="bg-slate-100 text-slate-800 font-bold px-2.5 py-1 rounded-lg"
                      >
                        แชท ({(j.chats || []).length})
                      </button>
                    </div>
                  </div>

                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <div className="font-bold text-amber-950 truncate">
                        ⏳ จับเวลารอขึ้น-ลงสินค้า
                      </div>
                      <div className="font-mono text-slate-700 font-bold text-[10px]">
                        {formatDetentionTime(j.detentionSeconds)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleDetentionTimer(j.id)}
                      className={`${
                        j.detentionRunning ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                      } font-bold px-2.5 py-1.5 rounded-xl text-[10px] shrink-0`}
                    >
                      {j.detentionRunning ? 'หยุดเวลา' : 'เริ่มจับเวลา'}
                    </button>
                  </div>

                  <TrackingTimeline
                    job={j}
                    isCarrier={true}
                    onAdvanceStage={onAdvanceStage}
                    onConfirmUnloadingTransfer={onConfirmUnloadingTransfer}
                  />

                  {/* เอกสารหลักฐานฝั่งคนขับ: ดูสลิปผู้จ้าง + อัปโหลด e-POD ขึ้น Firebase Storage */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 grid grid-cols-2 gap-1.5 text-[10px]">
                    <div>
                      {ev.slipTransfer?.image ? (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewImage(ev.slipTransfer!.image, `สลิปโอนเงิน ${j.id}`)
                          }
                          className="w-full bg-amber-100 text-amber-950 font-bold py-1.5 px-2 rounded-lg"
                        >
                          ✅ ดูสลิปโอนเงินผู้จ้าง
                        </button>
                      ) : (
                        <div className="w-full bg-white border border-slate-200 text-slate-400 font-semibold py-1.5 px-2 rounded-lg text-center">
                          ⏳ รอสลิปจากผู้จ้าง
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block bg-white border border-emerald-300 rounded-lg py-1.5 px-2 text-center cursor-pointer font-bold text-emerald-800">
                        {isUploadingEpod
                          ? '⏳ กำลังอัปโหลด...'
                          : ev.epod
                          ? '✅ ส่ง e-POD ใหม่'
                          : '📸 ส่งใบรับของ e-POD'}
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
                          onClick={() => onPreviewImage(ev.epod!.image, `e-POD ${j.id}`)}
                          className="w-full mt-1 bg-emerald-100 text-emerald-900 font-bold py-1 rounded-lg"
                        >
                          ดู e-POD ที่ส่งแล้ว
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* กระดานงานว่าง */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-extrabold text-slate-800">กระดานงานว่างโอนตรง 100%</h3>
          <span className="text-[11px] font-bold text-emerald-600">{openJobs.length} งานว่าง</span>
        </div>

        <div className="space-y-3">
          {openJobs.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-400 border border-slate-200">
              ยังไม่มีงานว่างในจังหวัดที่เลือก
            </div>
          ) : (
            openJobs.map((j) => {
              const km = getRouteDistanceKm(j.origin, j.dest);
              const estFuel = Math.round(km * fuelPerKm);
              const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
              const estNetProfit = Math.max(0, total - estFuel - tollFee);
              const benchmark =
                j.benchmarkFee ||
                getRecommendedFreightRate(j.origin, j.dest, j.truckType, j.contractType)
                  .recommended;
              const isUnderPriced = j.freightFee < Math.round(benchmark * 0.85);
              const fee = getPlatformServiceFeeByTruck(j.truckType);
              const btnLabel =
                freeJobQuota > 0 ? `รับงานฟรี (${freeJobQuota})` : `รับงาน (-฿${fee})`;

              return (
                <div
                  key={j.id}
                  className={`bg-white rounded-2xl p-3.5 border ${
                    j.isUrgentBoost
                      ? 'border-rose-400'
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
                          🚀 ด่วนพิเศษ
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {j.date} เวลา {j.time} น.
                    </span>
                  </div>

                  <div>
                    <div className="font-extrabold text-sm text-slate-900 truncate">
                      {j.origin} ➔ {j.dest} ({km} กม.)
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {j.reqVehicleType || j.truckType}
                      {j.reqVehicleDetail ? ` (${j.reqVehicleDetail})` : ''} • {j.cargo}
                    </div>
                    {(j.reqMinWidth || j.reqMinLength || j.reqMinHeight || j.cargoWeightTon) && (
                      <div className="text-[10px] font-mono text-indigo-700 font-semibold mt-0.5">
                        สเปคขั้นต่ำ {j.reqMinWidth || '-'}×{j.reqMinLength || '-'}×
                        {j.reqMinHeight || '-'} ม. • สินค้า {j.cargoWeightTon || '-'} ตัน
                      </div>
                    )}
                  </div>

                  <div className="bg-indigo-50 rounded-xl p-2 text-[11px] text-indigo-950 flex justify-between">
                    <span>
                      น้ำมัน ~฿{estFuel.toLocaleString()} + ทางด่วน ฿{tollFee.toLocaleString()}
                    </span>
                    <b>กำไรสุทธิ ~฿{estNetProfit.toLocaleString()}</b>
                  </div>

                  {isUnderPriced && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-2 text-[10px] text-rose-800 font-bold">
                      ⚠️ ผู้จ้างเสนอต่ำกว่าราคากลาง (ราคากลาง ฿{benchmark.toLocaleString()}) — กด
                      &quot;ต่อรองราคา&quot; เพื่อเสนอราคาที่วิ่งได้จริง
                    </div>
                  )}

                  {(j.counterOffers || []).length > 0 && (
                    <div className="text-[10px] font-semibold text-indigo-700 bg-indigo-50/60 px-2.5 py-1 rounded-lg">
                      💬 มีข้อเสนอต่อรองแล้ว {j.counterOffers.length} รายการ (ล่าสุด ฿
                      {j.counterOffers[0].offerAmount.toLocaleString()})
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <div>
                      <div className="text-sm font-extrabold text-emerald-600">
                        ฿{total.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400">{j.paymentTerm}</div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenChat(j.id)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-2 rounded-xl text-xs"
                        title="แชทสอบถามผู้จ้าง"
                      >
                        <i className="fa-regular fa-comment-dots" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCounterOffer(j.id)}
                        className="bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-extrabold px-3 py-2 rounded-xl text-xs"
                      >
                        ต่อรองราคา
                      </button>
                      <button
                        type="button"
                        onClick={() => onAcceptJob(j.id)}
                        className="bg-[#06C755] hover:bg-[#05b34c] text-white font-extrabold px-3 py-2 rounded-xl text-xs shadow-sm"
                      >
                        {btnLabel}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </main>
  );
};
