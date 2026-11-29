import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Edit3,
  Trash2,
  FileText,
  Upload,
  Eye,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Users,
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
  COHORT_YEARS,
  INBOUND_DOC_TYPES,
  OUTBOUND_DOC_TYPES,
  SCHOOL_CODE,
  type ActiveClass,
  type CohortYear,
  type Student,
  type StudentDocType,
  type StudentDocument,
  type StudentStatus,
  type TransferDirection,
  type UserRole,
} from '../types';
import { formatBytes, processDocumentFile } from '../utils/fileHelpers';

interface StudentsModuleProps {
  userUid: string;
  userRole: UserRole;
  assignedClass?: string;
  students: Student[];
  studentDocuments: StudentDocument[];
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const StudentsModule: React.FC<StudentsModuleProps> = ({
  userUid,
  userRole,
  assignedClass,
  students,
  studentDocuments,
  onNotify,
}) => {
  const isAdmin = userRole === 'admin';
  const canAccess = userRole === 'admin' || userRole === 'wali_kelas';

  const [statusTab, setStatusTab] = useState<StudentStatus>('Aktif');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [yearFilter, setYearFilter] = useState<string>('Semua');
  const [transferDirFilter, setTransferDirFilter] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit student modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [name, setName] = useState('');
  const [nisn, setNisn] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [parentIncome, setParentIncome] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<StudentStatus>('Aktif');
  const [className, setClassName] = useState<ActiveClass | '-'>('X-1');
  const [cohortYear, setCohortYear] = useState<CohortYear | '-'>('2026');
  const [transferDirection, setTransferDirection] = useState<TransferDirection>('-');
  const [isSaving, setIsSaving] = useState(false);

  // Detail & Documents Drawer/Modal
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<StudentDocument | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (s.status !== statusTab) return false;
      if (statusTab === 'Aktif' && classFilter !== 'Semua' && s.className !== classFilter) {
        return false;
      }
      if (
        (statusTab === 'Pindahan' || statusTab === 'Lulus') &&
        yearFilter !== 'Semua' &&
        s.cohortYear !== yearFilter
      ) {
        return false;
      }
      if (
        statusTab === 'Pindahan' &&
        transferDirFilter !== 'Semua' &&
        s.transferDirection !== transferDirFilter
      ) {
        return false;
      }
      if (q) {
        const matchName = s.name.toLowerCase().includes(q);
        const matchNisn = s.nisn.toLowerCase().includes(q);
        if (!matchName && !matchNisn) return false;
      }
      return true;
    });
  }, [students, statusTab, classFilter, yearFilter, transferDirFilter, searchQuery]);

  if (!canAccess) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-[#0F2342]">
          Akses Data Siswa Dibatasi
        </h3>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Data induk murid dan dokumen mutasi hanya dapat diakses oleh Admin Sekolah dan Wali Kelas yang telah didaftarkan oleh Admin.
        </p>
      </div>
    );
  }

  const openCreateStudent = () => {
    setEditingStudent(null);
    setName('');
    setNisn('');
    setFatherName('');
    setMotherName('');
    setParentIncome('');
    setAddress('');
    setPhone('');
    setStatus(statusTab);
    setClassName(
      statusTab === 'Aktif'
        ? ((classFilter !== 'Semua' ? classFilter : 'X-1') as ActiveClass)
        : '-'
    );
    setCohortYear(
      statusTab === 'Aktif'
        ? '-'
        : ((yearFilter !== 'Semua' ? yearFilter : '2026') as CohortYear)
    );
    setTransferDirection(statusTab === 'Pindahan' ? 'Masuk' : '-');
    setIsFormOpen(true);
  };

  const openEditStudent = (student: Student) => {
    setEditingStudent(student);
    setName(student.name);
    setNisn(student.nisn);
    setFatherName(student.fatherName);
    setMotherName(student.motherName);
    setParentIncome(student.parentIncome);
    setAddress(student.address);
    setPhone(student.phone);
    setStatus(student.status);
    setClassName(student.className);
    setCohortYear(student.cohortYear);
    setTransferDirection(student.transferDirection);
    setIsFormOpen(true);
  };

  const handleStatusChangeInForm = (nextStatus: StudentStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'Aktif') {
      if (className === '-') setClassName('X-1');
      setCohortYear('-');
      setTransferDirection('-');
    } else if (nextStatus === 'Lulus') {
      setClassName('-');
      if (cohortYear === '-') setCohortYear('2026');
      setTransferDirection('-');
    } else if (nextStatus === 'Pindahan') {
      if (cohortYear === '-') setCohortYear('2026');
      if (transferDirection === '-') setTransferDirection('Masuk');
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanNisn = nisn.trim();
    const cleanFather = fatherName.trim();
    const cleanMother = motherName.trim();
    const cleanIncome = parentIncome.trim();
    const cleanAddress = address.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2 || cleanName.length > 120) {
      onNotify('Nama Murid harus 2 sampai 120 karakter.', 'error');
      return;
    }
    if (!/^[0-9]{4,20}$/.test(cleanNisn)) {
      onNotify('NISN harus berisi 4 sampai 20 digit angka.', 'error');
      return;
    }
    if (cleanFather.length < 2 || cleanMother.length < 2) {
      onNotify('Nama Ayah dan Nama Ibu wajib diisi.', 'error');
      return;
    }
    if (cleanIncome.length < 1 || cleanIncome.length > 80) {
      onNotify('Penghasilan orang tua wajib diisi.', 'error');
      return;
    }
    if (cleanPhone.length < 6 || cleanPhone.length > 25) {
      onNotify('Nomor telepon harus 6 sampai 25 karakter.', 'error');
      return;
    }

    const payloadClass = status === 'Aktif' ? (className === '-' ? 'X-1' : className) : className;
    const payloadYear = status === 'Aktif' ? '-' : cohortYear === '-' ? '2026' : cohortYear;
    const payloadDir =
      status === 'Pindahan' ? (transferDirection === '-' ? 'Masuk' : transferDirection) : '-';

    setIsSaving(true);
    try {
      if (editingStudent) {
        await updateDoc(doc(db, 'students', editingStudent.id), {
          name: cleanName,
          nisn: cleanNisn,
          fatherName: cleanFather,
          motherName: cleanMother,
          parentIncome: cleanIncome,
          address: cleanAddress,
          phone: cleanPhone,
          status,
          className: payloadClass,
          cohortYear: payloadYear,
          transferDirection: payloadDir,
          updatedAt: serverTimestamp(),
        });
        onNotify('Data siswa berhasil diperbarui.');
      } else {
        await addDoc(collection(db, 'students'), {
          name: cleanName,
          nisn: cleanNisn,
          fatherName: cleanFather,
          motherName: cleanMother,
          parentIncome: cleanIncome,
          address: cleanAddress,
          phone: cleanPhone,
          status,
          className: payloadClass,
          cohortYear: payloadYear,
          transferDirection: payloadDir,
          schoolCode: SCHOOL_CODE,
          createdByUid: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onNotify('Data siswa baru berhasil disimpan ke cloud.');
      }
      setIsFormOpen(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingStudent ? OperationType.UPDATE : OperationType.CREATE,
        'students'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    try {
      const relatedDocs = studentDocuments.filter((d) => d.studentId === studentId);
      for (const d of relatedDocs) {
        await deleteDoc(doc(db, 'studentDocuments', d.id));
      }
      await deleteDoc(doc(db, 'students', studentId));
      setConfirmDeleteStudentId(null);
      if (selectedStudent?.id === studentId) setSelectedStudent(null);
      onNotify('Data siswa beserta dokumennya telah dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `students/${studentId}`);
    }
  };

  const handleUploadDocument = async (
    student: Student,
    direction: 'Masuk' | 'Keluar',
    docType: StudentDocType,
    file: File
  ) => {
    const slotKey = `${direction}-${docType}`;
    setUploadingSlot(slotKey);
    try {
      const processed = await processDocumentFile(file);
      // Remove previous version of same docType for this student if present
      const existingDocs = studentDocuments.filter(
        (d) => d.studentId === student.id && d.docType === docType
      );
      for (const prev of existingDocs) {
        await deleteDoc(doc(db, 'studentDocuments', prev.id));
      }

      await addDoc(collection(db, 'studentDocuments'), {
        studentId: student.id,
        direction,
        docType,
        fileName: processed.fileName,
        mimeType: processed.mimeType,
        fileSizeBytes: processed.fileSizeBytes,
        dataUrl: processed.dataUrl,
        uploadedByUid: userUid,
        createdAt: serverTimestamp(),
      });
      onNotify(`${docType} berhasil disimpan ke cloud.`);
    } catch (error) {
      if (error instanceof Error && !error.message.startsWith('{')) {
        onNotify(error.message, 'error');
      } else {
        handleFirestoreError(error, OperationType.CREATE, 'studentDocuments');
      }
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDeleteDocument = async (docItem: StudentDocument) => {
    try {
      await deleteDoc(doc(db, 'studentDocuments', docItem.id));
      onNotify(`Berkas ${docItem.docType} dihapus.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studentDocuments/${docItem.id}`);
    }
  };

  const countByStatus = {
    Aktif: students.filter((s) => s.status === 'Aktif').length,
    Pindahan: students.filter((s) => s.status === 'Pindahan').length,
    Lulus: students.filter((s) => s.status === 'Lulus').length,
  };

  return (
    <div className="space-y-5">
      {/* Top Filter & Actions Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2342]">
              Pengelolaan Data Siswa Real-Time
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {userRole === 'wali_kelas'
                ? `Akses Wali Kelas (${assignedClass ?? 'Terdaftar'}) · Dapat melihat seluruh murid Aktif, Pindahan, dan Lulusan`
                : 'Database induk siswa tersinkronisasi cloud · Kelas Aktif, Pindahan, dan Lulusan 2024–2028'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateStudent}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2342] hover:bg-[#1B365D] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Tambah Data Siswa
            </button>
          )}
        </div>

        {/* Status Segmented Tabs + Secondary Filters */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Aktif', 'Pindahan', 'Lulus'] as StudentStatus[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatusTab(tab);
                  setClassFilter('Semua');
                  setYearFilter('Semua');
                  setTransferDirFilter('Semua');
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusTab === tab
                    ? 'bg-[#0F2342] text-white'
                    : 'text-slate-600 hover:text-[#0F2342]'
                }`}
              >
                {tab === 'Lulus' ? 'Lulusan' : tab} ({countByStatus[tab]})
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {statusTab === 'Aktif' && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#0F2342] focus:outline-none focus:border-[#0F2342]"
              >
                <option value="Semua">Semua Kelas (X-1 s.d. XII-2)</option>
                {ACTIVE_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            )}

            {(statusTab === 'Lulus' || statusTab === 'Pindahan') && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#0F2342] focus:outline-none focus:border-[#0F2342]"
              >
                <option value="Semua">
                  {statusTab === 'Lulus' ? 'Semua Tahun Lulus' : 'Semua Tahun Pindah'}
                </option>
                {COHORT_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            )}

            {statusTab === 'Pindahan' && (
              <select
                value={transferDirFilter}
                onChange={(e) => setTransferDirFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#0F2342] focus:outline-none focus:border-[#0F2342]"
              >
                <option value="Semua">Masuk & Keluar</option>
                <option value="Masuk">Pindahan Masuk Sekolah</option>
                <option value="Keluar">Keluar dari Sekolah</option>
              </select>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Nama atau NISN..."
                className="pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg w-56 focus:outline-none focus:border-[#0F2342]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-[#0F2342]">
              Tidak ada data murid pada kategori ini
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Ubah filter kelas/tahun atau tambahkan data murid baru untuk menampilkan daftar secara real-time.
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateStudent}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-xs font-semibold rounded-lg hover:bg-[#1B365D] cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Tambah Murid {statusTab}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama Murid</th>
                  <th className="py-3 px-4">NISN</th>
                  <th className="py-3 px-4">
                    {statusTab === 'Aktif' ? 'Kelas' : statusTab === 'Lulus' ? 'Tahun Lulus' : 'Pindahan / Tahun'}
                  </th>
                  <th className="py-3 px-4">Orang Tua (Ayah / Ibu)</th>
                  <th className="py-3 px-4">Penghasilan</th>
                  <th className="py-3 px-4">No Telepon</th>
                  <th className="py-3 px-4">Berkas</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStudents.map((student) => {
                  const docsCount = studentDocuments.filter(
                    (d) => d.studentId === student.id
                  ).length;

                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0F2342]">
                          {student.name}
                        </div>
                        {student.address && (
                          <div className="text-xs text-slate-500 truncate max-w-[210px]">
                            {student.address}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                        {student.nisn}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#0F2342] font-mono tabular-nums">
                        {statusTab === 'Aktif'
                          ? student.className
                          : statusTab === 'Lulus'
                            ? `Lulus ${student.cohortYear}`
                            : `${student.transferDirection} · ${student.cohortYear}`}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div>{student.fatherName}</div>
                        <div className="text-slate-500">{student.motherName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 font-mono tabular-nums">
                        {student.parentIncome}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 font-mono tabular-nums">
                        {student.phone}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(student)}
                          className="inline-flex items-center gap-1.5 text-[#0F2342] hover:text-[#A88218] font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span className="tabular-nums">{docsCount} Berkas</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(student)}
                            className="px-2.5 py-1 text-xs font-medium text-[#0F2342] hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            Detail
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditStudent(student)}
                                className="p-1.5 text-slate-500 hover:text-[#0F2342] hover:bg-slate-100 rounded-md cursor-pointer"
                                title="Sunting data siswa"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {confirmDeleteStudentId === student.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStudent(student.id)}
                                    className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentId(null)}
                                    className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStudentId(student.id)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                                  title="Hapus siswa"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Siswa */}
      {isFormOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2342]">
                {editingStudent ? 'Sunting Data Murid' : 'Tambah Data Murid Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Nama Murid
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap sesuai ijazah/KK"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    NISN
                  </label>
                  <input
                    type="text"
                    required
                    pattern="^[0-9]{4,20}$"
                    maxLength={20}
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value.replace(/\D/g, ''))}
                    placeholder="0098765432"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Nama Ayah
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Nama Ibu
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={motherName}
                    onChange={(e) => setMotherName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Penghasilan Orang Tua
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={parentIncome}
                    onChange={(e) => setParentIncome(e.target.value)}
                    placeholder="Contoh: Rp 2.500.000 / bulan"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    No Telepon
                  </label>
                  <input
                    type="text"
                    required
                    minLength={6}
                    maxLength={25}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Alamat (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Dusun / Desa / Kecamatan (boleh dikosongkan)"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Status Murid
                  </label>
                  <select
                    value={status}
                    onChange={(e) => handleStatusChangeInForm(e.target.value as StudentStatus)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Pindahan">Pindahan</option>
                    <option value="Lulus">Lulus</option>
                  </select>
                </div>

                {(status === 'Aktif' || status === 'Pindahan') && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                      Kelas
                    </label>
                    <select
                      value={className}
                      onChange={(e) => setClassName(e.target.value as ActiveClass | '-')}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                    >
                      {status === 'Pindahan' && <option value="-">-</option>}
                      {ACTIVE_CLASSES.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {status !== 'Aktif' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                      {status === 'Lulus' ? 'Tahun Lulus' : 'Tahun Pindah'}
                    </label>
                    <select
                      value={cohortYear}
                      onChange={(e) => setCohortYear(e.target.value as CohortYear)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                    >
                      {COHORT_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {status === 'Pindahan' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                      Kategori Pindahan
                    </label>
                    <select
                      value={transferDirection}
                      onChange={(e) =>
                        setTransferDirection(e.target.value as TransferDirection)
                      }
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                    >
                      <option value="Masuk">Pindahan (Masuk ke Sekolah)</option>
                      <option value="Keluar">Keluar dari Sekolah</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {isSaving ? 'Menyimpan...' : editingStudent ? 'Simpan Perubahan' : 'Simpan Data Murid'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Murid & Dokumen Pindahan Masuk/Keluar */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0F2342] text-white">
              <div>
                <p className="text-xs text-[#E5C665]">
                  NISN {selectedStudent.nisn} · Status {selectedStudent.status}
                  {selectedStudent.className !== '-' ? ` · Kelas ${selectedStudent.className}` : ''}
                  {selectedStudent.cohortYear !== '-' ? ` · Tahun ${selectedStudent.cohortYear}` : ''}
                </p>
                <h3 className="text-lg font-bold">{selectedStudent.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              {/* Biodata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-5 border-b border-slate-200 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Nama Ayah</p>
                  <p className="font-semibold text-[#0F2342] mt-0.5">{selectedStudent.fatherName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Nama Ibu</p>
                  <p className="font-semibold text-[#0F2342] mt-0.5">{selectedStudent.motherName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Penghasilan Orang Tua</p>
                  <p className="font-semibold text-[#0F2342] font-mono tabular-nums mt-0.5">
                    {selectedStudent.parentIncome}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">No Telepon</p>
                  <p className="font-semibold text-[#0F2342] font-mono tabular-nums mt-0.5">
                    {selectedStudent.phone}
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-xs text-slate-500">Alamat (Opsional)</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {selectedStudent.address || '-'}
                  </p>
                </div>
              </div>

              {/* Berkas Pindahan Masuk ke Sekolah */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#0F2342]">
                      Berkas Pindahan (Masuk ke Sekolah)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Unggah gambar (JPG/PNG) atau PDF (maks. 680 KB) langsung tersimpan di cloud database
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {INBOUND_DOC_TYPES.map((docType) => {
                    const existingDoc = studentDocuments.find(
                      (d) => d.studentId === selectedStudent.id && d.docType === docType
                    );
                    const slotKey = `Masuk-${docType}`;
                    const isUploading = uploadingSlot === slotKey;

                    return (
                      <div
                        key={docType}
                        className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-slate-50/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#0F2342]">{docType}</p>
                          {existingDoc ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Tersedia
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Belum ada
                            </span>
                          )}
                        </div>

                        {existingDoc && (
                          <div className="text-xs text-slate-600 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
                            <span className="truncate">{existingDoc.fileName}</span>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0">
                              {formatBytes(existingDoc.fileSizeBytes)}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {existingDoc && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(existingDoc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2342] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Pratinjau
                              </button>
                              <a
                                href={existingDoc.dataUrl}
                                download={existingDoc.fileName}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2342] bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Unduh
                              </a>
                            </>
                          )}
                          {isAdmin && (
                            <>
                              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] rounded-md cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {isUploading
                                  ? 'Mengunggah...'
                                  : existingDoc
                                    ? 'Ganti Berkas'
                                    : 'Unggah Berkas'}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  disabled={isUploading}
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void handleUploadDocument(
                                        selectedStudent,
                                        'Masuk',
                                        docType,
                                        f
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {existingDoc && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDocument(existingDoc)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 rounded-md cursor-pointer"
                                  title="Hapus berkas"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Berkas Keluar dari Sekolah */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div>
                  <h4 className="text-sm font-bold text-[#0F2342]">
                    Berkas Keluar dari Sekolah
                  </h4>
                  <p className="text-xs text-slate-500">
                    Kelengkapan dokumen mutasi keluar siswa (Permohonan, Cabdis/Dinas, Kepsek, SS Dapodik)
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {OUTBOUND_DOC_TYPES.map((docType) => {
                    const existingDoc = studentDocuments.find(
                      (d) => d.studentId === selectedStudent.id && d.docType === docType
                    );
                    const slotKey = `Keluar-${docType}`;
                    const isUploading = uploadingSlot === slotKey;

                    return (
                      <div
                        key={docType}
                        className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-slate-50/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#0F2342]">{docType}</p>
                          {existingDoc ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Tersedia
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Belum ada
                            </span>
                          )}
                        </div>

                        {existingDoc && (
                          <div className="text-xs text-slate-600 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
                            <span className="truncate">{existingDoc.fileName}</span>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0">
                              {formatBytes(existingDoc.fileSizeBytes)}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {existingDoc && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(existingDoc)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2342] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Pratinjau
                              </button>
                              <a
                                href={existingDoc.dataUrl}
                                download={existingDoc.fileName}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2342] bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Unduh
                              </a>
                            </>
                          )}
                          {isAdmin && (
                            <>
                              <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] rounded-md cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {isUploading
                                  ? 'Mengunggah...'
                                  : existingDoc
                                    ? 'Ganti Berkas'
                                    : 'Unggah Berkas'}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  disabled={isUploading}
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      void handleUploadDocument(
                                        selectedStudent,
                                        'Keluar',
                                        docType,
                                        f
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {existingDoc && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDocument(existingDoc)}
                                  className="p-1.5 text-slate-500 hover:text-red-700 rounded-md cursor-pointer"
                                  title="Hapus berkas"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Gambar / PDF */}
      {previewDoc && (
        <div className="fixed inset-0 z-[60] bg-[#09172E]/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">{previewDoc.docType}</p>
                <h4 className="text-sm font-bold text-[#0F2342] truncate">
                  {previewDoc.fileName}
                </h4>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2342] rounded-lg hover:bg-[#1B365D]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center min-h-[400px]">
              {previewDoc.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewDoc.dataUrl}
                  title={previewDoc.fileName}
                  className="w-full h-[70vh] bg-white rounded border border-slate-200"
                />
              ) : (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.fileName}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[72vh] object-contain rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
