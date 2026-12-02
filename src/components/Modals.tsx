import React, { useEffect, useRef, useState } from 'react';
import type {
  AdminRevenueLog,
  FleetTruck,
  Job,
  Member,
  MemberDocs,
  MemberRole,
  ShopConfig,
} from '../types/lensong';
import { BANK_LIST, TRUCK_TYPES, getRecommendedFreightRate } from '../data/constants';
import {
  TRUCKLINK_JOBS_ALTER_SQL,
  TRUCKLINK_USERS_ALTER_SQL,
  type SupabaseConfig,
} from '../services/supabase';

/* 1. หน้าต่างเข้าสู่ระบบ / สมัครด่วนด้วย LINE */
export const AuthModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onQuickLineLogin: (role: MemberRole) => void;
  onRegister: (name: string, phone: string, referralCode: string) => void;
}> = ({ open, onClose, onQuickLineLogin, onRegister }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [refCode, setRefCode] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] rounded-3xl p-5 space-y-3.5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            เข้าสู่ระบบ / สมัครสมาชิก แล่นส่ง
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="bg-[#06C755]/10 border border-[#06C755]/30 rounded-2xl p-3.5 space-y-2.5">
          <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <i className="fa-brands fa-line text-[#06C755] text-lg" /> สมัครด่วนด้วย LINE
            (รับสิทธิ์กดงานฟรี 3 ครั้ง)
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onQuickLineLogin('DRIVER')}
              className="bg-[#06C755] text-white font-bold py-2.5 rounded-xl text-[11px]"
            >
              คนขับรถ
            </button>
            <button
              type="button"
              onClick={() => onQuickLineLogin('FLEET')}
              className="bg-[#06C755] text-white font-bold py-2.5 rounded-xl text-[11px]"
            >
              บริษัทรถ
            </button>
            <button
              type="button"
              onClick={() => onQuickLineLogin('SHIPPER')}
              className="bg-slate-900 text-white font-bold py-2.5 rounded-xl text-[11px]"
            >
              ผู้จ้างงาน
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRegister(name.trim(), phone.trim(), refCode.trim().toUpperCase());
          }}
          className="space-y-2.5 text-xs"
        >
          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-1">
              หรือสมัครด้วยชื่อและเบอร์โทรศัพท์
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="ชื่อ-นามสกุล / ชื่อบริษัท"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              placeholder="เบอร์โทรศัพท์"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2"
            />
            <input
              type="text"
              value={refCode}
              onChange={(e) => setRefCode(e.target.value)}
              placeholder="รหัสแนะนำ (ถ้ามี)"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 uppercase"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-amber-400 text-slate-900 font-extrabold py-2.5 rounded-xl"
          >
            เปิดบัญชีใช้งานทันที
          </button>
        </form>
      </div>
    </div>
  );
};

