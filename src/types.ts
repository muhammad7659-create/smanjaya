export const ADMIN_EMAIL = 'muhammad7659@admin.sma.belajar.id';
export const SCHOOL_NAME = 'SMA Negeri 3 Torgamba';
export const SCHOOL_CODE = '69888735';
export const SCHOOL_ADDRESS = 'Sei Daun Meranti, Kec. Torgamba, Kab. Labuhanbatu Selatan';

export const ACTIVE_CLASSES = ['X-1', 'X-2', 'X-3', 'XI-1', 'XI-2', 'XII-1', 'XII-2'] as const;
export type ActiveClass = (typeof ACTIVE_CLASSES)[number];

export const COHORT_YEARS = ['2024', '2025', '2026', '2027', '2028'] as const;
export type CohortYear = (typeof COHORT_YEARS)[number];

export type StudentStatus = 'Aktif' | 'Pindahan' | 'Lulus';
export type TransferDirection = 'Masuk' | 'Keluar' | '-';

export const ANNOUNCEMENT_CATEGORIES = [
  'Pengumuman Umum',
  'Akademik',
  'Kesiswaan',
  'Presensi',
  'Jadwal Sekolah',
] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

export const INBOUND_DOC_TYPES = [
  'Surat Pindahan dari Dinas Asal',
  'Bukti SS Keluar Dapodik',
] as const;

export const OUTBOUND_DOC_TYPES = [
  'Surat Permohonan Pindah atau Keluar',
  'Surat dari Cabdis/Dinas',
  'Surat dari Kepsek',
  'Bukti SS dari Dapodik',
] as const;

export type StudentDocType =
  | (typeof INBOUND_DOC_TYPES)[number]
  | (typeof OUTBOUND_DOC_TYPES)[number];

export const ALLOWED_DOC_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const ATTENDANCE_SCHEDULES = {
  Guru: {
    checkInLimit: '07.00',
    checkInMinutes: 7 * 60,
    checkOutLimit: '16.15',
    checkOutMinutes: 16 * 60 + 15,
  },
  Murid: {
    checkInLimit: '07.15',
    checkInMinutes: 7 * 60 + 15,
    checkOutLimit: '16.15',
    checkOutMinutes: 16 * 60 + 15,
  },
} as const;

export type AttendancePersonType = 'Guru' | 'Murid';
export type AttendanceReasonType =
  | 'Sesuai Jadwal'
  | 'TL (Tugas Luar)'
  | 'Alasan Lainnya'
  | '-';
export type AttendanceScheduleStatus = 'Tepat Waktu' | 'Tidak Sesuai Jam' | '-';
export type VerificationStatus = 'Menunggu' | 'Terverifikasi' | 'Ditolak';

export type NavSection =
  | 'beranda'
  | 'siswa'
  | 'presensi'
  | 'wali-kelas'
  | 'website-sekolah'
  | 'surat-menyurat'
  | 'inventaris';

export interface ExternalPortalConfig {
  id: 'website-sekolah' | 'surat-menyurat' | 'inventaris';
  title: string;
  subtitle: string;
  url: string;
  description: string;
}

export const EXTERNAL_PORTALS: Record<ExternalPortalConfig['id'], ExternalPortalConfig> = {
  'website-sekolah': {
    id: 'website-sekolah',
    title: 'Website Resmi Sekolah',
    subtitle: 'Google Sites · SMA Negeri 3 Torgamba',
    url: 'https://sites.google.com/admin.sma.belajar.id/smanegeri3torgamba/pembukaan',
    description:
      'Portal informasi publik, profil sekolah, dan halaman pembukaan resmi SMA Negeri 3 Torgamba.',
  },
  'surat-menyurat': {
    id: 'surat-menyurat',
    title: 'Sistem Surat Menyurat Digital',
    subtitle: 'Google Apps Script · Administrasi Persuratan',
    url: 'https://script.google.com/macros/s/AKfycbz8c-8eizdZqpLS2DkefYTF5Ix3DxWO5S2wq4YTFqxsNXPk8jbpnYrQxQSzeo1ZOdumqA/exec',
    description:
      'Layanan otomatisasi surat menyurat internal dan administrasi persuratan sekolah.',
  },
  inventaris: {
    id: 'inventaris',
    title: 'Pendataan Inventaris Barang',
    subtitle: 'Google Apps Script · Sarana & Prasarana',
    url: 'https://script.google.com/a/macros/admin.sma.belajar.id/s/AKfycbxNuwgsUK9225Sxyyd9uPUtC8DuLEMk3kExYsAa23OGSoBFUFMkLp7edBXdys8HZlJo/exec',
    description:
      'Sistem pendataan aset, barang inventaris sekolah, dan pelaporan sarana prasarana.',
  },
};

export type UserRole = 'admin' | 'wali_kelas' | 'user';

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: AnnouncementCategory;
  isPinned: boolean;
  isPublished: boolean;
  createdByEmail: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HomeroomTeacher {
  id: string;
  name: string;
  email: string;
  nip: string;
  assignedClass: ActiveClass;
  isActive: boolean;
  addedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  name: string;
  nisn: string;
  fatherName: string;
  motherName: string;
  parentIncome: string;
  address: string;
  phone: string;
  status: StudentStatus;
  className: ActiveClass | '-';
  cohortYear: CohortYear | '-';
  transferDirection: TransferDirection;
  schoolCode: typeof SCHOOL_CODE;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentDocument {
  id: string;
  studentId: string;
  direction: 'Masuk' | 'Keluar';
  docType: StudentDocType;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  fileSizeBytes: number;
  dataUrl: string;
  uploadedByUid: string;
  createdAt?: unknown;
}

export interface Attendance {
  id: string;
  personType: AttendancePersonType;
  personName: string;
  identifier: string;
  className: ActiveClass | '-';
  dateKey: string;
  checkInTime: string;
  checkInStatus: AttendanceScheduleStatus;
  checkInReasonType: AttendanceReasonType;
  checkInReasonNote: string;
  checkInSignatureDataUrl: string;
  checkOutTime: string;
  checkOutStatus: AttendanceScheduleStatus;
  checkOutReasonType: AttendanceReasonType;
  checkOutReasonNote: string;
  checkOutSignatureDataUrl: string;
  verificationStatus: VerificationStatus;
  verifiedByEmail: string;
  submittedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
