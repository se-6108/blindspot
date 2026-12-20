import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NewIndicatorScrapeResult, RegionInfo } from '../types';
import { apiFetch } from '../lib/apiClient';
import { BpsApiExplorerPanel } from './BpsApiExplorerPanel';

interface NewIndicatorScrapeBarProps {
  indicatorName: string;
  regionCode: string;
  regions: RegionInfo[];
  onIndicatorNameChange: (name: string) => void;
  onApplyResultToForm: (result: NewIndicatorScrapeResult, useLatestFallback?: boolean) => void;
}

export const NewIndicatorScrapeBar: React.FC<NewIndicatorScrapeBarProps> = ({
  indicatorName,
  regionCode,
  regions,
  onIndicatorNameChange,
  onApplyResultToForm,
}) => {
  const [targetYear, setTargetYear] = useState<string>('2025');
  const [customQuery, setCustomQuery] = useState<string>('');
  const [isScraping, setIsScraping] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [result, setResult] = useState<NewIndicatorScrapeResult | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string>('');
  const [showBpsCatalog, setShowBpsCatalog] = useState<boolean>(false);

  const matchedRegion =
    regions.find((r) => r.code === regionCode) || {
      code: '6108',
      name: 'Kabupaten Kapuas Hulu',
    };

  const handleRunNewIndicatorScrape = async () => {
    setErrorMsg('');
    setAppliedBanner('');
    const trimmedName = indicatorName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg(
        'Ketik nama indikator baru terlebih dahulu (contoh: Tingkat Partisipasi Angkatan Kerja atau Indeks Gini).'
      );
      return;
    }

    setIsScraping(true);
    try {
      const res = await apiFetch('/api/ai/scrape-new-indicator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          indicatorName: trimmedName,
          regionCode: matchedRegion.code,
          regionName: matchedRegion.name,
          targetYear: targetYear.trim() || '2025',
          customQuery: customQuery.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.result) {
        throw new Error(
          data?.error || 'Gagal mengambil nilai scrape untuk indikator baru.'
        );
      }
      setResult(data.result as NewIndicatorScrapeResult);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghubungi mesin scrape BPS.');
    } finally {
      setIsScraping(false);
    }
  };

  const handleApply = (useLatestFallback = false) => {
    if (!result) return;
    onApplyResultToForm(result, useLatestFallback);
    setAppliedBanner(
      useLatestFallback
        ? `Metadata & nilai rilis terakhir (${result.latest_available_year}) berhasil diisikan ke formulir di bawah. Silakan tinjau sebelum menyimpan.`
        : 'Hasil scrape terverifikasi berhasil diisikan otomatis ke formulir di bawah. Silakan periksa dan simpan.'
    );
  };

  return (
    <div className="bg-white dark:bg-[#111827] border border-sky-200 dark:border-sky-900 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-slate-800">
        <div>
          <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
            Tarik Otomatis Data BPS, Metadata SIRUSA &amp; Narasi AI
          </h4>
          <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
            Ketik nama indikator baru untuk menarik nilai resmi, deret tahun, satuan, definisi SIRUSA BPS, serta ringkasan dan narasi awal secara otomatis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBpsCatalog((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors cursor-pointer ${
              showBpsCatalog
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{showBpsCatalog ? 'Tutup Katalog Web API BPS' : 'Pilih dari Katalog Web API BPS'}</span>
          </button>
          <span className="text-[11px] font-mono-tabular font-bold text-neutral-500 dark:text-slate-400">
            Wilayah: {matchedRegion.name} ({matchedRegion.code})
          </span>
        </div>
      </div>

      {showBpsCatalog && (
        <BpsApiExplorerPanel
          compact
          defaultDomain={matchedRegion.code}
          defaultTargetYear={targetYear || '2025'}
          onSelectAsNewIndicator={(bpsResult) => {
            setResult(bpsResult);
            onIndicatorNameChange(bpsResult.indicator_name);
            onApplyResultToForm(bpsResult, bpsResult.availability_status === 'not_released_yet');
            setAppliedBanner(
              `Data resmi Web API BPS untuk "${bpsResult.indicator_name}" berhasil diisikan ke formulir di bawah.`
            );
            setShowBpsCatalog(false);
          }}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5">
            Nama Indikator yang Dicari
          </label>
          <input
            type="text"
            value={indicatorName}
            onChange={(e) => onIndicatorNameChange(e.target.value)}
            placeholder="Contoh: Tingkat Partisipasi Angkatan Kerja (TPAK)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-[#141414] dark:text-white focus:outline-none focus:border-[#0284C7]"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5">
            Target Tahun
          </label>
          <input
            type="text"
            maxLength={4}
            value={targetYear}
            onChange={(e) => setTargetYear(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="2025"
            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-mono-tabular font-extrabold text-[#141414] dark:text-white focus:outline-none focus:border-[#0284C7]"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5">
            Kata Kunci BPS Kustom (Opsional)
          </label>
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="mis. jika istilah Web API/situs BPS beda"
            className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm text-[#141414] dark:text-white focus:outline-none focus:border-[#0284C7]"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="button"
            onClick={handleRunNewIndicatorScrape}
            disabled={isScraping}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isScraping ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Mencari...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Tarik Data + SIRUSA</span>
              </>
            )}
          </button>
        </div>
      </div>

      <p className="text-[11px] text-neutral-500 dark:text-slate-400">
        {customQuery.trim()
          ? `Memprioritaskan kata kunci "${customQuery.trim()}" saat mencari di Web API BPS maupun situs bps.go.id.`
          : 'Tips: Isi "Kata Kunci BPS Kustom" jika penamaan tabel di Web API atau situs BPS berbeda dengan nama indikator yang Anda ketik.'}
      </p>

      {/* Quick year toggle */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-slate-400">
        <span>Pilih cepat tahun:</span>
        {['2024', '2025', '2026'].map((yr) => (
          <button
            key={yr}
            type="button"
            onClick={() => setTargetYear(yr)}
            className={`px-2 py-0.5 rounded-md font-mono-tabular font-bold cursor-pointer ${
              targetYear === yr
                ? 'bg-[#141414] dark:bg-sky-600 text-white'
                : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-300'
            }`}
          >
            {yr}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {appliedBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{appliedBanner}</span>
        </div>
      )}

      {/* Verification Proof Card for New Indicator */}
      {result && (
        <div
          className={`p-4 rounded-xl border space-y-3 ${
            result.availability_status === 'not_released_yet'
              ? 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800'
              : result.confidence_level === 'high'
              ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
              : 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                {result.availability_status === 'not_released_yet' ? (
                  <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="w-4 h-4" />
                    <span>
                      Data Tahun {result.target_year} Belum Tersedia / Belum Dirilis BPS
                    </span>
                  </span>
                ) : result.confidence_level === 'high' ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-mono-tabular">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Akurasi Tinggi · {result.confidence_score}%</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-mono-tabular">
                    <AlertTriangle className="w-4 h-4" />
                    <span>
                      Confidence{' '}
                      {result.confidence_level === 'medium' ? 'Sedang' : 'Rendah'} ·{' '}
                      {result.confidence_score}% (Perlu Cek Manual)
                    </span>
                  </span>
                )}
                <span aria-hidden="true" className="text-neutral-400">·</span>
                <span className="text-neutral-600 dark:text-slate-300 font-semibold">
                  {result.domain_trust === 'official_bps'
                    ? 'Domain Resmi BPS'
                    : result.domain_trust === 'official_gov'
                    ? 'Domain Pemerintah (.go.id)'
                    : 'Sumber Sekunder'}
                </span>
                {result.direction_semantics === 'neutral' && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border border-sky-200 dark:border-slate-600">
                    Interpretasi: Netral / Referensi
                  </span>
                )}
              </div>

              {/* Extracted Value Row */}
              <div className="flex flex-wrap items-baseline gap-2 pt-1">
                {result.scraped_value !== null ? (
                  <>
                    <span className="text-xl font-mono-tabular font-black text-[#141414] dark:text-white">
                      {result.scraped_value.replace('.', ',')} {result.unit}
                    </span>
                    <span className="text-xs text-neutral-600 dark:text-slate-300">
                      ({result.period} {result.matched_year || result.target_year})
                    </span>
                  </>
                ) : (
                  <span className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
                    Nilai tahun {result.target_year} belum tersedia
                    {result.latest_available_year && result.latest_available_value
                      ? ` · Data resmi terakhir (${result.latest_available_year}): ${result.latest_available_value} ${result.unit}`
                      : ''}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setResult(null)}
              aria-label="Tutup hasil scrape"
              className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {result.warning_message && (
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
              Peringatan: {result.warning_message}
            </p>
          )}

          {/* Verbatim Evidence Quote */}
          <div className="p-3 rounded-lg bg-white/85 dark:bg-slate-900/80 border border-neutral-200/80 dark:border-slate-700 space-y-1.5 text-xs">
            <div className="font-bold text-neutral-500 dark:text-slate-400">
              Bukti Kutipan Sumber:
            </div>
            <p className="text-neutral-800 dark:text-slate-200 leading-relaxed">
              &ldquo;{result.evidence_snippet}&rdquo;
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-neutral-500 dark:text-slate-400">
              <span className="truncate max-w-md">{result.source_reference}</span>
              <div className="flex flex-wrap items-center gap-3">
                {result.sirusa_url && (
                  <a
                    href={result.sirusa_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-sky-300 hover:underline whitespace-nowrap"
                  >
                    <span>Metadata SIRUSA</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <a
                  href={result.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#0284C7] dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  <span>Buka Sumber BPS</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>

          {/* Historical series detected */}
          {result.historical_years.length > 0 && (
            <div className="text-xs text-neutral-700 dark:text-slate-300 font-mono-tabular">
              Deret historis terdeteksi:{' '}
              {result.historical_years
                .map((yr, idx) => `${yr}: ${result.historical_values[idx]}`)
                .join(' · ')}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {result.scraped_value !== null ? (
              <button
                type="button"
                onClick={() => handleApply(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Isi Otomatis ke Formulir</span>
              </button>
            ) : (
              <>
                {result.latest_available_year && result.latest_available_value && (
                  <button
                    type="button"
                    onClick={() => handleApply(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Gunakan Data Tahun {result.latest_available_year} ({result.latest_available_value})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-neutral-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-neutral-300 dark:border-slate-700 hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <span>Isi Metadata Saja (Input Nilai Manual)</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