/* 2. หน้าต่างยืนยันหลักฐานภาษี & KYC (ประทับลายน้ำ PDPA + อัปโหลด Firebase Storage) */
export const TaxKycModal: React.FC<{
  open: boolean;
  member: Member | null;
  roleOverride: MemberRole | null;
  uploadingDocKey: string | null;
  onClose: () => void;
  onUploadKycDoc: (docKey: keyof MemberDocs, file: File) => void;
  onSaveKyc: (payload: Partial<Member>) => void;
}> = ({
  open,
  member,
  roleOverride,
  uploadingDocKey,
  onClose,
  onUploadKycDoc,
  onSaveKyc,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [taxId, setTaxId] = useState('');
  const [idExpiry, setIdExpiry] = useState('2030-12-31');
  const [address, setAddress] = useState('');
  const [companyBranch, setCompanyBranch] = useState('สำนักงานใหญ่');
  const [defaultCargo, setDefaultCargo] = useState('');
  const [bankName, setBankName] = useState('กสิกรไทย (KBank)');
  const [bankAcc, setBankAcc] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('2028-12-31');
  const [vehicleType, setVehicleType] = useState('6 ล้อตู้ทึบ/คอก');
  const [vehicleDetail, setVehicleDetail] = useState('');
  const [truckWidth, setTruckWidth] = useState('');
  const [truckLength, setTruckLength] = useState('');
  const [truckHeight, setTruckHeight] = useState('');
  const [maxWeightTon, setMaxWeightTon] = useState('');

  useEffect(() => {
    if (open && member) {
      setName(member.name || '');
      setPhone(member.phone || '');
      setTaxId(member.taxId || '');
      setIdExpiry(member.idExpiry || '2030-12-31');
      setAddress(member.address || '');
      setCompanyBranch(member.companyBranch || 'สำนักงานใหญ่');
      setDefaultCargo(member.defaultCargo || '');
      setBankName(member.bankName || 'กสิกรไทย (KBank)');
      setBankAcc(member.bankAcc || '');
      setTruckPlate(member.truckPlate || '');
      setLicenseExpiry(member.licenseExpiry || '2028-12-31');
      setVehicleType(member.vehicleType || '6 ล้อตู้ทึบ/คอก');
      setVehicleDetail(member.vehicleDetail || '');
      setTruckWidth(member.truckWidth ? String(member.truckWidth) : '');
      setTruckLength(member.truckLength ? String(member.truckLength) : '');
      setTruckHeight(member.truckHeight ? String(member.truckHeight) : '');
      setMaxWeightTon(member.maxWeightTon ? String(member.maxWeightTon) : '');
    }
  }, [open, member]);

  if (!open || !member) return null;

  const activeRole = roleOverride || member.role || 'DRIVER';
  const isShipper = activeRole === 'SHIPPER';
  const docs = member.docs || {};

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            ยืนยันหลักฐานภาษี & เอกสาร KYC
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveKyc({
              name: name.trim(),
              phone: phone.trim(),
              taxId: taxId.trim(),
              idExpiry,
              address: address.trim(),
              companyBranch: companyBranch.trim(),
              defaultCargo: defaultCargo.trim(),
              bankName,
              bankAcc: bankAcc.trim(),
              truckPlate: truckPlate.trim(),
              licenseExpiry,
              vehicleType: isShipper ? undefined : vehicleType,
              vehicleDetail: isShipper ? undefined : vehicleDetail.trim(),
              truckWidth: isShipper || !truckWidth ? null : Number(truckWidth),
              truckLength: isShipper || !truckLength ? null : Number(truckLength),
              truckHeight: isShipper || !truckHeight ? null : Number(truckHeight),
              maxWeightTon: isShipper || !maxWeightTon ? null : Number(maxWeightTon),
            });
          }}
          className="space-y-2.5 text-xs"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                ชื่อ-สกุล / ชื่อบริษัท
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                เบอร์โทรศัพท์
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                เลขผู้เสียภาษี 13 หลัก
              </label>
              <input
                type="text"
                maxLength={13}
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                required
                placeholder="13 หลัก"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                วันหมดอายุบัตร ปชช.
              </label>
              <input
                type="date"
                value={idExpiry}
                onChange={(e) => setIdExpiry(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="bg-slate-50 border border-slate-300 rounded-xl p-2 text-center cursor-pointer">
              <div className="font-bold text-[10px] text-slate-700">
                {uploadingDocKey === 'frontId' ? '⏳ กำลังอัปโหลด...' : '+ บัตร ปชช. ด้านหน้า'}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadKycDoc('frontId', f);
                }}
                className="hidden"
              />
              {docs.frontId && (
                <img
                  src={docs.frontId}
                  alt="บัตรหน้า"
                  className="mt-1 h-12 w-full object-cover rounded"
                />
              )}
            </label>
            <label className="bg-slate-50 border border-slate-300 rounded-xl p-2 text-center cursor-pointer">
              <div className="font-bold text-[10px] text-slate-700">
                {uploadingDocKey === 'backId' ? '⏳ กำลังอัปโหลด...' : '+ บัตร ปชช. ด้านหลัง'}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadKycDoc('backId', f);
                }}
                className="hidden"
              />
              {docs.backId && (
                <img
                  src={docs.backId}
                  alt="บัตรหลัง"
                  className="mt-1 h-12 w-full object-cover rounded"
                />
              )}
            </label>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-600 mb-1">
              ที่อยู่สำหรับออกเอกสารภาษี / ใบ 50 ทวิ
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="บ้านเลขที่ ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2"
            />
          </div>

          {isShipper ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2.5 space-y-2">
              <div className="text-[10px] font-bold text-amber-900">
                ข้อมูลเพิ่มเติมสำหรับผู้จ้างงาน (โรงงาน / ร้านค้า)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={companyBranch}
                  onChange={(e) => setCompanyBranch(e.target.value)}
                  placeholder="สาขา (เช่น สำนักงานใหญ่)"
                  className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={defaultCargo}
                  onChange={(e) => setDefaultCargo(e.target.value)}
                  placeholder="ประเภทสินค้าประจำ"
                  className="w-full bg-white border border-amber-300 rounded-lg px-2 py-1.5 text-xs"
                />
              </div>
              <label className="block bg-white border border-amber-300 rounded-xl p-2 text-center cursor-pointer">
                <div className="font-bold text-[10px] text-amber-900">
                  {uploadingDocKey === 'bizDoc'
                    ? '⏳ กำลังอัปโหลด...'
                    : '+ แนบรูปหนังสือรับรองบริษัท / ภ.พ.20 / หน้าร้าน'}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadKycDoc('bizDoc', f);
                  }}
                  className="hidden"
                />
                {docs.bizDoc && (
                  <img
                    src={docs.bizDoc}
                    alt="เอกสารบริษัท"
                    className="mt-1 h-12 w-full object-cover rounded"
                  />
                )}
              </label>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
              <div className="text-[10px] font-bold text-slate-700">
                ข้อมูลรับเงิน ใบขับขี่ & ทะเบียนรถ (สำหรับผู้รับจ้าง/คนขับ)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                >
                  {BANK_LIST.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={bankAcc}
                  onChange={(e) => setBankAcc(e.target.value)}
                  placeholder="เลขบัญชีรับโอนค่าเที่ยว"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={truckPlate}
                  onChange={(e) => setTruckPlate(e.target.value)}
                  placeholder="ป้ายทะเบียนรถ"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={licenseExpiry}
                  onChange={(e) => setLicenseExpiry(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                  title="วันหมดอายุใบขับขี่"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                >
                  {TRUCK_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={vehicleDetail}
                  onChange={(e) => setVehicleDetail(e.target.value)}
                  placeholder="รายละเอียดตัวถัง เช่น ตู้ทึบ 6 บาน"
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <div>
                  <label className="block text-[9px] font-bold text-slate-600 mb-0.5">กว้าง (ม.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={truckWidth}
                    onChange={(e) => setTruckWidth(e.target.value)}
                    placeholder="2.30"
                    className="w-full bg-white border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-600 mb-0.5">ยาว (ม.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={truckLength}
                    onChange={(e) => setTruckLength(e.target.value)}
                    placeholder="6.50"
                    className="w-full bg-white border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-600 mb-0.5">สูง (ม.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={truckHeight}
                    onChange={(e) => setTruckHeight(e.target.value)}
                    placeholder="2.40"
                    className="w-full bg-white border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-600 mb-0.5">บรรทุก (ตัน)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={maxWeightTon}
                    onChange={(e) => setMaxWeightTon(e.target.value)}
                    placeholder="8.5"
                    className="w-full bg-white border border-slate-300 rounded-lg px-1.5 py-1 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="bg-white border border-slate-300 rounded-xl p-2 text-center cursor-pointer">
                  <div className="font-bold text-[10px] text-slate-700">
                    {uploadingDocKey === 'licenseDoc'
                      ? '⏳ กำลังอัปโหลด...'
                      : '+ รูปใบขับขี่/เล่มรถ'}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadKycDoc('licenseDoc', f);
                    }}
                    className="hidden"
                  />
                  {docs.licenseDoc && (
                    <img
                      src={docs.licenseDoc}
                      alt="ใบขับขี่"
                      className="mt-1 h-12 w-full object-cover rounded"
                    />
                  )}
                </label>
                <label className="bg-white border border-slate-300 rounded-xl p-2 text-center cursor-pointer">
                  <div className="font-bold text-[10px] text-slate-700">
                    {uploadingDocKey === 'truckPhoto' ? '⏳ กำลังอัปโหลด...' : '+ รูปถ่ายตัวรถ'}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadKycDoc('truckPhoto', f);
                    }}
                    className="hidden"
                  />
                  {docs.truckPhoto && (
                    <img
                      src={docs.truckPhoto}
                      alt="ตัวรถ"
                      className="mt-1 h-12 w-full object-cover rounded"
                    />
                  )}
                </label>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl"
          >
            บันทึกข้อมูลโปรไฟล์และหลักฐาน
          </button>
        </form>
      </div>
    </div>
  );
};

/* 3. ห้องแชทประสานงานกลาง (เรียลไทม์ผ่าน Firebase RTDB) */
export const JobChatModal: React.FC<{
  job: Job | null;
  onClose: () => void;
  onSendMessage: (jobId: string, text: string) => void;
  onSendGpsPin: (jobId: string) => void;
}> = ({ job, onClose, onSendMessage, onSendGpsPin }) => {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [job?.chats?.length, job?.id]);

  if (!job) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] h-[75vh] flex flex-col rounded-3xl overflow-hidden shadow-2xl">
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
          <div className="min-w-0">
            <h3 className="font-bold text-xs truncate">
              แชท {job.id} ({job.origin} ➔ {job.dest})
            </h3>
            <div className="text-[10px] text-emerald-400">● ซิงก์ข้อความเรียลไทม์ข้ามเครื่อง</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center shrink-0"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 p-3 overflow-y-auto bg-slate-100 space-y-2 text-xs">
          {(job.chats || []).map((c, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-2.5">
              <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-0.5">
                <span className="text-slate-900">{c.sender}</span>
                <span>{c.time}</span>
              </div>
              <div className="text-slate-800 break-words">{c.text}</div>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            onSendMessage(job.id, text.trim());
            setText('');
          }}
          className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onSendGpsPin(job.id)}
            className="bg-indigo-100 text-indigo-800 px-2.5 py-2 rounded-xl text-[11px] font-bold shrink-0"
          >
            <i className="fa-solid fa-location-crosshairs" /> GPS
          </button>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="พิมพ์ข้อความ..."
            className="flex-1 min-w-0 bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="bg-amber-400 text-slate-900 font-extrabold px-3.5 py-2 rounded-xl text-xs shrink-0"
          >
            ส่ง
          </button>
        </form>
      </div>
    </div>
  );
};

