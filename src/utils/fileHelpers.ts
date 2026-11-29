import {
  ALLOWED_DOC_MIMES,
  ATTENDANCE_SCHEDULES,
  type AttendancePersonType,
  type AttendanceScheduleStatus,
} from '../types';

export function generateSafeId(prefix = 'id'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatCurrentTimeDot(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}.${m}`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const normalized = timeStr.trim().replace(':', '.');
  const match = /^([01]?\d|2[0-3])\.([0-5]\d)$/.exec(normalized);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function evaluateAttendanceTime(
  personType: AttendancePersonType,
  mode: 'checkIn' | 'checkOut',
  timeStr: string
): AttendanceScheduleStatus {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return 'Tidak Sesuai Jam';
  const schedule = ATTENDANCE_SCHEDULES[personType];
  if (mode === 'checkIn') {
    return mins <= schedule.checkInMinutes ? 'Tepat Waktu' : 'Tidak Sesuai Jam';
  }
  return mins >= schedule.checkOutMinutes ? 'Tepat Waktu' : 'Tidak Sesuai Jam';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestampId(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
      const date = (ts as { toDate: () => Date }).toDate();
      return date.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (ts instanceof Date) {
      return ts.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    return '-';
  }
  return '-';
}

export interface ProcessedDocument {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  fileSizeBytes: number;
  dataUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1400;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar di browser.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.82;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > 480_000 && quality > 0.35) {
        quality -= 0.12;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length > 900_000) {
        reject(new Error('Ukuran gambar masih terlalu besar setelah kompresi. Gunakan gambar di bawah 5 MB.'));
        return;
      }
      resolve({ dataUrl, mimeType: 'image/jpeg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Berkas gambar tidak dapat dimuat.'));
    };
    img.src = objectUrl;
  });
}

export async function processDocumentFile(file: File): Promise<ProcessedDocument> {
  const mime = file.type as (typeof ALLOWED_DOC_MIMES)[number];
  if (!ALLOWED_DOC_MIMES.includes(mime)) {
    throw new Error('Format berkas tidak didukung. Unggah gambar (JPG, PNG, WebP) atau PDF.');
  }

  if (mime === 'application/pdf') {
    if (file.size > 680 * 1024) {
      throw new Error('Ukuran berkas PDF maksimal 680 KB agar dapat disimpan langsung ke cloud database.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > 940_000) {
      throw new Error('Berkas PDF melebihi batas dokumen cloud (940 KB terenkode).');
    }
    return {
      fileName: file.name.slice(0, 175),
      mimeType: 'application/pdf',
      fileSizeBytes: dataUrl.length,
      dataUrl,
    };
  }

  const compressed = await compressImageToDataUrl(file);
  return {
    fileName: file.name.slice(0, 175),
    mimeType: compressed.mimeType,
    fileSizeBytes: compressed.dataUrl.length,
    dataUrl: compressed.dataUrl,
  };
}
