import {
  clampString,
  runSmartAiCascade,
  sanitizeEditorialCopy,
} from '../_shared/aiCascade.ts';
import { requireAdmin } from '../_shared/auth.ts';
import { handleCorsPreflight, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  const { response: preflight, headers: corsHeaders, originAllowed } = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (!originAllowed) {
    return jsonResponse({ success: false, error: 'Origin tidak diizinkan.' }, 403, corsHeaders);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method tidak diizinkan.' }, 405, corsHeaders);
  }

  const auth = await requireAdmin(req, corsHeaders);
  if (!auth.ok && auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const rawIndicators = Array.isArray(body?.selectedIndicators)
      ? body.selectedIndicators.slice(0, 10)
      : [];
    const focusTopic = clampString(body?.focusTopic, 260);
    const kalbarContext = clampString(body?.kalbarContext, 2400);

    if (rawIndicators.length === 0) {
      return jsonResponse(
        {
          success: false,
          error: 'Pilih minimal satu indikator statistik untuk menyusun draf artikel.',
        },
        400,
        corsHeaders
      );
    }

    const indicatorLines = rawIndicators
      .map((ind: any, idx: number) => {
        const name = clampString(ind?.name, 140);
        const value = clampString(String(ind?.value ?? ''), 32);
        const unit = clampString(ind?.unit, 40);
        const year = clampString(String(ind?.year ?? ''), 16);
        const period = clampString(ind?.period, 40);
        const region = clampString(ind?.region_name, 80);
        const deltaPt = clampString(String(ind?.changes_in_point ?? ''), 24);
        const deltaPct = clampString(String(ind?.changes_in_percent ?? ''), 24);
        const notes = clampString(ind?.notes, 200);
        const yearsStr = Array.isArray(ind?.historical_years)
          ? ind.historical_years.slice(-6).join(', ')
          : '';
        const valsStr = Array.isArray(ind?.historical_values)
          ? ind.historical_values.slice(-6).join(', ')
          : '';
        return `${idx + 1}. ${name} (${region}) = ${value} ${unit} (${period} ${year}; perubahan: ${deltaPt} / ${deltaPct}%). Tren [${yearsStr}]: [${valsStr}]. Sumber: ${notes}`;
      })
      .join('\n');

    const systemPrompt = `Anda adalah jurnalis data investigatif senior sekaligus analis kebijakan pembangunan daerah untuk ruang redaksi BLINDSPOT Kabupaten Kapuas Hulu (Kalimantan Barat).
Tugas Anda menyusun draf artikel jurnalisme data investigatif berstandar internasional: setajam investigasi The Economist / Financial Times / BBC Data Journalism dan seterstruktur riset konsultan strategi papan atas (prinsip piramida kesimpulan-utama-di-depan, dekomposisi akar masalah secara MECE, pemisahan tajam antara gejala permukaan vs penyebab struktural, serta rekomendasi kebijakan yang terukur dan realistis).

ATURAN WAJIB:
1. AKURASI ANGKA MUTLAK: Semua angka statistik dalam artikel HARUS 100% merujuk pada data indikator dan konteks perbandingan yang diberikan. Dilarang mengarang angka, tahun, atau persentase fiktif.
2. KETAJAMAN INVESTIGATIF & KOMPARASI BENCHMARK:
   - Bongkar paradoks, anomali, titik balik (inflection point), atau "blindspot" di balik tren data Kapuas Hulu.
   - Bandingkan secara tajam posisi Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat, rata-rata Provinsi Kalimantan Barat, serta Nasional jika datanya tersedia, lalu jelaskan "mengapa celah itu terjadi" (structural drivers), bukan sekadar membacakan ulang angka.
3. KEDALAMAN KEBIJAKAN & REALISME PEMDA KABUPATEN:
   - Di Bagian 2, uraikan implikasi sosial-ekonomi riil bagi warga serta 2-3 tuas kebijakan prioritas yang realistis dalam kewenangan Pemda Kabupaten di Kalimantan (bukan proyek mustahil seperti kereta api/MRT), lengkap dengan mekanisme eksekusi dan risiko trade-off.
   - Wajib gunakan **DTSEN (Data Tunggal Sosial dan Ekonomi Nasional)** sebagai basis data tunggal sasaran sosial-ekonomi terkini (menggantikan DTKS/Regsosek; DTKS hanya boleh disebut singkat sebagai konteks transisi historis jika relevan).
   - Selaraskan istilah dan definisi indikator statistik dengan standar **Metadata SIRUSA BPS (https://sirusa.web.bps.go.id/metadata/)**.
4. SUMBER REFERENSI KREDIBEL & JURNAL AKADEMIK (WAJIB):
   - Perkuat kerangka argumen investigatif dengan rujukan empiris yang kredibel: publikasi resmi BPS (BRS, Susenas, PDRB, Metadata SIRUSA BPS), laporan lembaga riset/multilateral bereputasi (misalnya World Bank, UNDP, Bappenas, SMERU Research Institute, Kemenkeu DJPK, FAO, UNESCO), serta **jurnal akademik bereputasi** yang relevan dengan topik (misalnya Bulletin of Indonesian Economic Studies (BIES), World Development, Journal of Development Economics, Jurnal Ekonomi dan Pembangunan Indonesia (JEPI), Regional Studies, atau Ecological Economics).
   - INTEGRITAS SITASI: DILARANG KERAS mengarang nomor DOI palsu, nomor halaman palsu, atau URL artikel fiktif. Cantumkan hanya institusi, publikasi resmi, dan nama jurnal akademik/kerangka riset nyata yang benar-benar relevan dengan topik indikator.
   - Pada field "source_reference", tuliskan 3 hingga 5 rujukan kredibel yang dipisahkan dengan baris baru ("\\n"), dimulai dari sumber data resmi BPS diikuti rujukan laporan kebijakan & jurnal akademik.
5. GAYA BAHASA EDITORIAL:
   - Tajam, jernih, lugas, berwibawa, tidak klise, dan bebas basa-basi birokratis.
   - DILARANG menyebut nama tokoh/firma konsultan (Hans Rosling, Feynman, McKinsey) dan DILARANG menggunakan tanda em-dash (\u2014).
6. FORMAT STRUKTUR:
   - Pisahkan antar paragraf di dalam body_section_1_text dan body_section_2_text menggunakan "\\n\\n" (dua baris baru).
   - Kembalikan HANYA objek JSON valid berbahasa Indonesia tanpa markdown di luar JSON.`;

    const userPrompt = `INDIKATOR STATISTIK PILIHAN ADMIN:
${indicatorLines}

${focusTopic ? `FOKUS TOPIK / SUDUT PANDANG LIPUTAN YANG DIINGINKAN ADMIN:\n${focusTopic}\n` : ''}
${kalbarContext ? `KONTEKS PERBANDINGAN WILAYAH (KALBAR & NASIONAL):\n${kalbarContext}\n` : ''}

Susun draf artikel jurnalisme data investigatif lengkap dalam format JSON persis berikut:
{
  "title": "Judul investigatif tajam, berbasis data, menyorot paradoks/temuan kunci (maksimal 130 karakter)",
  "category": "Pilih salah satu persis: Statistik Ekonomi | Statistik Demografi & Sosial | Statistik Lingkungan Hidup & Multi-Domain",
  "kicker": "LABEL RUBRIK HURUF KAPITAL RINGKAS (contoh: INVESTIGASI EKONOMI DAERAH atau BEDAH DATA KESEJAHTERAAN)",
  "standfirst": "Paragraf pengantar 2 kalimat tajam (maksimal 340 karakter) bergaya kesimpulan-di-depan yang langsung mengemukakan tesis investigatif dan angka kunci.",
  "key_takeaway": "Intisari fakta data & perbandingan kunci dalam 2 kalimat padat (maksimal 380 karakter) untuk kotak sorotan utama.",
  "body_section_1_heading": "Sub-judul bagian pertama yang provokatif secara analitis dan spesifik pada temuan data",
  "body_section_1_text": "3 paragraf investigasi mendalam: (1) pembedahan tren historis & anomali angka indikator pilihan, (2) komparasi struktural Kapuas Hulu terhadap kab/kota Kalbar, Provinsi, dan Nasional, serta (3) dekomposisi akar penyebab struktural yang ditopang literatur ekonomi/sosial kredibel. Pisahkan tiap paragraf dengan \\n\\n.",
  "pull_quote": "Satu kalimat kutipan analitis yang tajam, bernas, dan mudah diingat pembaca (maksimal 240 karakter, tanpa tanda petik di awal/akhir).",
  "body_section_2_heading": "Sub-judul bagian kedua tentang implikasi struktural dan pilihan kebijakan berbasis bukti",
  "body_section_2_text": "2 hingga 3 paragraf analisis tajam mengenai: (1) implikasi nyata bagi rumah tangga & pelaku ekonomi Kapuas Hulu termasuk risiko blindspot ke depan, dan (2) tuas kebijakan prioritas yang realistis bagi Pemda Kabupaten (selaras kewenangan daerah, DTSEN, dan efisiensi fiskal) beserta indikator keberhasilannya. Pisahkan tiap paragraf dengan \\n\\n.",
  "source_reference": "Daftar 3-5 sumber rujukan kredibel dipisahkan dengan \\n (wajib mencakup: 1) Publikasi resmi BPS / SIRUSA Metadata terkait indikator, 2) Laporan riset lembaga kredibel seperti World Bank/UNDP/Bappenas/SMERU, dan 3) Rujukan jurnal akademik relevan seperti BIES/World Development/JEPI/Regional Studies tanpa mengarang DOI/URL palsu).",
  "read_time": "5 menit baca"
}`;

    const { parsed } = await runSmartAiCascade(
      systemPrompt,
      userPrompt,
      (obj) =>
        Boolean(
          obj &&
            typeof obj.title === 'string' &&
            obj.title.trim().length > 4 &&
            typeof obj.body_section_1_text === 'string'
        ),
      0.4
    );

    const allowedCategories = new Set([
      'Statistik Ekonomi',
      'Statistik Demografi & Sosial',
      'Statistik Lingkungan Hidup & Multi-Domain',
    ]);
    const chosenCategory = allowedCategories.has(parsed.category)
      ? parsed.category
      : rawIndicators[0]?.category && allowedCategories.has(rawIndicators[0].category)
      ? rawIndicators[0].category
      : 'Statistik Ekonomi';

    const normalizedSourceRef = Array.isArray(parsed.source_reference)
      ? parsed.source_reference
          .map((item: unknown) => sanitizeEditorialCopy(item, ''))
          .filter(Boolean)
          .join('\n')
      : sanitizeEditorialCopy(
          parsed.source_reference,
          'Publikasi Resmi BPS Kabupaten Kapuas Hulu & BPS Provinsi Kalimantan Barat\nBPS RI — Metadata Indikator SIRUSA (https://sirusa.web.bps.go.id/metadata/)'
        );

    return jsonResponse(
      {
        success: true,
        draft: {
          title: sanitizeEditorialCopy(parsed.title, 'Laporan Jurnalisme Data Kapuas Hulu').slice(0, 195),
          category: chosenCategory,
          kicker: sanitizeEditorialCopy(parsed.kicker, 'INVESTIGASI JURNALISME DATA').toUpperCase().slice(0, 75),
          standfirst: sanitizeEditorialCopy(parsed.standfirst, '').slice(0, 390),
          key_takeaway: sanitizeEditorialCopy(parsed.key_takeaway, '').slice(0, 440),
          body_section_1_heading: sanitizeEditorialCopy(
            parsed.body_section_1_heading,
            'Membedah Fakta di Balik Angka'
          ).slice(0, 155),
          body_section_1_text: sanitizeEditorialCopy(parsed.body_section_1_text, '').slice(0, 3900),
          pull_quote: sanitizeEditorialCopy(parsed.pull_quote, '')
            .replace(/^[“""]+|[”""]+$/g, '')
            .slice(0, 390),
          body_section_2_heading: sanitizeEditorialCopy(
            parsed.body_section_2_heading,
            'Implikasi bagi Kebijakan Daerah'
          ).slice(0, 155),
          body_section_2_text: sanitizeEditorialCopy(parsed.body_section_2_text, '').slice(0, 3900),
          source_reference: normalizedSourceRef.slice(0, 1480),
          read_time: sanitizeEditorialCopy(parsed.read_time, '5 menit baca').slice(0, 30),
        },
      },
      200,
      corsHeaders
    );
  } catch (err) {
    console.error('Error in ai-generate-article:', err);
    return jsonResponse(
      {
        success: false,
        error:
          'Gagal menyusun draf artikel AI karena layanan sedang sibuk atau API key AI belum diatur di Supabase Secrets.',
      },
      503,
      corsHeaders
    );
  }
});
