import React, { useState } from 'react';
import type { BlacklistRecord, Job, Member, MemberRole } from '../types/lensong';

interface ProfileTaxViewProps {
  currentMember: Member | null;
  jobs: Job[];
  blacklistRecords: BlacklistRecord[];
  uploadingAvatar: boolean;
  onUploadAvatar: (file: File) => void;
  onOpenTaxKyc: () => void;
  onSwitchRole: (role: MemberRole) => void;
  onOpenBlacklistReport: () => void;
  onExportTaxCsv: (mode: 'PND3' | 'PND53') => void;
  onOpenTaxVoucher: (jobId: string, docType: '50TAWI' | 'RECEIPT') => void;
  onPreviewImage: (url: string, title: string) => void;
}

const DOC_LABELS: Record<string, string> = {
  frontId: 'บัตรหน้า',
  backId: 'บัตรหลัง',
  bizDoc: 'เอกสารบริษัท',
  licenseDoc: 'ใบขับขี่/เล่ม',
  truckPhoto: 'รูปตัวรถ',
};

export const ProfileTaxView: React.FC<ProfileTaxViewProps> = ({
  currentMember,
  jobs,
  blacklistRecords,
  uploadingAvatar,
  onUploadAvatar,
  onOpenTaxKyc,
  onSwitchRole,
  onOpenBlacklistReport,
  onExportTaxCsv,
  onOpenTaxVoucher,
  onPreviewImage,
}) => {
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'OPEN' | 'ACCEPTED'>('ALL');

  const totalTrips = jobs.length;
  const completedTrips = jobs.filter(
    (j) => j.trackingStage === 5 || j.status === 'ACCEPTED'
  ).length;
  const totalVolume = jobs.reduce(
    (sum, j) => sum + j.freightFee + j.laborFee + Number(j.extraFee || 0),
    0
  );

  const isShipper = currentMember?.role === 'SHIPPER';
  const filteredHistory = jobs.filter(
    (j) => historyFilter === 'ALL' || j.status === historyFilter
  );

  const docEntries = Object.entries(currentMember?.docs || {}).filter(([, src]) =>
    Boolean(src)
  );

  const avatarSrc =
    currentMember?.avatarUrl ||
    `https://placehold.co/120x120/0f172a/fbbf24?text=${encodeURIComponent(
      (currentMember?.name || 'LS').slice(0, 2)
    )}`;

  return (
    <main className="space-y-4">
      {/* การ์ดโปรไฟล์หลัก + อัปโหลดรูปโปรไฟล์/โลโก้ขึ้น Firebase Storage */}
      <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <img
                src={avatarSrc}
                alt="รูปโปรไฟล์"
                className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-400 shadow-sm"
              />
              <label
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-slate-900 text-amber-400 border-2 border-white flex items-center justify-center cursor-pointer shadow"
                title="เปลี่ยนรูปโปรไฟล์ / โลโก้บริษัท"
              >
                <i
                  className={`fa-solid ${
                    uploadingAvatar ? 'fa-spinner fa-spin' : 'fa-camera'
                  } text-[11px]`}
                />
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingAvatar}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadAvatar(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                  {currentMember
                    ? isShipper
                      ? '🏢 ผู้จ้างงาน / บริษัท'
                      : '🚛 ผู้รับจ้าง / คนขับรถ'
                    : 'ผู้ใช้งานทั่วไป'}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    currentMember?.taxVerified
                      ? 'bg-emerald-100 text-emerald-800'
                      : currentMember
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {currentMember?.taxVerified
                    ? '✅ ยืนยัน KYC แล้ว'
                    : currentMember
                    ? '⏳ รอยืนยัน KYC'
                    : 'รอยืนยันตัวตน'}
                </span>
              </div>
              <h2 className="text-sm font-extrabold text-slate-900 truncate mt-1">
                {currentMember ? currentMember.name : 'ผู้เยี่ยมชม (กดเข้าสู่ระบบ)'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {currentMember
                  ? `${currentMember.phone || 'ยังไม่ระบุเบอร์โทร'} • รหัสเชิญ ${
                      currentMember.referralCode || 'LS-8899'
                    }`
                  : 'อัปโหลดรูปโปรไฟล์และกรอกข้อมูลได้ด้านล่าง'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenTaxKyc}
            className="bg-amber-400 hover:bg-amber-300 text-slate-900 font-extrabold text-[11px] px-3 py-1.5 rounded-xl shrink-0"
          >
            แก้ไขข้อมูล
          </button>
        </div>

        {/* สลับบทบาทการใช้งาน ผู้จ้าง / ผู้รับจ้าง */}
        <div className="bg-slate-100 p-1 rounded-xl grid grid-cols-2 gap-1 text-xs">
          <button
            type="button"
            onClick={() => onSwitchRole('SHIPPER')}
            className={`py-2 rounded-lg font-bold ${
              isShipper ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            🏢 บัญชีผู้จ้างงาน
          </button>
          <button
            type="button"
            onClick={() => onSwitchRole('DRIVER')}
            className={`py-2 rounded-lg font-bold ${
              !isShipper ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            🚛 บัญชีผู้รับจ้าง / คนขับ
          </button>
        </div>

        {/* สถิติภาพรวม */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
            <div className="text-sm font-extrabold text-slate-900">{totalTrips}</div>
            <div className="text-[10px] text-slate-500">งานทั้งหมด</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
            <div className="text-sm font-extrabold text-emerald-600">{completedTrips}</div>
            <div className="text-[10px] text-slate-500">สำเร็จแล้ว</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
            <div className="text-sm font-extrabold text-amber-600">
              ฿{totalVolume.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-500">ยอดเงินหมุนเวียน</div>
          </div>
        </div>

        {/* รายละเอียด KYC */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
          {currentMember ? (
            <>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">ชื่อบัญชี / บริษัท:</span>
                <b>{currentMember.name}</b>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">เบอร์โทรศัพท์:</span>
                <b>{currentMember.phone || '-'}</b>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200">
                <span className="text-slate-500">เลขผู้เสียภาษี 13 หลัก:</span>
                <b className="font-mono">{currentMember.taxId || 'ยังไม่ระบุ'}</b>
              </div>
              {isShipper ? (
                <>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">สาขา / สถานประกอบการ:</span>
                    <b>{currentMember.companyBranch || 'สำนักงานใหญ่'}</b>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">สินค้าขนส่งประจำ:</span>
                    <b>{currentMember.defaultCargo || '-'}</b>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">บัญชีรับโอนค่าเที่ยว:</span>
                    <b className="text-emerald-700">
                      {currentMember.bankAcc
                        ? `${currentMember.bankName} (${currentMember.bankAcc})`
                        : 'ยังไม่ระบุ'}
                    </b>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">ทะเบียนรถ / ใบขับขี่:</span>
                    <b>
                      {currentMember.truckPlate || '-'} (หมดอายุ{' '}
                      {currentMember.licenseExpiry || '-'})
                    </b>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">ประเภทรถ / ตัวถัง:</span>
                    <b className="text-right max-w-[60%] truncate">
                      {currentMember.vehicleType || '-'}
                      {currentMember.vehicleDetail ? ` (${currentMember.vehicleDetail})` : ''}
                    </b>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span className="text-slate-500">ขนาดรถ (กxยxส) / น้ำหนัก:</span>
                    <b className="font-mono">
                      {currentMember.truckWidth || '-'}×{currentMember.truckLength || '-'}×
                      {currentMember.truckHeight || '-'} ม. •{' '}
                      {currentMember.maxWeightTon ? `${currentMember.maxWeightTon} ตัน` : '-'}
                    </b>
                  </div>
                </>
              )}
              <div className="flex justify-between py-1">
                <span className="text-slate-500">ที่อยู่ใบ 50 ทวิ:</span>
                <b className="text-right max-w-[60%] truncate">
                  {currentMember.address || '-'}
                </b>
              </div>
            </>
          ) : (
            <div className="text-slate-500">
              ยังไม่ได้เข้าสู่ระบบ กดปุ่ม &quot;เข้าสู่ระบบ&quot; ด้านบนเพื่อสมัครด่วนด้วย LINE
            </div>
          )}
        </div>

        {/* แกลเลอรีรูปภาพเอกสาร */}
        {docEntries.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-700">
              📸 รูปภาพเอกสารและรูปถ่ายที่อัปโหลดไว้ (Firebase Storage):
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {docEntries.map(([k, src]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onPreviewImage(src as string, DOC_LABELS[k] || 'เอกสาร')}
                  className="bg-slate-100 rounded-lg p-1 text-center border border-slate-200 hover:border-amber-400"
                >
                  <img
                    src={src as string}
                    alt={DOC_LABELS[k] || k}
                    className="w-full h-12 object-cover rounded"
                  />
                  <div className="text-[9px] font-bold text-slate-600 mt-0.5 truncate">
                    {DOC_LABELS[k] || 'เอกสาร'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ตรวจสอบเครดิตคู่ค้า & แบล็กลิสต์ */}
      <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">
            🛡️ ตรวจสอบเครดิตคู่ค้า & แบล็กลิสต์
          </h3>
          <button
            type="button"
            onClick={onOpenBlacklistReport}
            className="bg-rose-600 text-white font-bold text-[10px] px-2.5 py-1.5 rounded-xl"
          >
            + รายงานคู่ค้า
          </button>
        </div>
        <div className="space-y-1.5 text-xs">
          {blacklistRecords.map((b) => (
            <div
              key={b.id}
              className="bg-rose-50/70 border border-rose-200 rounded-xl p-2.5 space-y-0.5"
            >
              <div className="flex justify-between font-bold text-rose-900">
                <span className="truncate">{b.target}</span>
                <span className="text-[9px] bg-rose-200 text-rose-950 px-1.5 py-0.5 rounded shrink-0">
                  {b.status === 'SUSPENDED' ? 'ระงับบัญชีแล้ว' : 'กำลังตรวจสอบ'}
                </span>
              </div>
              <div className="text-[11px] font-semibold text-rose-700">{b.issue}</div>
              <div className="text-[10px] text-slate-600">{b.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ประวัติงานย้อนหลัง */}
      <section className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900">ประวัติงานและรายการย้อนหลัง</h3>
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value as 'ALL' | 'OPEN' | 'ACCEPTED')}
            className="bg-slate-100 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold"
          >
            <option value="ALL">ทั้งหมด</option>
            <option value="OPEN">รอรับงาน</option>
            <option value="ACCEPTED">กำลังวิ่ง / สำเร็จ</option>
          </select>
        </div>

        <div className="space-y-2">
          {filteredHistory.length === 0 ? (
            <div className="text-center text-slate-400 text-xs py-4">
              ยังไม่มีประวัติงานในหมวดหมู่นี้
            </div>
          ) : (
            filteredHistory.map((j) => {
              const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
              const isDone = j.trackingStage === 5;
              return (
                <div
                  key={j.id}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-slate-900">{j.id}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800'
                            : j.status === 'ACCEPTED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isDone ? 'ส่งสำเร็จ' : j.status === 'ACCEPTED' ? 'กำลังวิ่ง' : 'รอรับงาน'}
                      </span>
                    </div>
                    <div className="font-bold text-slate-800 truncate mt-0.5">
                      {j.origin} ➔ {j.dest}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {j.date} • {j.truckType} {j.driverPlate ? `(${j.driverPlate})` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-extrabold text-emerald-700">
                      ฿{total.toLocaleString()}
                    </div>
                    <div className="text-[9px] text-slate-400">{j.paymentTerm}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* เอกสารภาษี 50 ทวิ & ภ.ง.ด.3 / 53 */}
      <section className="bg-white rounded-2xl p-4 border border-purple-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[9px] bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold">
              AUTO-TAX ENGINE
            </span>
            <h2 className="text-sm font-extrabold text-slate-900 mt-0.5">
              เอกสารภาษี 50 ทวิ & ภ.ง.ด.3 / 53
            </h2>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onExportTaxCsv('PND3')}
              className="bg-blue-600 text-white font-bold px-2.5 py-1 rounded-lg text-[10px]"
            >
              ภ.ง.ด.3
            </button>
            <button
              type="button"
              onClick={() => onExportTaxCsv('PND53')}
              className="bg-indigo-600 text-white font-bold px-2.5 py-1 rounded-lg text-[10px]"
            >
              ภ.ง.ด.53
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {jobs.map((j) => {
            const isCorp = j.payerEntity !== 'INDIVIDUAL';
            const isLease = (j.contractType || '').startsWith('LEASE_');
            const wht = isCorp
              ? Math.round(j.freightFee * (isLease ? 0.05 : 0.01)) +
                Math.round(j.laborFee * 0.03)
              : 0;
            const total = j.freightFee + j.laborFee + Number(j.extraFee || 0);
            return (
              <div
                key={j.id}
                className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs space-y-1.5"
              >
                <div className="flex justify-between font-bold">
                  <span>
                    {j.id} ({j.origin} ➔ {j.dest})
                  </span>
                  <span className="text-emerald-700">สุทธิ ฿{(total - wht).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    ยอดรวม ฿{total.toLocaleString()} • ภาษีหัก ณ ที่จ่าย ฿{wht.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenTaxVoucher(j.id, '50TAWI')}
                    className="text-purple-700 font-bold underline"
                  >
                    ดูใบ 50 ทวิ
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
