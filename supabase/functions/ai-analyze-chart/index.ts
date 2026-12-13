import {
  clampString,
  DEFAULT_OFFICIAL_SOURCES,
  GroundingSourceLink,
  runSmartAiCascade,
  sanitizeEditorialCopy,
} from '../_shared/aiCascade.ts';
import { handleCorsPreflight, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  const { response: preflight, headers: corsHeaders, originAllowed } = handleCorsPreflight(req, {
    allowPublicWildcard: true,
  });
  if (preflight) return preflight;

  if (!originAllowed) {
    return jsonResponse({ success: false, error: 'Origin tidak diizinkan.' }, 403, corsHeaders);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method tidak diizinkan.' }, 405, corsHeaders);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const contextType = clampString(body?.contextType, 64) || 'indicator_detail';
    const title = clampString(body?.title, 220);
    const subtitle = clampString(body?.subtitle, 220);
    const unit = clampString(body?.unit, 80);
    const directionSemantics =
      body?.directionSemantics === 'lower_is_better' ? 'lower_is_better' : 'higher_is_better';
    const seriesSummary = clampString(body?.seriesSummary, 1800);
    const selectedYear = clampString(body?.selectedYear, 32);
    const correlationValue =
      typeof body?.correlationValue === 'number' && !Number.isNaN(body.correlationValue)
        ? body.correlationValue
        : null;
    const regionsSummary = clampString(body?.regionsSummary, 2800);
    const officialNotes = clampString(body?.officialNotes, 400);

    if (!title) {
      return jsonResponse(
        { success: false, error: 'Judul indikator tidak boleh kosong.' },
        400,
        corsHeaders
      );
    }

    const systemPrompt = `Anda adalah analis kebijakan publik daerah dan jurnalis data senior untuk platform BLINDSPOT Kabupaten Kapuas Hulu (Kalimantan Barat).
Gaya penulisan Anda tajam, empiris, membumi, dan terstruktur layaknya laporan jurnalisme data kelas dunia dan nota kebijakan pemerintah daerah.

ATURAN KETAT YANG WAJIB DIPATUHI:
1. DILARANG KERAS menyebut nama tokoh, firma konsultan, atau merek kerangka kerja apa pun (JANGAN pernah menulis nama Hans Rosling, Factfulness, Richard Feynman, Feynman, atau McKinsey). Terapkan ketajaman analisis empiris, penjelasan super sederhana untuk orang awam (bahasa sehari-hari tanpa istilah statistik rumit), dan rekomendasi kebijakan terstruktur secara natural tanpa menyebut namanya.
2. DILARANG menggunakan tanda em-dash (\u2014). Gunakan koma, titik dua, atau tanda hubung pendek biasa.
3. WAJIB menyertakan perbandingan konkret Kabupaten Kapuas Hulu terhadap kabupaten/kota lain di Kalimantan Barat (seperti Sintang, Melawi, Sanggau, Sekadau, Sambas, Ketapang, atau Pontianak sesuai data), angka rata-rata Provinsi Kalimantan Barat, serta angka Nasional.
4. SEMUA rekomendasi kebijakan WAJIB realistis, dapat langsung dieksekusi oleh Pemda Kabupaten (Bupati, Bappeda, Dinas terkait, Camat, dan Kepala Desa) di Kalimantan dalam kerangka kewenangan dan kapasitas APBD kabupaten. Untuk Kabupaten Kapuas Hulu, gunakan konteks wilayah lokal yang tepat seperti Putussibau, perbatasan Badau, kawasan Danau Sentarum, Semitau, Jongkong, Selimbau, Silat Hilir, atau Embaloh (jangan keliru menyebut ibu kota kabupaten lain seperti Nanga Pinoh yang berada di Kabupaten Melawi).
5. KEBIJAKAN BASIS DATA SOSIAL EKONOMI TERKINI (WAJIB DIPATUHI): Indonesia saat ini sudah menggunakan DTSEN (Data Tunggal Sosial dan Ekonomi Nasional, sesuai Inpres No. 4 Tahun 2025) sebagai basis data tunggal utama yang mengintegrasikan dan menggantikan DTKS, Regsosek, dan P3KE. Setiap rekomendasi terkait pemutakhiran data sasaran, ketenagakerjaan, kemiskinan, atau bansos WAJIB merujuk DTSEN sebagai basis utama (jangan menjadikan DTKS/Regsosek sebagai basis utama; DTKS hanya boleh disinggung seperlunya sebagai data historis dalam proses transisi pemadanan ke DTSEN).
6. REFERENSI KONSEP & METODOLOGI: Pastikan pemahaman konsep dan definisi indikator selaras dengan Metadata Indikator resmi SIRUSA BPS (https://sirusa.web.bps.go.id/metadata/).
7. DILARANG KERAS mengusulkan megaproyek tidak realistis atau di luar kewenangan Pemda kabupaten di Kalimantan (seperti membangun kereta api, MRT, bandara internasional, jalan tol lintas pulau, atau proyek strategis nasional raksasa).
8. Kembalikan HANYA objek JSON valid berbahasa Indonesia tanpa markdown di luar JSON.`;

    const userPrompt = `KONTEKS GRAFIK YANG SEDANG DIANALISIS:
- Tipe Visualisasi: ${contextType}
- Judul Grafik / Indikator: ${title}
- Subjudul / Konteks: ${subtitle}
- Satuan: ${unit}
- Arah Interpretasi Kinerja: ${
      directionSemantics === 'lower_is_better'
        ? 'Semakin RENDAH angka ini semakin BAIK (contoh: kemiskinan, pengangguran, ketimpangan, inflasi)'
        : 'Semakin TINGGI angka ini semakin BAIK (contoh: pertumbuhan ekonomi, IPM, UHH, HLS, PDRB, daya beli)'
    }
- Tahun Sorotan: ${selectedYear || 'Terbaru'}
${correlationValue !== null ? `- Koefisien Korelasi Pearson (r): ${correlationValue}` : ''}
- Ringkasan Data Deret Waktu: ${seriesSummary}
${
  regionsSummary
    ? `- Data Perbandingan Wilayah (Kabupaten/Kota se-Kalimantan Barat, Provinsi Kalbar & Nasional): ${regionsSummary}`
    : '- Data Perbandingan Wilayah: Posisikan capaian Kabupaten Kapuas Hulu terhadap karakteristik kabupaten tetangga di Kalimantan Barat (koridor timur/perbatasan seperti Sintang, Melawi, Sanggau), rata-rata Provinsi Kalimantan Barat, dan rata-rata Nasional.'
}
- Sumber Resmi: ${officialNotes}

Kembalikan HANYA objek JSON valid dengan struktur persis berikut:
{
  "headline": "Satu kalimat simpulan eksekutif tajam (maksimal 22 kata, tanpa nama tokoh/konsultan)",
  "executiveSummaryParagraph": "Satu paragraf ringkas (2-3 kalimat) yang merangkum capaian terbaru, arah perubahan historis, dan posisi Kapuas Hulu secara presisi.",
  "roslingFactfulness": "Pembacaan fakta empiris yang membedah tren nyata dan WAJIB membandingkan posisi Kabupaten Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat, rata-rata Provinsi Kalimantan Barat, dan angka Nasional secara proporsional.",
  "feynmanAnalogy": "Penjelasan super sederhana dengan bahasa sehari-hari untuk orang awam (seperti menjelaskan langsung ke warga umum atau anak sekolah agar langsung paham apa arti angka dan tren ini bagi kehidupan mereka sehari-hari, tanpa istilah statistik yang rumit; TIDAK harus dipaksakan memakai analogi atau perumpamaan, cukup lugas, hangat, dan langsung mengena).",
  "mckinseyRecommendations": [
    {
      "title": "Judul Program Aksi Pemda 1 (Realistis & Siap Dilaksanakan OPD Kabupaten)",
      "action": "Langkah operasional konkret yang dapat langsung dijalankan OPD Kabupaten Kapuas Hulu dalam APBD kabupaten beserta lokasi/sasaran spesifiknya.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Program Aksi Pemda 2 (Penguatan Layanan Dasar / Ekonomi Lokal)",
      "action": "Langkah operasional konkret kedua yang realistis untuk karakter geografis perairan, perbatasan, dan perdesaan Kalimantan Barat.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Program Aksi Pemda 3 (Tata Kelola Data & Mitigasi Jangka Menengah)",
      "action": "Langkah operasional konkret ketiga yang dapat dieksekusi Pemda bersama kecamatan/desa berbasis DTSEN tanpa bergantung pada megaproyek nasional.",
      "impactTarget": "Sasaran dampak terukur dalam 1-3 tahun anggaran"
    }
  ],
  "referenceCitations": [
    "Nama publikasi resmi BPS Kabupaten Kapuas Hulu / Provinsi Kalimantan Barat yang relevan",
    "Nama publikasi resmi BPS RI / SIRUSA Metadata yang relevan"
  ]
}`;

    const { parsed, groundingSources } = await runSmartAiCascade(
      systemPrompt,
      userPrompt,
      (obj) => Boolean(obj && (obj.headline || obj.roslingFactfulness)),
      0.3
    );

    const recommendations = Array.isArray(parsed.mckinseyRecommendations)
      ? parsed.mckinseyRecommendations.slice(0, 3).map((rec: any) => ({
          title: sanitizeEditorialCopy(rec?.title, 'Program Prioritas Pemda'),
          action: sanitizeEditorialCopy(rec?.action, ''),
          impactTarget: sanitizeEditorialCopy(rec?.impactTarget, ''),
        }))
      : [];

    const citations = Array.isArray(parsed.referenceCitations)
      ? parsed.referenceCitations
          .map((c: unknown) => sanitizeEditorialCopy(c))
          .filter(Boolean)
          .slice(0, 3)
      : [officialNotes || 'Publikasi Resmi Badan Pusat Statistik (BPS)'];

    const mergedSources: GroundingSourceLink[] =
      groundingSources.length >= 3
        ? groundingSources.slice(0, 3)
        : [
            ...groundingSources,
            ...DEFAULT_OFFICIAL_SOURCES.filter(
              (def) => !groundingSources.some((g) => g.url === def.url)
            ),
          ].slice(0, 3);

    return jsonResponse(
      {
        success: true,
        analysis: {
          headline: sanitizeEditorialCopy(
            parsed.headline,
            `Analisis ${title} (${selectedYear || 'Terbaru'})`
          ),
          executiveSummaryParagraph: sanitizeEditorialCopy(
            parsed.executiveSummaryParagraph,
            ''
          ),
          roslingFactfulness: sanitizeEditorialCopy(parsed.roslingFactfulness, ''),
          feynmanAnalogy: sanitizeEditorialCopy(parsed.feynmanAnalogy, ''),
          mckinseyRecommendations: recommendations,
          referenceCitations: citations,
          groundingSources: mergedSources,
          generatedAt: new Date().toISOString(),
        },
      },
      200,
      corsHeaders
    );
  } catch (err) {
    console.error('Error in ai-analyze-chart:', err);
    const isMissingKey =
      err instanceof Error && err.message === 'NO_AI_KEY_CONFIGURED';
    return jsonResponse(
      {
        success: false,
        error: isMissingKey
          ? 'API Key AI belum dipasang di Supabase. Buka Supabase Dashboard -> Edge Functions -> Secrets, lalu tambahkan GEMINI_API_KEY atau GROQ_API_KEY.'
          : 'Layanan analisis AI sedang sibuk atau API key AI tidak valid/habis kuota di Supabase Secrets. Silakan periksa dan coba lagi.',
      },
      503,
      corsHeaders
    );
  }
});