/* 4. หน้าต่างเติมเครดิตผ่าน QR พร้อมเพย์จริง + แนบสลิปขึ้น Firebase Storage */
export const TopupModal: React.FC<{
  open: boolean;
  shopConfig: ShopConfig;
  uploadingSlip: boolean;
  slipPreviewUrl: string;
  onClose: () => void;
  onSelectSlipFile: (file: File) => void;
  onConfirmTopup: (amount: number) => void;
}> = ({
  open,
  shopConfig,
  uploadingSlip,
  slipPreviewUrl,
  onClose,
  onSelectSlipFile,
  onConfirmTopup,
}) => {
  const [amount, setAmount] = useState(200);

  if (!open) return null;

  const cleanPromptPay = (shopConfig.promptpay || '0899998888').replace(/\D/g, '');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">เติมเครดิตผ่าน QR พร้อมเพย์</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-700 space-y-0.5">
          <div className="font-bold text-slate-900">
            อัตราค่าบริการระบบตามขนาดรถ (หลังครบโควตาฟรี):
          </div>
          <div>
            • 4 ล้อ: <b>฿100</b> | 6 ล้อ: <b>฿200</b> | 10 ล้อ: <b>฿300</b> | เทรลเลอร์/ห้องเย็น:{' '}
            <b>฿500</b>
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-2xl p-3 text-center space-y-1.5">
          <div className="text-xs font-bold text-amber-400">{shopConfig.name}</div>
          <div className="font-mono text-base font-extrabold text-white">
            {shopConfig.promptpay}
          </div>
          <div className="bg-white rounded-xl p-2 inline-block mx-auto">
            <img
              src={`https://promptpay.io/${cleanPromptPay}/${amount}.png`}
              alt="PromptPay QR"
              className="w-28 h-28 mx-auto"
            />
            <div className="text-[11px] font-extrabold text-slate-900 mt-1">
              ยอดชำระ: ฿{amount.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={() => setAmount(200)}
            className={`border rounded-xl p-2 font-extrabold text-xs ${
              amount === 200
                ? 'bg-emerald-100 border-emerald-500 text-emerald-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
            +฿200
          </button>
          <button
            type="button"
            onClick={() => setAmount(500)}
            className={`border rounded-xl p-2 font-extrabold text-xs ${
              amount === 500
                ? 'bg-emerald-100 border-emerald-500 text-emerald-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
            +฿500
          </button>
          <button
            type="button"
            onClick={() => setAmount(1000)}
            className={`border rounded-xl p-2 font-extrabold text-xs ${
              amount === 1000
                ? 'bg-amber-100 border-amber-500 text-amber-950'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            +฿1,000
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1.5 text-xs">
          <label className="block text-[11px] font-bold text-slate-700">
            {uploadingSlip
              ? '⏳ กำลังอัปโหลดสลิปขึ้น Firebase Storage...'
              : '📎 แนบสลิปโอนเงินเพื่อเติมเครดิตเข้ากระเป๋าทันที'}
          </label>
          <input
            type="file"
            accept="image/*"
            disabled={uploadingSlip}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSelectSlipFile(file);
            }}
            className="w-full text-[11px]"
          />
          {slipPreviewUrl && (
            <img
              src={slipPreviewUrl}
              alt="สลิปเติมเครดิต"
              className="h-16 w-full object-cover rounded-lg border"
            />
          )}
        </div>

        <button
          type="button"
          disabled={uploadingSlip}
          onClick={() => onConfirmTopup(amount)}
          className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold py-2.5 rounded-xl text-xs shadow"
        >
          ยืนยันเติมเครดิต +฿{amount.toLocaleString()} ทันที
        </button>
      </div>
    </div>
  );
};

/* 5. หน้าต่างเพิ่มรถเข้ากองรถ */
export const AddTruckModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onAddTruck: (truck: Omit<FleetTruck, 'id' | 'status'>) => void;
}> = ({ open, onClose, onAddTruck }) => {
  const [plate, setPlate] = useState('');
  const [kind, setKind] = useState('6 ล้อตู้ทึบ/คอก');
  const [vehicleDetail, setVehicleDetail] = useState('');
  const [truckWidth, setTruckWidth] = useState('');
  const [truckLength, setTruckLength] = useState('');
  const [truckHeight, setTruckHeight] = useState('');
  const [maxWeightTon, setMaxWeightTon] = useState('');
  const [location, setLocation] = useState('สกลนคร');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">เพิ่มรถเข้ากองรถ แล่นส่ง</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAddTruck({
              plate: plate.trim(),
              kind,
              vehicleDetail: vehicleDetail.trim() || undefined,
              truckWidth: truckWidth ? Number(truckWidth) : null,
              truckLength: truckLength ? Number(truckLength) : null,
              truckHeight: truckHeight ? Number(truckHeight) : null,
              maxWeightTon: maxWeightTon ? Number(maxWeightTon) : null,
              location: location.trim(),
            });
            setPlate('');
            setVehicleDetail('');
            setTruckWidth('');
            setTruckLength('');
            setTruckHeight('');
            setMaxWeightTon('');
          }}
          className="space-y-2.5 text-xs"
        >
          <input
            type="text"
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            required
            placeholder="ป้ายทะเบียน เช่น 70-4589 สกลนคร"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          >
            {TRUCK_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={vehicleDetail}
            onChange={(e) => setVehicleDetail(e.target.value)}
            placeholder="ลักษณะตัวถัง เช่น ตู้ทึบเปิดข้าง 6 บาน / คอกสูง"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />
          <div className="grid grid-cols-4 gap-1.5">
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">กว้าง (ม.)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={truckWidth}
                onChange={(e) => setTruckWidth(e.target.value)}
                placeholder="2.30"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">ยาว (ม.)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={truckLength}
                onChange={(e) => setTruckLength(e.target.value)}
                placeholder="6.50"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">สูง (ม.)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={truckHeight}
                onChange={(e) => setTruckHeight(e.target.value)}
                placeholder="2.40"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-[9px] font-bold text-slate-600 mb-0.5">บรรทุก (ตัน)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={maxWeightTon}
                onChange={(e) => setMaxWeightTon(e.target.value)}
                placeholder="8.5"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-mono"
              />
            </div>
          </div>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            required
            placeholder="จังหวัดจุดจอดรถ"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />
          <button
            type="submit"
            className="w-full bg-amber-400 text-slate-900 font-extrabold py-2.5 rounded-xl"
          >
            บันทึกรถว่างพร้อมวิ่งงาน
          </button>
        </form>
      </div>
    </div>
  );
};

/* 6. หน้าต่างยื่นต่อรองราคาสำหรับคนขับ */
export const CounterOfferModal: React.FC<{
  job: Job | null;
  onClose: () => void;
  onSubmitBid: (jobId: string, offerAmount: number, reason: string) => void;
}> = ({ job, onClose, onSubmitBid }) => {
  const benchmark = job
    ? job.benchmarkFee ||
      getRecommendedFreightRate(job.origin, job.dest, job.truckType, job.contractType).recommended
    : 0;

  const [offerAmount, setOfferAmount] = useState(0);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (job) {
      setOfferAmount(Math.max(job.freightFee, benchmark));
      setReason('');
    }
  }, [job, benchmark]);

  if (!job) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900 truncate">
            ต่อรองราคาใบงาน {job.id} ({job.origin} ➔ {job.dest})
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitBid(job.id, Number(offerAmount || 0), reason.trim());
          }}
          className="space-y-2.5 text-xs"
        >
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">ราคาที่ผู้จ้างเสนอ:</span>
              <b className="text-slate-900">฿{job.freightFee.toLocaleString()}</b>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">ราคากลางมาตรฐานเส้นทางนี้:</span>
              <b className="text-emerald-700">฿{benchmark.toLocaleString()}</b>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 mb-1">
              ราคาค่าขนส่งที่คุณเสนอวิ่งได้จริง (บาท)
            </label>
            <input
              type="number"
              value={offerAmount}
              onChange={(e) => setOfferAmount(Number(e.target.value || 0))}
              required
              min={500}
              className="w-full bg-indigo-50 border border-indigo-300 rounded-xl px-3 py-2 text-sm font-extrabold text-indigo-950"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-700 mb-1">
              เหตุผล / รายละเอียด (เช่น ค่าน้ำมัน + ทางด่วน)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              placeholder="เช่น ระยะทางไกล ค่าน้ำมันไป-กลับสูง ขอยืนที่ราคากลางครับ"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
            />
          </div>

          <button
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold py-2.5 rounded-xl"
          >
            ส่งราคาต่อรองให้ผู้จ้างพิจารณา
          </button>
        </form>
      </div>
    </div>
  );
};

/* 7. หน้าต่างรายงานคู่ค้า & แบล็กลิสต์ */
export const BlacklistReportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSubmitReport: (target: string, issue: string, detail: string) => void;
}> = ({ open, onClose, onSubmitReport }) => {
  const [target, setTarget] = useState('');
  const [issue, setIssue] = useState('ค้างชำระค่าขนส่งเกินกำหนด');
  const [detail, setDetail] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-rose-700">
            🚨 รายงานคู่ค้าผิดนัด / ค้างชำระค่าขนส่ง
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitReport(target.trim(), issue, detail.trim());
            setTarget('');
            setDetail('');
          }}
          className="space-y-2.5 text-xs"
        >
          <input
            type="text"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            required
            placeholder="ชื่อคู่ค้า / ทะเบียนรถ / ชื่อบริษัท"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />
          <select
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          >
            <option value="ค้างชำระค่าขนส่งเกินกำหนด">ค้างชำระค่าขนส่งเกินกำหนด</option>
            <option value="กดรับงานแล้วเทงานไม่มาตามนัด">กดรับงานแล้วเทงานไม่มาตามนัด</option>
            <option value="หลอกให้โอนเงินนอกระบบ">หลอกให้โอนเงินนอกระบบ</option>
          </select>
          <input
            type="text"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            required
            placeholder="เลขใบงานอ้างอิง & รายละเอียด"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
          />
          <button
            type="submit"
            className="w-full bg-rose-600 text-white font-extrabold py-2.5 rounded-xl"
          >
            บันทึกลงระบบเฝ้าระวังเครดิต
          </button>
        </form>
      </div>
    </div>
  );
};

/* 8. พรีวิวเอกสารภาษี 50 ทวิ & ใบสำคัญรับเงิน */
export const AutoTaxVoucherModal: React.FC<{
  job: Job | null;
  docType: '50TAWI' | 'RECEIPT';
  onClose: () => void;
}> = ({ job, docType, onClose }) => {
  if (!job) return null;

  const isCorp = job.payerEntity !== 'INDIVIDUAL';
  const isLease = (job.contractType || '').startsWith('LEASE_');
  const whtMain = isCorp ? Math.round(job.freightFee * (isLease ? 0.05 : 0.01)) : 0;
  const whtLabor = isCorp ? Math.round(job.laborFee * 0.03) : 0;
  const total = job.freightFee + job.laborFee + Number(job.extraFee || 0);
  const totalWht = whtMain + whtLabor;
  const net = total - totalWht;

  const docText = [
    '====================================================',
    'แล่นส่ง (lensong) - เอกสารภาษีอิเล็กทรอนิกส์',
    docType === '50TAWI'
      ? 'หนังสือรับรองการหักภาษี ณ ที่จ่าย (มาตรา 50 ทวิ)'
      : 'ใบสำคัญรับเงินค่าขนส่ง (Electronic Receipt)',
    '====================================================',
    `เลขที่ใบงานอ้างอิง: ${job.id}`,
    `วันที่ทำรายการ: ${job.date} เวลา ${job.time} น.`,
    `เส้นทาง: ${job.origin} ➔ ${job.dest} (${job.truckType})`,
    `ผู้รับจ้าง / ทะเบียนรถ: ${job.driverName || '-'} (${job.driverPlate || '-'})`,
    '----------------------------------------------------',
    `1. ${
      isLease ? 'ค่าเช่ารถพร้อมคนขับ (หัก 5%)' : 'ค่าจ้างขนส่งสินค้า (หัก 1%)'
    }: ฿${job.freightFee.toLocaleString()} (หัก ฿${whtMain.toLocaleString()})`,
    `2. ค่าแรงคนยกสินค้า (หัก 3%): ฿${job.laborFee.toLocaleString()} (หัก ฿${whtLabor.toLocaleString()})`,
    `3. ค่าใช้จ่ายหน้างานเพิ่มเติม: ฿${Number(job.extraFee || 0).toLocaleString()}`,
    '----------------------------------------------------',
    `ยอดค่าบริการรวม: ฿${total.toLocaleString()}`,
    `รวมภาษีหัก ณ ที่จ่าย: ฿${totalWht.toLocaleString()}`,
    `ยอดเงินโอนสุทธิเข้าบัญชีคนขับ (100%): ฿${net.toLocaleString()}`,
    '====================================================',
  ].join('\n');

  const handleDownload = () => {
    const blob = new Blob(['\uFEFF' + docText], { type: 'text/plain;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lensong_${docType}_${job.id}.txt`;
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            {docType === '50TAWI' ? `ใบ 50 ทวิ (${job.id})` : `ใบสำคัญรับเงิน (${job.id})`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-300 rounded-2xl p-3 text-[11px] font-mono text-slate-800 whitespace-pre-wrap leading-relaxed">
          {docText}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-slate-900 text-white font-bold py-2.5 rounded-xl text-xs"
          >
            พิมพ์ / PDF
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="bg-purple-600 text-white font-extrabold py-2.5 rounded-xl text-xs"
          >
            ดาวน์โหลดไฟล์
          </button>
        </div>
      </div>
    </div>
  );
};

/* 9. กติกาโอนตรง & ช่องทางสร้างรายได้ */
export const RulesModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            ⚖️ กติกา แล่นส่ง (lensong) โอนตรง 100%
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5">
            <b>1. โอนตรงเข้าบัญชีคนขับ 100%:</b> แล่นส่ง ไม่หักเปอร์เซ็นต์ค่าเที่ยว
            ผู้จ้างโอนตรงให้คนขับตามงวดที่ตกลงกัน
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5">
            <b>2. อัตราค่าบริการเปิดดีล (หลังครบสิทธิ์ฟรี 3 ครั้ง):</b> 4 ล้อ ฿100 • 6 ล้อ ฿200 •
            10 ล้อ ฿300 • เทรลเลอร์/ห้องเย็น ฿500 (เชิญเพื่อนใน LINE รับฟรีเพิ่ม +1 ครั้ง)
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-2.5">
            <b>3. ภาษีหัก ณ ที่จ่ายอัตโนมัติ:</b> ค่าขนส่ง <b>1%</b> • ค่าแรงคนยก <b>3%</b> •
            สัญญาเช่ารถ <b>5%</b> พร้อมออกใบ 50 ทวิ ทันที
          </div>
        </div>
      </div>
    </div>
  );
};

/* 10A. หน้าต่างกรอกรหัสผ่านแอดมิน (แทน window.prompt) */
export const AdminPasswordModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}> = ({ open, onClose, onSuccess }) => {
  const [pwd, setPwd] = useState('');
  const [err, setErr] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-white w-full max-w-[360px] rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            🔐 เข้าสู่ศูนย์ควบคุมแอดมิน
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pwd === 'admin1234') {
              setErr(false);
              setPwd('');
              onSuccess();
            } else {
              setErr(true);
            }
          }}
          className="space-y-2.5 text-xs"
        >
          <label className="block text-[11px] font-bold text-slate-600">
            กรอกรหัสผ่านแอดมิน แล่นส่ง (admin1234)
          </label>
          <input
            type="password"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            autoFocus
            placeholder="รหัสผ่านแอดมิน"
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
          />
          {err && (
            <div className="text-[11px] font-bold text-rose-600">รหัสผ่านไม่ถูกต้อง</div>
          )}
          <button
            type="submit"
            className="w-full bg-slate-900 text-amber-400 font-extrabold py-2.5 rounded-xl"
          >
            ยืนยันเข้าสู่หลังบ้าน
          </button>
        </form>
      </div>
    </div>
  );
};

