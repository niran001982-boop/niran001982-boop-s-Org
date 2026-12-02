import React from 'react';
import type { FleetTruck, Job } from '../types/lensong';

interface FleetMapViewProps {
  jobs: Job[];
  selectedJobId: string;
  onSelectJobId: (id: string) => void;
  fleetTrucks: FleetTruck[];
  onTriggerSos: () => void;
  onOpenAddTruck: () => void;
  onToggleTruckStatus: (truckId: string) => void;
}

const STAGE_LABELS = [
  'รอเช็กอินต้นทาง',
  'กำลังขึ้นสินค้า',
  'ขึ้นสินค้าเสร็จแล้ว',
  'กำลังเดินทางบนเส้นทาง',
  'ถึงปลายทางกำลังลงของ',
  'ส่งมอบเสร็จสิ้น',
];

export const FleetMapView: React.FC<FleetMapViewProps> = ({
  jobs,
  selectedJobId,
  onSelectJobId,
  fleetTrucks,
  onTriggerSos,
  onOpenAddTruck,
  onToggleTruckStatus,
}) => {
  const job = jobs.find((j) => j.id === selectedJobId) || jobs[0];
  const stage = job?.trackingStage || 0;
  const gmapsEmbedUrl = job
    ? `https://maps.google.com/maps?saddr=${encodeURIComponent(job.origin)}&daddr=${encodeURIComponent(job.dest)}&hl=th&output=embed`
    : '';
  const gmapsDirectionsUrl = job
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(job.origin)}&destination=${encodeURIComponent(job.dest)}&travelmode=driving`
    : 'https://maps.google.com';

  return (
    <main className="space-y-4">
      <section className="bg-white rounded-2xl overflow-hidden border border-slate-200 shadow-sm">
        <div className="p-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">แผนที่นำทางเส้นทางวิ่งจริง</h2>
          <select
            value={job?.id || ''}
            onChange={(e) => onSelectJobId(e.target.value)}
            className="bg-slate-100 border border-slate-300 rounded-xl px-2 py-1.5 text-[11px] font-bold max-w-[175px]"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.id}: {j.origin}➔{j.dest}
              </option>
            ))}
          </select>
        </div>

        {job ? (
          <>
            <div className="relative w-full h-64 bg-slate-200">
              <iframe
                src={gmapsEmbedUrl}
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title={`Google Maps เส้นทาง ${job.origin} ไป ${job.dest}`}
              />
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                <span className="bg-slate-900/90 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow">
                  {job.origin} ➔ {job.dest}
                </span>
                <span className="bg-emerald-600/95 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow">
                  {STAGE_LABELS[stage] || 'พร้อมเดินทาง'}
                </span>
              </div>
            </div>
            <div className="text-[11px] text-slate-700 flex items-center justify-between bg-white px-3 py-2.5 border-t border-slate-200">
              <span className="truncate">
                รถวิ่ง: <b>{job.driverPlate || 'รอจัดรถ'}</b>
              </span>
              <span className="shrink-0 text-slate-500">{job.truckType}</span>
            </div>
          </>
        ) : (
          <div className="p-8 text-center text-xs text-slate-400">ยังไม่มีใบงานในระบบ</div>
        )}

        <div className="p-3 bg-slate-50 border-t border-slate-200 grid grid-cols-2 gap-2">
          <a
            href={gmapsDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-slate-900 text-white font-bold py-2.5 rounded-xl text-xs text-center flex items-center justify-center gap-1"
          >
            <i className="fa-solid fa-diamond-turn-right text-amber-400" /> นำทาง Google Maps
          </a>
          <button
            type="button"
            onClick={onTriggerSos}
            className="bg-rose-600 text-white font-bold py-2.5 rounded-xl text-xs"
          >
            <i className="fa-solid fa-triangle-exclamation mr-1" /> SOS รถเสียฉุกเฉิน
          </button>
        </div>
      </section>

      <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">กองรถว่างพร้อมจับคู่อัตโนมัติ</h3>
            <p className="text-[10px] text-slate-500">จัดการสถานะรถและจ่ายงานให้รถในสังกัด</p>
          </div>
          <button
            type="button"
            onClick={onOpenAddTruck}
            className="bg-amber-400 text-slate-900 font-extrabold text-xs px-3 py-1.5 rounded-xl"
          >
            + เพิ่มรถ
          </button>
        </div>

        <div className="space-y-2">
          {fleetTrucks.map((t) => (
            <div
              key={t.id}
              className="bg-slate-50 rounded-xl p-2.5 border border-slate-200 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-extrabold text-slate-900 truncate">{t.plate}</div>
                <div className="text-[10px] text-slate-500">
                  {t.kind}
                  {t.vehicleDetail ? ` (${t.vehicleDetail})` : ''} • จุดจอด: {t.location}
                </div>
                {(t.truckWidth || t.truckLength || t.truckHeight || t.maxWeightTon) && (
                  <div className="text-[10px] font-mono text-indigo-700 font-semibold mt-0.5">
                    ขนาด {t.truckWidth || '-'}×{t.truckLength || '-'}×{t.truckHeight || '-'} ม. •{' '}
                    บรรทุกสูงสุด {t.maxWeightTon || '-'} ตัน
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onToggleTruckStatus(t.id)}
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                  t.status === 'READY'
                    ? 'bg-emerald-100 text-emerald-800'
                    : t.status === 'MAINTENANCE'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {t.status === 'READY'
                  ? '🟢 รถว่าง'
                  : t.status === 'MAINTENANCE'
                  ? '🔴 ซ่อมบำรุง'
                  : '🟡 กำลังวิ่ง'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
};
