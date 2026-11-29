import React, { useState } from 'react';
import { ExternalLink, RefreshCw, Info } from 'lucide-react';
import type { ExternalPortalConfig } from '../types';

interface ExternalPortalViewProps {
  portal: ExternalPortalConfig;
}

export const ExternalPortalView: React.FC<ExternalPortalViewProps> = ({ portal }) => {
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <div className="flex flex-col h-[calc(100vh-128px)] min-h-[560px] bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-0.5">
            <span>{portal.subtitle}</span>
          </div>
          <h2 className="text-base font-bold text-[#0F2342] truncate">
            {portal.title}
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
          <a
            href={portal.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2342] hover:bg-[#1B365D] rounded-lg transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Buka di Tab Baru
          </a>
        </div>
      </div>

      {/* Info Bar for Google X-Frame Policy */}
      <div className="px-5 py-2.5 bg-[#FAF3DC]/60 border-b border-[#C59B27]/30 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0F2342]">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-[#A88218] shrink-0" />
          <span>
            {portal.description} Jika layanan Google membatasi tampilan sematan di peramban Anda, klik{' '}
            <strong>Buka di Tab Baru</strong>.
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-600 truncate max-w-xs">
          {portal.url}
        </span>
      </div>

      {/* Embedded Iframe Viewport */}
      <div className="flex-1 bg-white relative">
        <iframe
          key={`${portal.id}-${reloadKey}`}
          src={portal.url}
          title={portal.title}
          className="w-full h-full border-0"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </div>
  );
};
