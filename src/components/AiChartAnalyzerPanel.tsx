import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Compass,
  ExternalLink,
  Lightbulb,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { AiChartAnalysisResult, DirectionSemantics } from '../types';
import { apiFetch } from '../lib/apiClient';

interface AiChartAnalyzerPanelProps {
  contextType: 'trend_correlation' | 'regional_benchmark' | 'indicator_detail';
  title: string;
  subtitle: string;
  unit: string;
  directionSemantics?: DirectionSemantics;
  seriesSummary: string;
  selectedYear?: string;
  correlationValue?: number | null;
  regionsSummary?: string;
  officialNotes?: string;
  onAnalysisChange?: (analysis: AiChartAnalysisResult | null) => void;
}

export const AiChartAnalyzerPanel: React.FC<AiChartAnalyzerPanelProps> = ({
  contextType,
  title,
  subtitle,
  unit,
  directionSemantics = 'higher_is_better',
  seriesSummary,
  selectedYear,
  correlationValue = null,
  regionsSummary = '',
  officialNotes = '',
  onAnalysisChange,
}) => {
  const [analysis, setAnalysis] = useState<AiChartAnalysisResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const contextKeyRef = useRef<string>('');

  const currentContextKey = `${contextType}|${title}|${selectedYear || ''}|${seriesSummary}|${regionsSummary}`;

  // Clear stale analysis when user switches indicator/year/regions
  useEffect(() => {
    if (contextKeyRef.current && contextKeyRef.current !== currentContextKey) {
      setAnalysis(null);
      setErrorMessage(null);
      onAnalysisChange?.(null);
    }
    contextKeyRef.current = currentContextKey;
  }, [currentContextKey, onAnalysisChange]);

  useEffect(() => {
    onAnalysisChange?.(analysis);
  }, [analysis, onAnalysisChange]);

  const handleRunAnalysis = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiFetch('/api/ai/analyze-chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextType,
          title,
          subtitle,
          unit,
          directionSemantics,
          seriesSummary,
          selectedYear,
          correlationValue,
          regionsSummary,
          officialNotes,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Respons server tidak valid. Silakan coba lagi.');
      }

      const data = await res.json();
      if (!res.ok || !data?.success || !data?.analysis) {
        throw new Error(
          data?.error ||
            'Layanan analisis AI sedang sibuk. Silakan coba beberapa saat lagi.'
        );
      }

      setAnalysis(data.analysis);
    } catch (err: any) {
      const rawMessage = String(err?.message || '').trim();
      const isNetworkOrCors =
        !rawMessage ||
        /failed to fetch|networkerror|load failed|fetch/i.test(rawMessage);
      setErrorMessage(
        isNetworkOrCors
          ? 'Gagal terhubung ke layanan Analisis AI (Supabase Edge Function). Pastikan workflow "Deploy Supabase Edge Functions" sudah berjalan hijau dan secret GEMINI_API_KEY atau GROQ_API_KEY sudah dipasang di Supabase.'
          : rawMessage
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mt-5 rounded-2xl border border-neutral-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 shadow-2xs">
      {/* Clean Single-Row Editorial Header: Title + 1 Action Button (Zero Pills, Zero Model Dropdown, Zero Slop) */}
      <div className="flex items-center justify-between gap-3 flex-wrap pb-4 border-b border-neutral-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 flex items-center justify-center text-[#0284C7] dark:text-sky-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-extrabold text-[#141414] dark:text-white tracking-tight">
            Analisis Data &amp; Rekomendasi Kebijakan
          </h3>
        </div>

        <button
          type="button"
          onClick={handleRunAnalysis}
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
        >
          {isLoading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Menganalisis...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{analysis ? 'Perbarui Analisis' : 'Analisis AI'}</span>
            </>
          )}
        </button>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="mt-4 space-y-3 animate-pulse" aria-busy="true">
          <div className="h-16 rounded-xl bg-neutral-100 dark:bg-slate-800/80" />
          <div className="h-24 rounded-xl bg-neutral-100 dark:bg-slate-800/80" />
          <div className="h-24 rounded-xl bg-neutral-100 dark:bg-slate-800/80" />
          <div className="h-32 rounded-xl bg-neutral-100 dark:bg-slate-800/80" />
        </div>
      )}

      {/* Honest Error State */}
      {!isLoading && errorMessage && (
        <div className="mt-4 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={handleRunAnalysis}
            className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Compact Prompt Before First Run */}
      {!isLoading && !errorMessage && !analysis && (
        <div className="mt-4 p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-900/70 border border-neutral-200/80 dark:border-slate-800 text-xs text-neutral-600 dark:text-slate-300 leading-relaxed">
          Klik <strong className="text-[#141414] dark:text-white">Analisis AI</strong> untuk membedah fakta data, membandingkan posisi Kapuas Hulu terhadap Kalimantan Barat dan Nasional, serta menyusun rekomendasi kebijakan Pemda yang realistis.
        </div>
      )}

      {/* Analysis Result: Editorial Summary + Spacious 1-Column x 3-Row Stacked Layout */}
      {!isLoading && analysis && (
        <div className="mt-4 space-y-4">
          {/* Executive Summary Block */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/80 dark:border-slate-800 border-l-[3px] border-l-[#0284C7] space-y-1.5">
            <div className="text-sm font-extrabold text-[#141414] dark:text-white leading-snug">
              {analysis.headline}
            </div>
            {analysis.executiveSummaryParagraph && (
              <p className="text-xs sm:text-[13px] text-neutral-700 dark:text-slate-300 leading-relaxed">
                {analysis.executiveSummaryParagraph}
              </p>
            )}
          </div>

          {/* 1-Column x 3-Row Spacious Stacked Boxes */}
          <div className="space-y-4">
            {/* Row 1: Pembacaan Fakta & Komparasi Wilayah */}
            <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-neutral-200/90 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#0284C7] dark:text-sky-400 uppercase tracking-wider">
                <Compass className="w-4 h-4 shrink-0" />
                <span>1. Pembacaan Fakta &amp; Komparasi Wilayah</span>
              </div>
              <p className="text-[13px] sm:text-sm text-neutral-800 dark:text-slate-200 leading-relaxed">
                {analysis.roslingFactfulness}
              </p>
            </section>

            {/* Row 2: Penjelasan Sederhana (Bahasa Awam) */}
            <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-neutral-200/90 dark:border-slate-800 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>2. Penjelasan Sederhana (Bahasa Awam)</span>
              </div>
              <p className="text-[13px] sm:text-sm text-neutral-800 dark:text-slate-200 leading-relaxed">
                {analysis.feynmanAnalogy}
              </p>
            </section>

            {/* Row 3: Rekomendasi Kebijakan Pemda */}
            <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0F172A] border border-neutral-200/90 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                <Target className="w-4 h-4 shrink-0" />
                <span>3. Rekomendasi Kebijakan Pemda</span>
              </div>

              <div className="space-y-3">
                {analysis.mckinseyRecommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 space-y-1.5"
                  >
                    <div className="text-xs sm:text-[13px] font-extrabold text-[#141414] dark:text-white">
                      {idx + 1}. {rec.title}
                    </div>
                    <p className="text-xs sm:text-[13px] text-neutral-700 dark:text-slate-300 leading-relaxed">
                      {rec.action}
                    </p>
                    {rec.impactTarget && (
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 pt-0.5">
                        Sasaran Dampak: {rec.impactTarget}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Sources Footer (Lampiran 3): Citation Text Above, Full Untruncated Blue Chips on Dedicated New Row Below */}
          <div className="pt-4 border-t border-neutral-200/80 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="flex items-start gap-2 text-neutral-600 dark:text-slate-300 leading-relaxed">
              <BookOpen className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#141414] dark:text-white">
                  Rujukan Data:{' '}
                </span>
                <span>{analysis.referenceCitations.join(' · ')}</span>
              </div>
            </div>

            {analysis.groundingSources && analysis.groundingSources.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {analysis.groundingSources.slice(0, 3).map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 border border-sky-200/80 dark:border-sky-800 text-[11px] font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/70 transition-colors"
                  >
                    <span>{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
