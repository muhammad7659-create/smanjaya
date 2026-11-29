import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, GraduationCap } from 'lucide-react';
import { SCHOOL_ADDRESS, SCHOOL_CODE, SCHOOL_NAME } from '../types';

interface LoginGateProps {
  onLogin: () => Promise<void>;
  errorMessage: string | null;
}

export const LoginGate: React.FC<LoginGateProps> = ({ onLogin, errorMessage }) => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    try {
      await onLogin();
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Left Institutional Panel */}
      <div className="lg:w-[48%] bg-[#0F2342] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="space-y-8 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-[#09172E] border border-[#C59B27]/40 overflow-hidden flex items-center justify-center shrink-0">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/school_emblem_crest_1795909648850.jpg"
                  alt="Lambang SMA Negeri 3 Torgamba"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <GraduationCap className="w-8 h-8 text-[#C59B27]" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-[#E5C665] tracking-wide">
                NPSN {SCHOOL_CODE} · Portal Resmi Administrasi
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {SCHOOL_NAME}
              </h1>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 space-y-4 max-w-lg">
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight headline-balance text-white">
              Sistem Pendataan Sekolah Terintegrasi Cloud
            </h2>
            <p className="text-slate-300 text-base leading-relaxed">
              Pusat pengelolaan data induk murid, dokumen mutasi masuk dan keluar, penugasan wali kelas, presensi digital guru dan murid bertanda tangan, serta akses layanan persuratan dan inventaris sekolah.
            </p>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm relative z-10">
          <div>
            <p className="text-[#E5C665] font-semibold">Data Siswa Real-Time</p>
            <p className="text-slate-300 text-xs mt-1">
              Kelas X-1 s.d. XII-2, Lulusan & Pindahan 2024–2028
            </p>
          </div>
          <div>
            <p className="text-[#E5C665] font-semibold">Presensi Bertanda Tangan</p>
            <p className="text-slate-300 text-xs mt-1">
              Jadwal Guru 07.00 & Murid 07.15 hingga 16.15 WIB
            </p>
          </div>
          <div>
            <p className="text-[#E5C665] font-semibold">Login Sekali Saja</p>
            <p className="text-slate-300 text-xs mt-1">
              Sesi Google tersimpan otomatis di peramban Anda
            </p>
          </div>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 sm:p-10">
          <div className="mb-8">
            <p className="text-xs font-semibold text-[#A88218] mb-2">
              Autentikasi Gerbang Tunggal
            </p>
            <h3 className="text-2xl font-bold text-[#0F2342] mb-2">
              Masuk ke Portal Sekolah
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Masuk menggunakan Akun Google Anda cukup satu kali saat pertama membuka aplikasi. Akses Admin, Wali Kelas, dan Guru dikenali otomatis.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={isLoggingIn}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 bg-[#0F2342] hover:bg-[#1B365D] disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            <span>{isLoggingIn ? 'Menghubungkan Akun Google...' : 'Masuk dengan Akun Google'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <div className="mt-6 pt-6 border-t border-slate-200 space-y-2 text-xs text-slate-500">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F2342] shrink-0 mt-0.5" />
              <p>
                Sesi login tersimpan otomatis sehingga kunjungan berikutnya tidak perlu masuk Google ulang.
              </p>
            </div>
            <p className="text-[11px] text-slate-400 pt-1">
              {SCHOOL_ADDRESS}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