/* 10B. ศูนย์ควบคุมหลังบ้านแอดมิน */
export const AdminModal: React.FC<{
  open: boolean;
  adminRevenue: number;
  adminRevenueLogs: AdminRevenueLog[];
  shopConfig: ShopConfig;
  registeredMembers: Member[];
  onClose: () => void;
  onExportAdminTaxCsv: () => void;
  onSaveSettings: (next: ShopConfig) => void;
  onApproveKyc: (memberId: string) => void;
  onPreviewImage: (url: string, title: string) => void;
}> = ({
  open,
  adminRevenue,
  adminRevenueLogs,
  shopConfig,
  registeredMembers,
  onClose,
  onExportAdminTaxCsv,
  onSaveSettings,
  onApproveKyc,
  onPreviewImage,
}) => {
  const [name, setName] = useState(shopConfig.name);
  const [promptpay, setPromptpay] = useState(shopConfig.promptpay);
  const [adsText, setAdsText] = useState(shopConfig.adsText);

  useEffect(() => {
    if (open) {
      setName(shopConfig.name);
      setPromptpay(shopConfig.promptpay);
      setAdsText(shopConfig.adsText);
    }
  }, [open, shopConfig]);

  if (!open) return null;

  const vatPct = ((adminRevenue / 1800000) * 100).toFixed(2);
  const taxableIncome = Math.round(adminRevenue * 0.4);
  const estPit = taxableIncome > 150000 ? Math.round((taxableIncome - 150000) * 0.05) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div>
            <span className="text-[10px] bg-slate-900 text-amber-400 px-2 py-0.5 rounded-full font-bold">
              LENSONG REVENUE TOWER
            </span>
            <h3 className="font-extrabold text-sm text-slate-900 mt-1">
              ศูนย์รายได้แอดมิน & ภาษีแพลตฟอร์ม
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="bg-slate-900 text-white rounded-2xl p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">รายรับค่าบริการแพลตฟอร์มสะสม:</span>
            <span className="text-base font-extrabold text-emerald-400">
              ฿{adminRevenue.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-800/80 rounded-xl p-2">
            <div>
              <div className="text-slate-400">เกณฑ์ VAT 1.8 ล้าน/ปี</div>
              <div className="font-bold text-amber-400">
                {adminRevenue >= 1800000
                  ? 'เกิน 1.8 ล้าน (จด VAT 7%)'
                  : `${vatPct}% (ยกเว้น VAT 7%)`}
              </div>
            </div>
            <div>
              <div className="text-slate-400">ประมาณการ ภ.ง.ด.90/94</div>
              <div className="font-bold text-sky-400">
                ฿{estPit.toLocaleString()} (หักเหมา 60%)
              </div>
            </div>
          </div>
          <div className="text-[10px] text-slate-300">
            ช่องทางรายได้: ค่าเปิดดีลรถ (100–500 บ.) + งานด่วน Boost (+150 บ.) + สลิปเติมเครดิต
            + AdSense
          </div>
          <button
            type="button"
            onClick={onExportAdminTaxCsv}
            className="w-full bg-amber-400 text-slate-900 font-extrabold py-2 rounded-xl text-xs"
          >
            ส่งออกรายงานรายรับ & ภาษีแอดมิน (.CSV)
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveSettings({
              name: name.trim() || shopConfig.name,
              promptpay: promptpay.trim() || shopConfig.promptpay,
              adsText: adsText.trim() || shopConfig.adsText,
            });
          }}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 text-xs"
        >
          <div className="font-extrabold text-slate-800">
            ⚙️ ตั้งค่ารับเงินพร้อมเพย์ & แบนเนอร์รายได้โฆษณา
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ชื่อร้านค้า/นิติบุคคล"
            className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5"
          />
          <input
            type="text"
            value={promptpay}
            onChange={(e) => setPromptpay(e.target.value)}
            placeholder="เบอร์พร้อมเพย์รับโอน"
            className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 font-mono"
          />
          <input
            type="text"
            value={adsText}
            onChange={(e) => setAdsText(e.target.value)}
            placeholder="ข้อความแบนเนอร์โฆษณา / AdSense"
            className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5"
          />
          <button
            type="submit"
            className="w-full bg-slate-900 text-white font-bold py-2 rounded-xl"
          >
            บันทึกการตั้งค่ารายได้
          </button>
        </form>

        <div className="text-xs font-extrabold text-slate-800 pt-1">
          รายการอนุมัติสมาชิก KYC
        </div>
        <div className="space-y-2 text-xs">
          {registeredMembers.length === 0 ? (
            <div className="text-center text-slate-400 py-3">ยังไม่มีสมาชิกใหม่</div>
          ) : (
            registeredMembers.map((m) => (
              <div
                key={m.id}
                className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{m.name}</div>
                  <div className="text-[10px] text-slate-500">
                    เลขภาษี: {m.taxId || 'ยังไม่กรอก'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onApproveKyc(m.id)}
                  className="bg-emerald-600 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0"
                >
                  {m.approved ? 'อนุมัติแล้ว' : 'อนุมัติ KYC'}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="text-xs font-extrabold text-slate-800 pt-1">
          ประวัติรายรับล่าสุด ({adminRevenueLogs.length})
        </div>
        <div className="space-y-1.5 text-[11px]">
          {adminRevenueLogs.slice(0, 6).map((r) => (
            <div
              key={r.id}
              className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{r.type}</div>
                <div className="text-[10px] text-slate-500">
                  {r.date} • {r.jobId}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {r.slipUrl && (
                  <button
                    type="button"
                    onClick={() => onPreviewImage(r.slipUrl!, `สลิปเติมเครดิต ${r.date}`)}
                    className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded font-bold text-[10px]"
                  >
                    ดูสลิป
                  </button>
                )}
                <span className="font-extrabold text-emerald-700">+฿{r.fee.toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 11. หน้าต่างสถานะการซิงก์ Firebase Realtime Database + Supabase (trucklink_users) */
export const CloudSyncModal: React.FC<{
  open: boolean;
  isConnected: boolean;
  lastSyncedAt?: number;
  syncError: string | null;
  supabaseConfig: SupabaseConfig;
  isSupabaseConnected: boolean;
  onClose: () => void;
  onForceSync: () => void;
  onConnectSupabase: (cfg: SupabaseConfig) => void;
  onDisconnectSupabase: () => void;
  onCopySql: () => void;
}> = ({
  open,
  isConnected,
  lastSyncedAt,
  syncError,
  supabaseConfig,
  isSupabaseConnected,
  onClose,
  onForceSync,
  onConnectSupabase,
  onDisconnectSupabase,
  onCopySql,
}) => {
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url);
  const [sbKey, setSbKey] = useState(supabaseConfig.key);

  useEffect(() => {
    if (open) {
      setSbUrl(supabaseConfig.url);
      setSbKey(supabaseConfig.key);
    }
  }, [open, supabaseConfig]);

  if (!open) return null;

  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('th-TH')
    : 'กำลังรอข้อมูล...';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2">
      <div className="bg-white w-full max-w-[420px] max-h-[90vh] overflow-y-auto rounded-3xl p-5 space-y-3 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="font-extrabold text-sm text-slate-900">
            🔥 สถานะ Firebase Cloud & Supabase SQL
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">การเชื่อมต่อ Firebase RTDB:</span>
            <span
              className={`font-extrabold ${
                isConnected ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              {isConnected ? '● เชื่อมต่อแล้ว (Live Sync)' : '● กำลังเชื่อม / โหมดสำรอง'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Project ID / Path:</span>
            <span className="font-mono font-bold text-slate-800">
              lansong-47a61 • lensong/state
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Storage Bucket:</span>
            <span className="font-mono text-[10px] font-bold text-slate-800">
              lansong-47a61.firebasestorage.app
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">ซิงก์ล่าสุดเมื่อ:</span>
            <span className="font-bold text-slate-800">{formattedTime}</span>
          </div>
          {syncError && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-2 text-[11px] text-rose-700">
              ⚠️ {syncError}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onForceSync}
          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold py-2.5 rounded-xl text-xs"
        >
          <i className="fa-solid fa-rotate mr-1" /> บังคับซิงก์ข้อมูลขึ้น Firebase ทันที
        </button>

        {/* ส่วนเสริมเชื่อมต่อ Supabase (trucklink_users + trucklink_jobs) */}
        <div className="border-t border-slate-200 pt-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-slate-900">
              ⚡ Supabase Sync (`trucklink_users` &amp; `trucklink_jobs`)
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isSupabaseConnected
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {isSupabaseConnected ? 'เชื่อมต่ออยู่' : 'ยังไม่เชื่อมต่อ'}
            </span>
          </div>

          <div className="bg-slate-900 text-slate-200 rounded-xl p-2.5 text-[10px] font-mono space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-amber-400 font-sans font-bold">
                SQL เพิ่มคอลัมน์ใน Supabase (Users + Jobs):
              </span>
              <button
                type="button"
                onClick={onCopySql}
                className="bg-amber-400 text-slate-900 font-sans font-bold px-2 py-0.5 rounded text-[10px]"
              >
                คัดลอก SQL ทั้งหมด
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-all leading-relaxed text-[9.5px]">
              {`${TRUCKLINK_USERS_ALTER_SQL}\n\n${TRUCKLINK_JOBS_ALTER_SQL}`}
            </pre>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onConnectSupabase({ url: sbUrl.trim(), key: sbKey.trim() });
            }}
            className="space-y-2 text-xs"
          >
            <input
              type="url"
              value={sbUrl}
              onChange={(e) => setSbUrl(e.target.value)}
              required
              placeholder="Supabase Project URL"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-[11px]"
            />
            <input
              type="text"
              value={sbKey}
              onChange={(e) => setSbKey(e.target.value)}
              required
              placeholder="Supabase Anon Public Key"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-[11px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onDisconnectSupabase}
                className="bg-slate-200 text-slate-800 font-bold py-2 rounded-xl"
              >
                ตัด Supabase
              </button>
              <button
                type="submit"
                className="bg-slate-900 text-amber-400 font-extrabold py-2 rounded-xl"
              >
                เชื่อม Supabase
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

/* 12. หน้าต่างแสดงรูปเอกสาร / สลิป / e-POD แบบเต็มจอ */
export const ImagePreviewModal: React.FC<{
  imageUrl: string | null;
  title: string;
  onClose: () => void;
}> = ({ imageUrl, title, onClose }) => {
  if (!imageUrl) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-[420px] rounded-3xl overflow-hidden shadow-2xl"
      >
        <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
          <h3 className="font-bold text-xs truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <div className="p-3 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
          <img
            src={imageUrl}
            alt={title}
            className="max-w-full max-h-[68vh] object-contain rounded-xl"
          />
        </div>
        <div className="p-3 bg-white border-t border-slate-200 flex justify-between gap-2">
          <a
            href={imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 bg-slate-900 text-white font-bold py-2 rounded-xl text-xs text-center"
          >
            เปิดรูปเต็ม / ดาวน์โหลด
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 bg-slate-200 text-slate-800 font-bold py-2 rounded-xl text-xs"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
};
