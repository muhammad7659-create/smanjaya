import React, { useState } from 'react';
import { UserPlus, Trash2, Edit3, CheckCircle2, XCircle, X, Users } from 'lucide-react';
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
  type ActiveClass,
  type HomeroomTeacher,
} from '../types';

interface HomeroomTeachersModuleProps {
  userUid: string;
  isAdmin: boolean;
  teachers: HomeroomTeacher[];
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const HomeroomTeachersModule: React.FC<HomeroomTeachersModuleProps> = ({
  userUid,
  isAdmin,
  teachers,
  onNotify,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<HomeroomTeacher | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nip, setNip] = useState('');
  const [assignedClass, setAssignedClass] = useState<ActiveClass>('X-1');
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-[#0F2342]">
          Akses Khusus Administrator
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          Penambahan dan pengelolaan Wali Kelas hanya dapat dilakukan oleh Admin sekolah.
        </p>
      </div>
    );
  }

  const openCreateModal = () => {
    setEditingTeacher(null);
    setName('');
    setEmail('');
    setNip('');
    setAssignedClass('X-1');
    setIsActive(true);
    setIsModalOpen(true);
  };

  const openEditModal = (teacher: HomeroomTeacher) => {
    setEditingTeacher(teacher);
    setName(teacher.name);
    setEmail(teacher.email);
    setNip(teacher.nip);
    setAssignedClass(teacher.assignedClass);
    setIsActive(teacher.isActive);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanNip = nip.trim();

    if (cleanName.length < 2 || cleanName.length > 120) {
      onNotify('Nama Wali Kelas harus 2 sampai 120 karakter.', 'error');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
      onNotify('Masukkan alamat email Google yang valid.', 'error');
      return;
    }
    if (cleanNip.length > 40) {
      onNotify('NIP maksimal 40 karakter.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      if (editingTeacher) {
        await updateDoc(doc(db, 'homeroomTeachers', editingTeacher.id), {
          name: cleanName,
          email: cleanEmail,
          nip: cleanNip,
          assignedClass,
          isActive,
          updatedAt: serverTimestamp(),
        });
        onNotify('Data Wali Kelas berhasil diperbarui.');
      } else {
        await addDoc(collection(db, 'homeroomTeachers'), {
          name: cleanName,
          email: cleanEmail,
          nip: cleanNip,
          assignedClass,
          isActive,
          addedByUid: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onNotify('Wali Kelas baru berhasil ditambahkan.');
      }
      setIsModalOpen(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingTeacher ? OperationType.UPDATE : OperationType.CREATE,
        'homeroomTeachers'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (teacher: HomeroomTeacher) => {
    try {
      await updateDoc(doc(db, 'homeroomTeachers', teacher.id), {
        isActive: !teacher.isActive,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        !teacher.isActive
          ? `Akses Wali Kelas ${teacher.name} diaktifkan.`
          : `Akses Wali Kelas ${teacher.name} dinonaktifkan.`
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `homeroomTeachers/${teacher.id}`
      );
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'homeroomTeachers', id));
      setConfirmDeleteId(null);
      onNotify('Data Wali Kelas berhasil dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `homeroomTeachers/${id}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0F2342]">
            Manajemen Wali Kelas
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Wali Kelas yang ditambahkan dan berstatus aktif otomatis memiliki akses melihat daftar Murid Aktif, Pindahan, dan Lulusan saat login dengan Google.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2342] hover:bg-[#1B365D] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Wali Kelas
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {teachers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-[#0F2342]">
              Belum ada Wali Kelas terdaftar
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Tambahkan email Google Wali Kelas beserta kelas binaan agar guru dapat memantau data murid Aktif, Pindahan, dan Lulusan.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] text-white text-xs font-semibold rounded-lg hover:bg-[#1B365D] cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Tambah Wali Kelas Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nama Wali Kelas</th>
                  <th className="py-3 px-4">Email Google</th>
                  <th className="py-3 px-4">NIP</th>
                  <th className="py-3 px-4">Kelas Binaan</th>
                  <th className="py-3 px-4">Status Akses</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {teachers.map((teacher) => (
                  <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#0F2342]">
                      {teacher.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-xs">
                      {teacher.email}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-xs tabular-nums">
                      {teacher.nip || '-'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F2342] font-mono tabular-nums">
                      {teacher.assignedClass}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(teacher)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                          teacher.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {teacher.isActive ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Aktif
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-slate-400" />
                            Nonaktif
                          </>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(teacher)}
                          className="p-1.5 text-slate-500 hover:text-[#0F2342] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Sunting Wali Kelas"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === teacher.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(teacher.id)}
                              className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(teacher.id)}
                            className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md cursor-pointer"
                            title="Hapus Wali Kelas"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Add/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2342]">
                {editingTeacher ? 'Sunting Wali Kelas' : 'Tambah Wali Kelas Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Nama Lengkap Wali Kelas
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Dra. Siti Aminah"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Email Akun Google (belajar.id / Gmail)
                </label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@guru.sma.belajar.id"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    NIP (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="19850101..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#0F2342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Kelas Binaan
                  </label>
                  <select
                    value={assignedClass}
                    onChange={(e) => setAssignedClass(e.target.value as ActiveClass)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                  >
                    {ACTIVE_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F2342]"
                />
                Aktifkan akses Wali Kelas untuk melihat data Murid
              </label>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {isSaving ? 'Menyimpan...' : editingTeacher ? 'Simpan Perubahan' : 'Tambah Wali Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
