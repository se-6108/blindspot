import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let parsedError: Record<string, unknown> | null = null;
      try {
        parsedError = JSON.parse(this.state.errorMessage);
      } catch {
        parsedError = null;
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center gap-3 text-red-600 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-bold text-slate-900">
                Gangguan Akses Data Aplikasi
              </h2>
            </div>
            <p className="text-sm text-slate-600 mb-4 leading-relaxed">
              Sistem mendeteksi kendala saat memproses permintaan data. Jika Anda baru saja mengubah data di Panel Admin, pastikan akun Google Anda telah terverifikasi sebagai Admin.
            </p>
            {parsedError ? (
              <div className="bg-slate-100 rounded-lg p-3 text-xs font-mono-tabular text-slate-700 mb-4 overflow-x-auto">
                <div>Operasi: {String(parsedError.operationType || '-')}</div>
                <div>Path: {String(parsedError.path || '-')}</div>
                <div>Pesan: {String(parsedError.error || '-')}</div>
              </div>
            ) : (
              <div className="bg-slate-100 rounded-lg p-3 text-xs font-mono-tabular text-slate-700 mb-4">
                {this.state.errorMessage}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-950 rounded-lg hover:bg-cyan-900 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
