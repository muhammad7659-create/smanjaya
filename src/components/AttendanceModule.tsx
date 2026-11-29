import React, { useMemo, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  Search,
  FileSignature,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ACTIVE_CLASSES,
  ATTENDANCE_SCHEDULES,
  type ActiveClass,
  type Attendance,
  type AttendancePersonType,
  type AttendanceReasonType,
  type AttendanceScheduleStatus,
  type UserRole,
  type VerificationStatus,
} from '../types';
import {
  evaluateAttendanceTime,
  formatCurrentTimeDot,
  getTodayDateKey,
  parseTimeToMinutes,
} from '../utils/fileHelpers';
import { SignatureCanvas } from './SignatureCanvas';

interface AttendanceModuleProps {
  userEmail: string;
  userDisplayName: string;
  userUid: string;
  userRole: UserRole;
  attendances: Attendance[];
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({
  userEmail,
  userDisplayName,
  userUid,
  userRole,
  attendances,
  onNotify,
}) => {
  const isAdmin = userRole === 'admin';

  // Form State
  const [personType, setPersonType] = useState<AttendancePersonType>('Guru');
  const [sessionMode, setSessionMode] = useState<'checkIn' | 'checkOut'>('checkIn');
  const [selectedPendingId, setSelectedPendingId] = useState<string>('');
  const [personName, setPersonName] = useState(userDisplayName || '');
  const [identifier, setIdentifier] = useState('');
  const [className, setClassName] = useState<ActiveClass | '-'>('-');
  const [dateKey, setDateKey] = useState(getTodayDateKey());
  const [timeInput, setTimeInput] = useState(formatCurrentTimeDot());
  const [reasonType, setReasonType] = useState<AttendanceReasonType>('Sesuai Jadwal');
  const [reasonNote, setReasonNote] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Table Filters
  const [filterDate, setFilterDate] = useState(getTodayDateKey());
  const [filterType, setFilterType] = useState<'Semua' | AttendancePersonType>('Semua');
  const [filterVerification, setFilterVerification] = useState<'Semua' | VerificationStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Signature Modal & Admin Edit Modal
  const [signatureModalItem, setSignatureModalItem] = useState<Attendance | null>(null);
  const [editingItem, setEditingItem] = useState<Attendance | null>(null);
  const [editCheckInTime, setEditCheckInTime] = useState('');
  const [editCheckInStatus, setEditCheckInStatus] = useState<AttendanceScheduleStatus>('-');
  const [editCheckInReasonType, setEditCheckInReasonType] = useState<AttendanceReasonType>('-');
  const [editCheckInReasonNote, setEditCheckInReasonNote] = useState('');
  const [editCheckOutTime, setEditCheckOutTime] = useState('');
  const [editCheckOutStatus, setEditCheckOutStatus] = useState<AttendanceScheduleStatus>('-');
  const [editCheckOutReasonType, setEditCheckOutReasonType] = useState<AttendanceReasonType>('-');
  const [editCheckOutReasonNote, setEditCheckOutReasonNote] = useState('');
  const [editVerificationStatus, setEditVerificationStatus] =
    useState<VerificationStatus>('Menunggu');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const scheduleInfo = ATTENDANCE_SCHEDULES[personType];
  const computedStatus = evaluateAttendanceTime(personType, sessionMode, timeInput);
  const requiresReason = computedStatus === 'Tidak Sesuai Jam';

  // Pending check-in entries submitted by current user for today that have no check-out yet
  const myPendingCheckIns = useMemo(() => {
    return attendances.filter(
      (a) =>
        a.submittedByUid === userUid &&
        a.personType === personType &&
        a.dateKey === dateKey &&
        a.checkInTime !== '' &&
        a.checkOutTime === '' &&
        a.verificationStatus === 'Menunggu'
    );
  }, [attendances, userUid, personType, dateKey]);

  const filteredAttendances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attendances.filter((a) => {
      if (filterDate && a.dateKey !== filterDate) return false;
      if (filterType !== 'Semua' && a.personType !== filterType) return false;
      if (filterVerification !== 'Semua' && a.verificationStatus !== filterVerification) {
        return false;
      }
      if (q) {
        const matchName = a.personName.toLowerCase().includes(q);
        const matchId = a.identifier.toLowerCase().includes(q);
        if (!matchName && !matchId) return false;
      }
      return true;
    });
  }, [attendances, filterDate, filterType, filterVerification, searchQuery]);

  const handlePersonTypeSwitch = (nextType: AttendancePersonType) => {
    setPersonType(nextType);
    setSelectedPendingId('');
    setClassName(nextType === 'Murid' ? 'X-1' : '-');
  };

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedTime = timeInput.trim().replace(':', '.');
    if (parseTimeToMinutes(normalizedTime) === null) {
      onNotify('Format jam tidak valid. Gunakan format HH.MM (contoh: 07.00).', 'error');
      return;
    }

    const effectiveReasonType: AttendanceReasonType = requiresReason
      ? reasonType === 'Sesuai Jadwal' || reasonType === '-'
        ? 'TL (Tugas Luar)'
        : reasonType
      : reasonType === '-'
        ? 'Sesuai Jadwal'
        : reasonType;

    if (requiresReason && effectiveReasonType === 'Alasan Lainnya' && reasonNote.trim().length < 3) {
      onNotify('Harap tuliskan keterangan alasan ketidaksesuaian jam.', 'error');
      return;
    }

    if (!signatureDataUrl) {
      onNotify(
        `Tanda tangan ${sessionMode === 'checkIn' ? 'Jam Masuk' : 'Jam Pulang'} wajib diisi.`,
        'error'
      );
      return;
    }

    if (signatureDataUrl.length > 175000) {
      onNotify('Ukuran tanda tangan terlalu besar. Silakan bersihkan dan tanda tangan ulang.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      if (sessionMode === 'checkOut' && selectedPendingId) {
        await updateDoc(doc(db, 'attendances', selectedPendingId), {
          checkOutTime: normalizedTime,
          checkOutStatus: computedStatus,
          checkOutReasonType: effectiveReasonType,
          checkOutReasonNote: reasonNote.trim(),
          checkOutSignatureDataUrl: signatureDataUrl,
          updatedAt: serverTimestamp(),
        });
        onNotify('Presensi Jam Pulang beserta tanda tangan berhasil disimpan ke cloud.');
      } else {
        const cleanName = personName.trim();
        const cleanId = identifier.trim();
        if (cleanName.length < 2 || cleanId.length < 2) {
          onNotify('Nama dan NIP/NISN wajib diisi lengkap.', 'error');
          setIsSubmitting(false);
          return;
        }

        const isCheckIn = sessionMode === 'checkIn';
        await addDoc(collection(db, 'attendances'), {
          personType,
          personName: cleanName,
          identifier: cleanId,
          className: personType === 'Murid' ? (className === '-' ? 'X-1' : className) : '-',
          dateKey,
          checkInTime: isCheckIn ? normalizedTime : '',
          checkInStatus: isCheckIn ? computedStatus : '-',
          checkInReasonType: isCheckIn ? effectiveReasonType : '-',
          checkInReasonNote: isCheckIn ? reasonNote.trim() : '',
          checkInSignatureDataUrl: isCheckIn ? signatureDataUrl : '',
          checkOutTime: !isCheckIn ? normalizedTime : '',
          checkOutStatus: !isCheckIn ? computedStatus : '-',
          checkOutReasonType: !isCheckIn ? effectiveReasonType : '-',
          checkOutReasonNote: !isCheckIn ? reasonNote.trim() : '',
          checkOutSignatureDataUrl: !isCheckIn ? signatureDataUrl : '',
          verificationStatus: 'Menunggu',
          verifiedByEmail: '',
          submittedByUid: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onNotify(
          `Presensi ${isCheckIn ? 'Jam Masuk' : 'Jam Pulang'} ${personType} tersimpan di cloud.`
        );
      }

      setReasonNote('');
      setSignatureDataUrl('');
      setSelectedPendingId('');
      setTimeInput(formatCurrentTimeDot());
    } catch (error) {
      handleFirestoreError(
        error,
        sessionMode === 'checkOut' && selectedPendingId
          ? OperationType.UPDATE
          : OperationType.CREATE,
        'attendances'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdminVerify = async (
    item: Attendance,
    nextStatus: 'Terverifikasi' | 'Ditolak'
  ) => {
    try {
      await updateDoc(doc(db, 'attendances', item.id), {
        verificationStatus: nextStatus,
        verifiedByEmail: userEmail.toLowerCase(),
        updatedAt: serverTimestamp(),
      });
      onNotify(`Presensi ${item.personName} ditandai ${nextStatus}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendances/${item.id}`);
    }
  };

  const openEditModal = (item: Attendance) => {
    setEditingItem(item);
    setEditCheckInTime(item.checkInTime);
    setEditCheckInStatus(item.checkInStatus);
    setEditCheckInReasonType(item.checkInReasonType);
    setEditCheckInReasonNote(item.checkInReasonNote);
    setEditCheckOutTime(item.checkOutTime);
    setEditCheckOutStatus(item.checkOutStatus);
    setEditCheckOutReasonType(item.checkOutReasonType);
    setEditCheckOutReasonNote(item.checkOutReasonNote);
    setEditVerificationStatus(item.verificationStatus);
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setIsSavingEdit(true);
    try {
      await updateDoc(doc(db, 'attendances', editingItem.id), {
        checkInTime: editCheckInTime.trim(),
        checkInStatus: editCheckInStatus,
        checkInReasonType: editCheckInReasonType,
        checkInReasonNote: editCheckInReasonNote.trim(),
        checkOutTime: editCheckOutTime.trim(),
        checkOutStatus: editCheckOutStatus,
        checkOutReasonType: editCheckOutReasonType,
        checkOutReasonNote: editCheckOutReasonNote.trim(),
        verificationStatus: editVerificationStatus,
        verifiedByEmail:
          editVerificationStatus === 'Menunggu' ? '' : userEmail.toLowerCase(),
        updatedAt: serverTimestamp(),
      });
      setEditingItem(null);
      onNotify('Perubahan presensi berhasil disimpan.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `attendances/${editingItem.id}`
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleAdminDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'attendances', id));
      setConfirmDeleteId(null);
      onNotify('Catatan presensi berhasil dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `attendances/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Attendance Form Card */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2342]">
              Sistem Manajemen Presensi Cloud
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Guru: Masuk <span className="font-mono font-semibold">07.00</span> · Pulang{' '}
              <span className="font-mono font-semibold">16.15</span> | Murid: Masuk{' '}
              <span className="font-mono font-semibold">07.15</span> · Pulang{' '}
              <span className="font-mono font-semibold">16.15</span>
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Guru', 'Murid'] as AttendancePersonType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handlePersonTypeSwitch(type)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  personType === type
                    ? 'bg-[#0F2342] text-white'
                    : 'text-slate-600 hover:text-[#0F2342]'
                }`}
              >
                Presensi {type}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmitAttendance} className="p-6 space-y-5">
          {/* Session Mode Toggle + Target Schedule */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setSessionMode('checkIn');
                  setSelectedPendingId('');
                }}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  sessionMode === 'checkIn'
                    ? 'bg-white text-[#0F2342] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F2342]'
                }`}
              >
                Jam Masuk ({scheduleInfo.checkInLimit})
              </button>
              <button
                type="button"
                onClick={() => setSessionMode('checkOut')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  sessionMode === 'checkOut'
                    ? 'bg-white text-[#0F2342] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F2342]'
                }`}
              >
                Jam Pulang ({scheduleInfo.checkOutLimit})
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Clock className="w-4 h-4 text-[#A88218]" />
              <span className="text-slate-600">Evaluasi Jam:</span>
              <span
                className={`font-semibold ${
                  computedStatus === 'Tepat Waktu' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {computedStatus}
              </span>
            </div>
          </div>

          {/* Pending Check-in Selector for Check-Out */}
          {sessionMode === 'checkOut' && myPendingCheckIns.length > 0 && (
            <div className="p-4 rounded-lg bg-[#FAF3DC]/60 border border-[#C59B27]/40 space-y-2">
              <label className="block text-xs font-bold text-[#0F2342]">
                Lanjutkan Jam Pulang dari Presensi Masuk Hari Ini (Opsional)
              </label>
              <select
                value={selectedPendingId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedPendingId(id);
                  const found = myPendingCheckIns.find((p) => p.id === id);
                  if (found) {
                    setPersonName(found.personName);
                    setIdentifier(found.identifier);
                    setClassName(found.className);
                  }
                }}
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg bg-white text-[#0F2342]"
              >
                <option value="">-- Buat catatan Jam Pulang terpisah --</option>
                {myPendingCheckIns.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.personName} ({p.identifier}) — Masuk pukul {p.checkInTime}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                Nama {personType}
              </label>
              <input
                type="text"
                required
                disabled={Boolean(selectedPendingId)}
                minLength={2}
                maxLength={120}
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder={personType === 'Guru' ? 'Nama lengkap guru' : 'Nama lengkap murid'}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100 focus:outline-none focus:border-[#0F2342]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                {personType === 'Guru' ? 'NIP / NUPTK' : 'NISN'}
              </label>
              <input
                type="text"
                required
                disabled={Boolean(selectedPendingId)}
                minLength={2}
                maxLength={40}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={personType === 'Guru' ? 'Nomor NIP / NUPTK' : 'Nomor NISN'}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-100 focus:outline-none focus:border-[#0F2342]"
              />
            </div>

            {personType === 'Murid' && (
              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Kelas
                </label>
                <select
                  disabled={Boolean(selectedPendingId)}
                  value={className === '-' ? 'X-1' : className}
                  onChange={(e) => setClassName(e.target.value as ActiveClass)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100 focus:outline-none focus:border-[#0F2342]"
                >
                  {ACTIVE_CLASSES.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Tanggal
                </label>
                <input
                  type="date"
                  required
                  disabled={Boolean(selectedPendingId)}
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono disabled:bg-slate-100 focus:outline-none focus:border-[#0F2342]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Jam ({sessionMode === 'checkIn' ? 'Masuk' : 'Pulang'})
                </label>
                <input
                  type="text"
                  required
                  value={timeInput}
                  onChange={(e) => setTimeInput(e.target.value)}
                  placeholder="07.00"
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-[#0F2342]"
                />
              </div>
            </div>
          </div>

          {/* Reason Panel (Required when Tidak Sesuai Jam, optional otherwise) */}
          <div
            className={`p-4 rounded-lg border ${
              requiresReason
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-slate-50 border-slate-200'
            } space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0F2342] flex items-center gap-1.5">
                {requiresReason && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                <span>
                  {requiresReason
                    ? 'Waktu di luar jadwal standar — Wajib pilih alasan ketidaksesuaian'
                    : 'Keterangan Jadwal (Pilih TL atau Alasan Lainnya jika perlu)'}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kategori Alasan
                </label>
                <select
                  value={
                    requiresReason && reasonType === 'Sesuai Jadwal'
                      ? 'TL (Tugas Luar)'
                      : reasonType
                  }
                  onChange={(e) => setReasonType(e.target.value as AttendanceReasonType)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                >
                  {!requiresReason && <option value="Sesuai Jadwal">Sesuai Jadwal</option>}
                  <option value="TL (Tugas Luar)">TL (Tugas Luar)</option>
                  <option value="Alasan Lainnya">Alasan Lainnya</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rincian Alasan / Tugas Luar
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={reasonNote}
                  onChange={(e) => setReasonNote(e.target.value)}
                  placeholder="Contoh: Rapat Cabdis Pendidikan / Izin sakit / Kendala transportasi"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                />
              </div>
            </div>
          </div>

          {/* Digital Signature Pad */}
          <SignatureCanvas
            label={
              sessionMode === 'checkIn'
                ? 'Tanda Tangan Jam Masuk (Wajib)'
                : 'Tanda Tangan Jam Pulang (Wajib)'
            }
            value={signatureDataUrl}
            onChange={setSignatureDataUrl}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-[#0F2342] hover:bg-[#1B365D] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {isSubmitting
                ? 'Menyimpan Presensi...'
                : sessionMode === 'checkIn'
                  ? 'Simpan Presensi Jam Masuk'
                  : 'Simpan Presensi Jam Pulang'}
            </button>
          </div>
        </form>
      </section>

      {/* Attendance Records Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0F2342]">
              Rekap & Verifikasi Presensi Cloud
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin
                ? 'Admin dapat memverifikasi, menyunting, dan menghapus catatan presensi.'
                : 'Menampilkan catatan presensi Anda (serta murid bagi Wali Kelas).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono bg-white"
            />
            {filterDate && (
              <button
                type="button"
                onClick={() => setFilterDate('')}
                className="text-xs text-[#0F2342] hover:underline cursor-pointer"
              >
                Semua Tanggal
              </button>
            )}
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'Semua' | AttendancePersonType)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="Semua">Guru & Murid</option>
              <option value="Guru">Guru</option>
              <option value="Murid">Murid</option>
            </select>
            <select
              value={filterVerification}
              onChange={(e) =>
                setFilterVerification(e.target.value as 'Semua' | VerificationStatus)
              }
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="Semua">Semua Status</option>
              <option value="Menunggu">Menunggu</option>
              <option value="Terverifikasi">Terverifikasi</option>
              <option value="Ditolak">Ditolak</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama/NIP/NISN..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-44"
              />
            </div>
          </div>
        </div>

        {filteredAttendances.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada catatan presensi sesuai filter yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Tanggal & Nama</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Jam Masuk</th>
                  <th className="py-3 px-4">Jam Pulang</th>
                  <th className="py-3 px-4">Tanda Tangan</th>
                  <th className="py-3 px-4">Verifikasi</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Kontrol Admin</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredAttendances.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.dateKey}
                      </div>
                      <div className="text-sm font-semibold text-[#0F2342]">
                        {item.personName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {item.identifier}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-medium text-[#0F2342]">
                      {item.personType}
                      {item.personType === 'Murid' && item.className !== '-' && (
                        <span className="block font-mono text-[11px] text-slate-500">
                          Kelas {item.className}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {item.checkInTime ? (
                        <div className="space-y-0.5">
                          <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
                            {item.checkInTime} WIB
                          </span>
                          <span
                            className={`block text-[11px] font-medium ${
                              item.checkInStatus === 'Tepat Waktu'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.checkInStatus}
                            {item.checkInReasonType !== 'Sesuai Jadwal' &&
                            item.checkInReasonType !== '-'
                              ? ` · ${item.checkInReasonType}`
                              : ''}
                          </span>
                          {item.checkInReasonNote && (
                            <span className="block text-[11px] text-slate-500 max-w-[180px] truncate">
                              {item.checkInReasonNote}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {item.checkOutTime ? (
                        <div className="space-y-0.5">
                          <span className="font-mono font-semibold text-[#0F2342] tabular-nums">
                            {item.checkOutTime} WIB
                          </span>
                          <span
                            className={`block text-[11px] font-medium ${
                              item.checkOutStatus === 'Tepat Waktu'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {item.checkOutStatus}
                            {item.checkOutReasonType !== 'Sesuai Jadwal' &&
                            item.checkOutReasonType !== '-'
                              ? ` · ${item.checkOutReasonType}`
                              : ''}
                          </span>
                          {item.checkOutReasonNote && (
                            <span className="block text-[11px] text-slate-500 max-w-[180px] truncate">
                              {item.checkOutReasonNote}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Belum Pulang</span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setSignatureModalItem(item)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2342] hover:text-[#A88218] cursor-pointer"
                      >
                        <FileSignature className="w-4 h-4" />
                        Lihat TTD (
                        {[item.checkInSignatureDataUrl, item.checkOutSignatureDataUrl].filter(Boolean).length}
                        )
                      </button>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          item.verificationStatus === 'Terverifikasi'
                            ? 'text-emerald-700'
                            : item.verificationStatus === 'Ditolak'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {item.verificationStatus === 'Terverifikasi' && (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {item.verificationStatus === 'Ditolak' && (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {item.verificationStatus === 'Menunggu' && (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {item.verificationStatus}
                      </span>
                    </td>

                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          {item.verificationStatus !== 'Terverifikasi' && (
                            <button
                              type="button"
                              onClick={() => handleAdminVerify(item, 'Terverifikasi')}
                              className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                            >
                              Verifikasi
                            </button>
                          )}
                          {item.verificationStatus !== 'Ditolak' && (
                            <button
                              type="button"
                              onClick={() => handleAdminVerify(item, 'Ditolak')}
                              className="px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded cursor-pointer"
                            >
                              Tolak
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-slate-500 hover:text-[#0F2342] hover:bg-slate-100 rounded cursor-pointer"
                            title="Sunting presensi"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleAdminDelete(item.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 text-[11px] text-slate-600 cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Hapus presensi"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Pratinjau Tanda Tangan Masuk & Pulang */}
      {signatureModalItem && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  {signatureModalItem.personType} · {signatureModalItem.dateKey}
                </p>
                <h4 className="text-base font-bold text-[#0F2342]">
                  Tanda Tangan Presensi — {signatureModalItem.personName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSignatureModalItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0F2342]">
                  Tanda Tangan Jam Masuk ({signatureModalItem.checkInTime || '-'})
                </p>
                <div className="border border-slate-200 rounded-lg bg-slate-50 h-40 flex items-center justify-center overflow-hidden">
                  {signatureModalItem.checkInSignatureDataUrl ? (
                    <img
                      src={signatureModalItem.checkInSignatureDataUrl}
                      alt="Tanda tangan jam masuk"
                      className="max-h-full object-contain bg-white"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">Belum ada tanda tangan masuk</span>
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0F2342]">
                  Tanda Tangan Jam Pulang ({signatureModalItem.checkOutTime || '-'})
                </p>
                <div className="border border-slate-200 rounded-lg bg-slate-50 h-40 flex items-center justify-center overflow-hidden">
                  {signatureModalItem.checkOutSignatureDataUrl ? (
                    <img
                      src={signatureModalItem.checkOutSignatureDataUrl}
                      alt="Tanda tangan jam pulang"
                      className="max-h-full object-contain bg-white"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">Belum ada tanda tangan pulang</span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Presensi (Admin) */}
      {editingItem && isAdmin && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-base font-bold text-[#0F2342]">
                Sunting Presensi — {editingItem.personName}
              </h4>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdminEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Jam Masuk</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={editCheckInTime}
                    onChange={(e) => setEditCheckInTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Status Masuk</label>
                  <select
                    value={editCheckInStatus}
                    onChange={(e) =>
                      setEditCheckInStatus(e.target.value as AttendanceScheduleStatus)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="-">-</option>
                    <option value="Tepat Waktu">Tepat Waktu</option>
                    <option value="Tidak Sesuai Jam">Tidak Sesuai Jam</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Alasan Masuk</label>
                  <select
                    value={editCheckInReasonType}
                    onChange={(e) =>
                      setEditCheckInReasonType(e.target.value as AttendanceReasonType)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="-">-</option>
                    <option value="Sesuai Jadwal">Sesuai Jadwal</option>
                    <option value="TL (Tugas Luar)">TL (Tugas Luar)</option>
                    <option value="Alasan Lainnya">Alasan Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#0F2342] mb-1">Catatan Masuk</label>
                <input
                  type="text"
                  maxLength={300}
                  value={editCheckInReasonNote}
                  onChange={(e) => setEditCheckInReasonNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Jam Pulang</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={editCheckOutTime}
                    onChange={(e) => setEditCheckOutTime(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Status Pulang</label>
                  <select
                    value={editCheckOutStatus}
                    onChange={(e) =>
                      setEditCheckOutStatus(e.target.value as AttendanceScheduleStatus)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="-">-</option>
                    <option value="Tepat Waktu">Tepat Waktu</option>
                    <option value="Tidak Sesuai Jam">Tidak Sesuai Jam</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#0F2342] mb-1">Alasan Pulang</label>
                  <select
                    value={editCheckOutReasonType}
                    onChange={(e) =>
                      setEditCheckOutReasonType(e.target.value as AttendanceReasonType)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="-">-</option>
                    <option value="Sesuai Jadwal">Sesuai Jadwal</option>
                    <option value="TL (Tugas Luar)">TL (Tugas Luar)</option>
                    <option value="Alasan Lainnya">Alasan Lainnya</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#0F2342] mb-1">Catatan Pulang</label>
                <input
                  type="text"
                  maxLength={300}
                  value={editCheckOutReasonNote}
                  onChange={(e) => setEditCheckOutReasonNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-2 border-t border-slate-200">
                <label className="block font-semibold text-[#0F2342] mb-1">
                  Status Verifikasi Admin
                </label>
                <select
                  value={editVerificationStatus}
                  onChange={(e) =>
                    setEditVerificationStatus(e.target.value as VerificationStatus)
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Menunggu">Menunggu</option>
                  <option value="Terverifikasi">Terverifikasi</option>
                  <option value="Ditolak">Ditolak</option>
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-5 py-2.5 bg-[#0F2342] hover:bg-[#1B365D] text-white font-semibold rounded-lg cursor-pointer"
                >
                  {isSavingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
