import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Terjadi gangguan saat memuat data atau antarmuka aplikasi.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && typeof parsed.error === 'string') {
          if (parsed.error.includes('Quota exceeded')) {
            friendlyMessage =
              'Kuota pembacaan cloud database harian telah tercapai. Silakan coba kembali besok atau periksa paket Firestore proyek Anda.';
          } else if (parsed.error.includes('permission') || parsed.error.includes('insufficient')) {
            friendlyMessage = `Akses ke data (${parsed.path ?? 'cloud'}) dibatasi untuk akun ini. Pastikan akun Anda telah terdaftar sesuai hak akses.`;
          } else {
            friendlyMessage = parsed.error;
          }
        }
      } catch {
        if (this.state.errorMessage) {
          friendlyMessage = this.state.errorMessage;
        }
      }

      return (
        <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
            <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center text-red-700 mb-5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-[#0F2342] mb-2">
              Terjadi Kendala Sistem
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {friendlyMessage}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F2342] text-white text-sm font-medium rounded-lg hover:bg-[#1B365D] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Coba Muat Ulang Tampilan
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
