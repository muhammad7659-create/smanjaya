import React, { useState } from 'react';
import {
  Bell,
  Plus,
  Pin,
  Trash2,
  Edit3,
  Sparkles,
  ExternalLink,
  Users,
  ClipboardCheck,
  GraduationCap,
  X,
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
  ANNOUNCEMENT_CATEGORIES,
  EXTERNAL_PORTALS,
  SCHOOL_ADDRESS,
  SCHOOL_CODE,
  SCHOOL_NAME,
  type Announcement,
  type AnnouncementCategory,
  type Attendance,
  type NavSection,
  type Student,
  type UserRole,
} from '../types';
import { formatTimestampId, getTodayDateKey } from '../utils/fileHelpers';

interface HomeDashboardProps {
  userEmail: string;
  userUid: string;
  userRole: UserRole;
  assignedClass?: string;
  announcements: Announcement[];
  students: Student[];
  attendances: Attendance[];
  onNavigate: (section: NavSection) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  userEmail,
  userUid,
  userRole,
  assignedClass,
  announcements,
  students,
  attendances,
  onNavigate,
  onNotify,
}) => {
  const isAdmin = userRole === 'admin';
  const canViewStudents = userRole === 'admin' || userRole === 'wali_kelas';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Announcement | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('Pengumuman Umum');
  const [isPinned, setIsPinned] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const todayKey = getTodayDateKey();
  const todayAttendances = attendances.filter((a) => a.dateKey === todayKey);
  const pendingVerifications = todayAttendances.filter(
    (a) => a.verificationStatus === 'Menunggu'
  ).length;

  const activeStudentsCount = students.filter((s) => s.status === 'Aktif').length;
  const transferStudentsCount = students.filter((s) => s.status === 'Pindahan').length;
  const graduatedStudentsCount = students.filter((s) => s.status === 'Lulus').length;

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setContent('');
    setCategory('Pengumuman Umum');
    setIsPinned(true);
    setIsPublished(true);
    setIsModalOpen(true);
  };

  const openEditModal = (item: Announcement) => {
    setEditingItem(item);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category);
    setIsPinned(item.isPinned);
    setIsPublished(item.isPublished);
    setIsModalOpen(true);
  };

  const handleAutoDraftDailyInfo = () => {
    const tanggal = new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    setEditingItem(null);
    setTitle(`Laporan Informasi Otomatis Sekolah — ${tanggal}`);
    setCategory('Jadwal Sekolah');
    setIsPinned(true);
    setIsPublished(true);
    setContent(
      `Rekap otomatis ${SCHOOL_NAME} (${tanggal}):\n` +
        `• Murid Aktif Terdata: ${activeStudentsCount} siswa\n` +
        `• Murid Pindahan Terdata: ${transferStudentsCount} siswa\n` +
        `• Lulusan Terdata: ${graduatedStudentsCount} alumni\n` +
        `• Presensi Hari Ini: ${todayAttendances.length} catatan (${pendingVerifications} menunggu verifikasi Admin)\n\n` +
        `Pengingat Jadwal Presensi: Guru pukul 07.00–16.15 WIB, Murid pukul 07.15–16.15 WIB. Harap melampirkan alasan TL (Tugas Luar) atau Alasan Lainnya apabila di luar jadwal.`
    );
    setIsModalOpen(true);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanContent = content.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 140) {
      onNotify('Judul informasi harus 3 sampai 140 karakter.', 'error');
      return;
    }
    if (cleanContent.length < 5 || cleanContent.length > 3000) {
      onNotify('Isi informasi harus 5 sampai 3000 karakter.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      if (editingItem) {
        const ref = doc(db, 'announcements', editingItem.id);
        await updateDoc(ref, {
          title: cleanTitle,
          content: cleanContent,
          category,
          isPinned,
          isPublished,
          updatedAt: serverTimestamp(),
        });
        onNotify('Informasi Beranda berhasil diperbarui.');
      } else {
        await addDoc(collection(db, 'announcements'), {
          title: cleanTitle,
          content: cleanContent,
          category,
          isPinned,
          isPublished,
          createdByEmail: userEmail.toLowerCase(),
          createdByUid: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onNotify('Informasi Beranda berhasil diterbitkan.');
      }
      setIsModalOpen(false);
    } catch (error) {
      handleFirestoreError(
        error,
        editingItem ? OperationType.UPDATE : OperationType.CREATE,
        'announcements'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      setConfirmDeleteId(null);
      onNotify('Informasi berhasil dihapus.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const sortedAnnouncements = [...announcements].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return 0;
  });

  const roleLabel =
    userRole === 'admin'
      ? 'Administrator Sekolah'
      : userRole === 'wali_kelas'
        ? `Wali Kelas ${assignedClass ?? ''}`
        : 'Guru / Staf Sekolah';

  return (
    <div className="space-y-6">
      {/* Institutional Welcome Banner */}
      <section className="bg-[#0F2342] text-white rounded-xl border border-[#1B365D] p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5C665]">
              <span>NPSN {SCHOOL_CODE}</span>
              <span aria-hidden="true">·</span>
              <span>{roleLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{userEmail}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight headline-balance">
              Beranda Pusat Informasi {SCHOOL_NAME}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {SCHOOL_ADDRESS}. Pantau pembaruan informasi sekolah otomatis dari Admin, kelola data siswa real-time, dan catat presensi harian.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('presensi')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C59B27] hover:bg-[#A88218] text-[#09172E] font-semibold text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              Isi Presensi Hari Ini
            </button>
            {canViewStudents && (
              <button
                type="button"
                onClick={() => onNavigate('siswa')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-medium text-sm rounded-lg border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Lihat Data Siswa
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Real-time KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {canViewStudents ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Murid Aktif (X–XII)</p>
              <p className="text-2xl font-bold text-[#0F2342] mt-1.5 font-mono tabular-nums">
                {activeStudentsCount}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Kelas X-1 s.d. XII-2 tersinkron cloud
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Murid Pindahan & Lulusan</p>
              <p className="text-2xl font-bold text-[#0F2342] mt-1.5 font-mono tabular-nums">
                {transferStudentsCount} <span className="text-base font-normal text-slate-400">/</span>{' '}
                {graduatedStudentsCount}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Angkatan 2024–2028 beserta berkas mutasi
              </p>
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:col-span-2">
            <p className="text-xs font-medium text-slate-500">Status Akses Akun</p>
            <p className="text-lg font-bold text-[#0F2342] mt-1.5">
              Guru / Staf Terautentikasi
            </p>
            <p className="text-xs text-slate-500 mt-2">
              Akses penuh untuk Presensi Guru/Murid, Informasi Beranda, Website Sekolah, Surat Menyurat, dan Inventaris.
            </p>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Presensi Hari Ini ({todayKey})</p>
          <p className="text-2xl font-bold text-[#0F2342] mt-1.5 font-mono tabular-nums">
            {todayAttendances.length}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Jadwal Masuk: Guru 07.00 · Murid 07.15
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Menunggu Verifikasi</p>
          <p className="text-2xl font-bold text-[#A88218] mt-1.5 font-mono tabular-nums">
            {pendingVerifications}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Diverifikasi oleh Admin sekolah
          </p>
        </div>
      </section>

      {/* Main Content Grid: Automated Info Feed & External Portals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Informasi Otomatis dari Admin */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#0F2342]" />
              <div>
                <h3 className="text-base font-bold text-[#0F2342]">
                  Informasi Otomatis & Pengumuman Sekolah
                </h3>
                <p className="text-xs text-slate-500">
                  Dikelola dan diterbitkan langsung oleh Admin sekolah
                </p>
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoDraftDailyInfo}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F2342] bg-[#FAF3DC] border border-[#C59B27]/50 rounded-lg hover:bg-[#f4e8bf] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#A88218]" />
                  Buat Info Otomatis Harian
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Informasi
                </button>
              </div>
            )}
          </div>

          <div className="divide-y divide-slate-200">
            {sortedAnnouncements.length === 0 ? (
              <div className="p-10 text-center">
                <GraduationCap className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-semibold text-[#0F2342]">
                  Belum ada informasi yang diterbitkan
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Informasi otomatis harian dan pengumuman resmi dari Admin akan tampil secara real-time di sini.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleAutoDraftDailyInfo}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2342] rounded-lg hover:bg-[#1B365D] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Terbitkan Ringkasan Otomatis Pertama
                  </button>
                )}
              </div>
            ) : (
              sortedAnnouncements.map((item) => (
                <article key={item.id} className="p-6 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#A88218]">{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestampId(item.updatedAt || item.createdAt)}</span>
                        {item.isPinned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#0F2342] font-medium">
                              <Pin className="w-3 h-3" />
                              Disematkan
                            </span>
                          </>
                        )}
                        {!item.isPublished && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">Draf</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-base font-bold text-[#0F2342] headline-balance">
                        {item.title}
                      </h4>
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Sunting informasi"
                          className="p-2 text-slate-500 hover:text-[#0F2342] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnouncement(item.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Hapus informasi"
                            className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="mt-3 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {item.content}
                  </p>
                  <p className="mt-3 text-[11px] text-slate-400">
                    Admin: {item.createdByEmail}
                  </p>
                </article>
              ))
            )}
          </div>
        </section>

        {/* Right Column: Integrated Google Portals */}
        <section className="bg-white border border-slate-200 rounded-xl">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-bold text-[#0F2342]">
              Layanan Digital Terintegrasi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Buka sematan langsung di portal atau di tab baru
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {(Object.values(EXTERNAL_PORTALS) as Array<(typeof EXTERNAL_PORTALS)[keyof typeof EXTERNAL_PORTALS]>).map(
              (portal) => (
                <div key={portal.id} className="p-5 space-y-2.5">
                  <p className="text-xs text-slate-500">{portal.subtitle}</p>
                  <h4 className="text-sm font-bold text-[#0F2342]">{portal.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {portal.description}
                  </p>
                  <div className="pt-1 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate(portal.id)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Buka di Aplikasi
                    </button>
                    <a
                      href={portal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#0F2342] border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Tab Baru
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      </div>

      {/* Modal Form Pengumuman (Admin Only) */}
      {isModalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 bg-[#09172E]/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2342]">
                {editingItem ? 'Sunting Informasi Beranda' : 'Buat Informasi Beranda Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAnnouncement} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Judul Informasi
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Penilaian Akhir Semester"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0F2342]"
                  >
                    {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end gap-5 pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={(e) => setIsPinned(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F2342]"
                    />
                    Sematkan di atas
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="rounded border-slate-300 text-[#0F2342]"
                    />
                    Terbitkan
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2342] mb-1.5">
                  Isi Informasi
                </label>
                <textarea
                  required
                  minLength={5}
                  maxLength={3000}
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Tuliskan pengumuman resmi atau informasi otomatis sekolah..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F2342]"
                />
              </div>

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
                  {isSaving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan Informasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
