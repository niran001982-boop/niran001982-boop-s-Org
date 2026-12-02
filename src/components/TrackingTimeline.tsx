import React from 'react';
import type { Job } from '../types/lensong';

interface TrackingTimelineProps {
  job: Job;
  isCarrier: boolean;
  onAdvanceStage: (jobId: string, nextStage: number) => void;
  onConfirmUnloadingTransfer: (jobId: string) => void;
}

const NEXT_ACTIONS: Record<
  number,
  { step: number; label: string; color: string }
> = {
  0: { step: 1, label: '1. กดเช็กอินเริ่มขึ้นสินค้า', color: 'bg-amber-400 text-slate-900' },
  1: { step: 2, label: '2. กดยืนยันขึ้นสินค้าเสร็จ', color: 'bg-blue-600 text-white' },
  2: { step: 3, label: '3. กดเริ่มออกเดินทาง', color: 'bg-indigo-600 text-white' },
  3: { step: 4, label: '4. กดถึงจุดหมายเริ่มลงสินค้า', color: 'bg-purple-600 text-white' },
  4: {
    step: 5,
    label: '5. กดลงเสร็จ ➔ รอ/รับโอนปิดยอด & รถว่าง',
    color: 'bg-emerald-600 text-white',
  },
};

export const TrackingTimeline: React.FC<TrackingTimelineProps> = ({
  job,
  isCarrier,
  onAdvanceStage,
  onConfirmUnloadingTransfer,
}) => {
  const t = job.timestamps || {};
  const s = job.trackingStage || 0;
  const isCodOnUnload = (job.paymentTerm || '').includes('ลงเสร็จโอน');
  const btnCfg = NEXT_ACTIONS[s];

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-[11px]">
      <div className="flex items-center justify-between font-bold text-slate-800">
        <span>⏱️ เวลาเดินรถ 5 ขั้นตอน (ซิงก์เรียลไทม์)</span>
        {s === 5 ? (
          <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px]">
            🟢 รถว่างพร้อมรับงานต่อ
          </span>
        ) : (
          <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-[10px]">
            กำลังดำเนินการ
          </span>
        )}
      </div>

      <div className="space-y-1 text-slate-600">
        <div>
          1. ขึ้นสินค้า: <b className="text-slate-900">{t.loadingStart || '-'}</b>
        </div>
        <div>
          2. ขึ้นเสร็จ: <b className="text-slate-900">{t.loadingEnd || '-'}</b>
        </div>
        <div>
          3. กำลังเดินทาง: <b className="text-slate-900">{t.inTransit || '-'}</b>
        </div>
        <div>
          4. ลงสินค้า: <b className="text-slate-900">{t.unloadingStart || '-'}</b>
        </div>
        <div>
          5. ลงเสร็จ:{' '}
          <b className={s === 5 ? 'text-emerald-700' : 'text-slate-900'}>
            {t.unloadingEnd ? `${t.unloadingEnd} (🟢 รถว่างพร้อมรับงานต่อ)` : '-'}
          </b>
        </div>
      </div>

      {isCodOnUnload && s >= 4 && (
        <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2">
          {job.unloadingTransferConfirmed ? (
            <span className="text-[10px] font-bold text-emerald-700">
              ✅ ผู้จ้างยืนยันโอนเงินลงเสร็จแล้ว ({job.unloadingTransferTime || 'เรียบร้อย'})
            </span>
          ) : !isCarrier ? (
            <button
              type="button"
              onClick={() => onConfirmUnloadingTransfer(job.id)}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-2 rounded-xl text-xs"
            >
              💸 กดยืนยันโอนเงินลงเสร็จให้คนขับ
            </button>
          ) : (
            <span className="text-[10px] font-bold text-amber-700">
              ⏳ รอผู้จ้างกดยืนยันโอนเงินหลังลงเสร็จ
            </span>
          )}
        </div>
      )}

      {isCarrier && btnCfg && (
        <button
          type="button"
          onClick={() => onAdvanceStage(job.id, btnCfg.step)}
          className={`w-full ${btnCfg.color} font-extrabold py-2.5 rounded-xl text-xs shadow-sm mt-1`}
        >
          {btnCfg.label}
        </button>
      )}
    </div>
  );
};
