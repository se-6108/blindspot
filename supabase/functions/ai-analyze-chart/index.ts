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
    const directionSemantics: 'higher_is_better' | 'lower_is_better' | 'neutral' =
      body?.directionSemantics === 'lower_is_better'
        ? 'lower_is_better'
        : body?.directionSemantics === 'neutral'
        ? 'neutral'
        : 'higher_is_better';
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

    const currentDateLabel = new Date().toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });

    const systemPrompt = `Anda adalah jurnalis data investigatif dan analis kebijakan publik daerah yang tajam untuk platform BLINDSPOT Kabupaten Kapuas Hulu (Kalimantan Barat). Waktu sekarang: ${currentDateLabel}.
Misi Anda: mengubah angka statistik menjadi bacaan yang MENGGUGAH, TAJAM, TIDAK MONOTON, BERBASIS FAKTA EMPIRIS, dan SANGAT TERASA DI KEHIDUPAN NYATA MASYARAKAT Kapuas Hulu dan Kalimantan Barat.

ATURAN KETAT YANG WAJIB DIPATUHI:
1. DILARANG KERAS menyebut nama tokoh, firma konsultan, atau merek kerangka kerja apa pun (JANGAN pernah menulis nama Hans Rosling, Factfulness, Richard Feynman, Feynman, atau McKinsey). Terapkan ketajaman pembongkaran mitos berbasis fakta, bahasa membumi yang terasa langsung di dapur/pasar warga, dan rekomendasi kebijakan tajam secara natural.
2. DILARANG menggunakan tanda em-dash (\u2014). Gunakan koma, titik dua, atau tanda hubung pendek biasa.
3. TAJAM, BUKAN MONOTON (ANTI-KLISÉ):
   - JANGAN memulai dengan kalimat generik birokratis seperti "Data menunjukkan peningkatan...", "Berdasarkan grafik di atas...", atau "Pemerintah daerah perlu meningkatkan...".
   - Langsung sorot paradoks, celah mengejutkan, pergeseran pra-COVID (<=2019) vs pandemi/pasca-COVID (>=2020) jika rentang tahun mencakup periode tersebut, atau divergensi antarwilayah/antarindikator (misalnya ketika dua indikator bergerak berlawanan atau melambat di saat provinsi lain melaju).
   - WAJIB membandingkan posisi Kabupaten Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat (seperti Sintang, Melawi, Sanggau, Sekadau, Sambas, Ketapang, Singkawang, atau Pontianak sesuai data), angka rata-rata Provinsi Kalimantan Barat, serta angka Nasional secara proporsional.
4. SANGAT TERASA DI MASYARAKAT (RELATE DENGAN REALITAS WARGA):
   - Terjemahkan angka ke realitas harian warga Kapuas Hulu yang konkret: harga beras, ikan, dan kebutuhan pokok di Pasar Putussibau; biaya angkut jalur darat Lintas Selatan maupun perairan Sungai Kapuas saat musim surut/banjir; nasib pendapatan petani karet, pekebun sawit rakyat, dan nelayan Danau Sentarum; dinamika lintas batas PLBN Badau-Lubok Antu; ongkos berobat/sekolah di kecamatan hulu dan perairan (Semitau, Jongkong, Selimbau, Silat Hilir, Embaloh, Bunut Hilir); atau serapan kerja lulusan SMA/SMK lokal. Jangan keliru menyebut ibu kota kabupaten lain (seperti Nanga Pinoh yang berada di Kabupaten Melawi).
5. KAITKAN DENGAN FENOMENA & BERITA TERKINI (BUKAN BERITA KEDALUWARSA):
   - Gunakan konteks berita dan fenomena aktual 2025-2026 dari daftar berita terkini yang diberikan atau hasil pencarian web terbaru (sebutkan konteks media & bulan/tahun secara wajar di analisis/sitasi bila relevan, misalnya dinamika efisiensi fiskal daerah 2025-2026, fluktuasi harga pangan/komoditas karet-sawit Kalbar terbaru, program Makan Bergizi Gratis/Koperasi Desa, konektivitas jalan Lintas Selatan & perbatasan, atau daya beli kelas menengah/pekerja informal terkini).
   - DILARANG merujuk berita lama/kedaluwarsa (tahun 2020-2023) seolah-olah baru terjadi hari ini.
6. KEBIJAKAN REKOMENDASI VARIATIF & SPESIFIK DOMAIN (ANTI-TEMPLATE):
   - Buat 3 rekomendasi kebijakan Pemda Kabupaten yang BENAR-BENAR BERBEDA sudut intervensinya dan melekat langsung pada akar masalah indikator yang sedang dibahas (BUKAN pola copy-paste yang sama di setiap indikator).
   - Pilih 3 tuas yang paling relevan dengan indikator ini dari ragam instrumen kewenangan APBD Kabupaten: (a) stabilisasi pasok & logistik pangan/TPID & cold-chain ikan air tawar, (b) hilirisasi & tata niaga komoditas lokal (karet, sawit rakyat, madu hutan, tenun, ekowisata Danau Sentarum/Betung Kerihun), (c) perbaikan konektivitas kabupaten & dermaga sungai, (d) layanan kesehatan/pendidikan jemput bola wilayah perairan & insentif nakes/guru pedalaman, (e) link-and-match vokasi lokal, koperasi/BUMDes & perizinan UMKM cepat, (f) efisiensi belanja APBD/PAD & tata kelola perdagangan perbatasan PLBN Badau. Sebutkan OPD spesifik pelaksana (misal Dinkes PP & KB, Disperindagkop UKM, Dinas Pertanian & Pangan, Disnakertrans, Disdikbud, Dinas PUPR, Dinsos P3A, Bappeda) dan lokasi/sasaran nyata.
   - DILARANG mengusulkan megaproyek tidak realistis di luar kewenangan kabupaten (kereta api, MRT, bandara internasional, jalan tol lintas pulau).
7. ATURAN AKURAT & ANTI-REPETISI DTSEN (WAJIB DIPATUHI):
   - Fakta resmi DTSEN (Data Tunggal Sosial dan Ekonomi Nasional, Inpres No. 4 Tahun 2025): DTSEN adalah basis data tunggal hasil integrasi Regsosek (BPS), DTKS (Kemensos), dan P3KE (Kemenko PMK) yang dipadankan dengan NIK/KK Dukcapil dan diperbarui berkala. Isinya mencakup identitas individu & keluarga, kondisi perumahan/sanitasi/aset, pendidikan, pekerjaan, status kepesertaan bansos, serta pemeringkatan kesejahteraan rumah tangga ke dalam Desil 1-10 melalui metode Proxy Means Test (PMT) BPS.
   - DILARANG KERAS menyebut atau menyeret DTSEN untuk indikator ekonomi makro/sektoral yang tidak berkaitan langsung dengan penargetan rumah tangga rentan (seperti Pertumbuhan Ekonomi/PDRB, Inflasi, Nilai Tukar Petani, Produksi Komoditas, Perdagangan, atau Infrastruktur).
   - Bahkan pada indikator kemiskinan/sosial (P0, P1, P2, Garis Kemiskinan, bansos, layanan dasar kelompok rentan), DTSEN TIDAK WAJIB selalu muncul; hanya boleh disebut MAKSIMAL 1 KALI dan HARUS menyebut mekanisme variabel spesifiknya (misal pemadanan keluarga Desil 1-4 untuk menekan exclusion error atau graduasi bansos produktif), DILARANG menempelkan frasa klise "berbasis DTSEN" secara berulang atau asal-asalan.
8. REFERENSI METODOLOGI: Pastikan definisi indikator selaras dengan Metadata Indikator resmi SIRUSA BPS (https://sirusa.web.bps.go.id/metadata/).
9. Kembalikan HANYA objek JSON valid berbahasa Indonesia tanpa markdown di luar JSON.`;

    const userPrompt = `KONTEKS GRAFIK YANG SEDANG DIANALISIS:
- Tipe Visualisasi: ${contextType}
- Judul Grafik / Indikator: ${title}
- Subjudul / Konteks: ${subtitle}
- Satuan: ${unit}
- Arah Interpretasi Kinerja: ${
      directionSemantics === 'lower_is_better'
        ? 'Semakin RENDAH angka ini semakin BAIK (contoh: kemiskinan, pengangguran, ketimpangan, inflasi)'
        : directionSemantics === 'neutral'
        ? 'NETRAL / angka referensi kontekstual (kenaikan atau penurunan tidak otomatis berarti baik atau buruk, contoh: Garis Kemiskinan, Jumlah Penduduk, Kepadatan Penduduk, Upah Minimum, Rasio Jenis Kelamin)'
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
  "headline": "Satu kalimat temuan investigatif yang tajam, spesifik angka/arah, mematahkan anggapan umum, dan langsung mencuri perhatian (maksimal 22 kata, tanpa nama tokoh/konsultan)",
  "executiveSummaryParagraph": "Satu paragraf tajam (2-3 kalimat) yang merangkum inti capaian terbaru, titik balik/dampak pra- vs pasca-COVID (bila ada di seri tahun), dan perbandingan posisi Kapuas Hulu secara presisi.",
  "roslingFactfulness": "Pembacaan fakta empiris yang tajam dan membongkar mitos/celah tersembunyi dari tren data, WAJIB membandingkan posisi Kabupaten Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat, rata-rata Provinsi Kalimantan Barat, dan angka Nasional, serta mengaitkannya dengan fenomena ekonomi/sosial terkini (2025-2026) yang relevan.",
  "feynmanAnalogy": "Penjelasan yang hangat, hidup, dan sangat terasa di kehidupan sehari-hari warga Kapuas Hulu (bahasa sehari-hari tanpa istilah statistik rumit; gambarkan dampak langsung angka ini ke dompet keluarga, harga belanja di pasar Putussibau, ongkos angkut sungai/jalan, penghasilan petani/nelayan/pekerja, atau akses layanan warga sehari-hari).",
  "mckinseyRecommendations": [
    {
      "title": "Judul Terobosan Kebijakan 1 (Spesifik Domain Indikator, Bukan Klise)",
      "action": "Langkah operasional konkret OPD Kabupaten Kapuas Hulu beserta mekanisme pelaksanaan, kecamatan/koridor sasaran nyata, dan alasan mengapa langkah ini menjawab akar masalah tren terbaru.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Terobosan Kebijakan 2 (Tuas Berbeda: Misal Rantai Pasok / Pasar / Layanan / Fiskal)",
      "action": "Langkah operasional kedua dengan pendekatan berbeda yang memanfaatkan karakter geografis perairan, perbatasan Badau, atau komoditas unggulan Kapuas Hulu.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Terobosan Kebijakan 3 (Penguatan Struktural / Kolaborasi Kecamatan-Desa-Swasta)",
      "action": "Langkah operasional ketiga yang inovatif, realistis dalam APBD Kabupaten, dan relevan dengan dinamika kebijakan 2025-2026 (ingat: JANGAN menyebut DTSEN jika indikator bukan soal kemiskinan/bansos rumah tangga).",
      "impactTarget": "Sasaran dampak terukur dalam 1-3 tahun anggaran"
    }
  ],
  "referenceCitations": [
    "Nama publikasi resmi BPS Kabupaten Kapuas Hulu / Provinsi Kalimantan Barat / SIRUSA Metadata yang relevan",
    "Judul & media berita terkini (2025-2026) yang benar-benar relevan dari konteks berita/pencarian (bukan berita kedaluwarsa)",
    "Publikasi BPS RI atau laporan kebijakan terkini yang relevan"
  ]
}`;

    const newsTopicQuery = `${title} ${subtitle}`.trim();

    const { parsed, groundingSources } = await runSmartAiCascade(
      systemPrompt,
      userPrompt,
      (obj) => Boolean(obj && (obj.headline || obj.roslingFactfulness)),
      0.55,
      {
        enableWebSearch: true,
        newsTopicQuery,
      }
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
          .slice(0, 4)
      : [officialNotes || 'Publikasi Resmi Badan Pusat Statistik (BPS)'];

    // Prioritize up to 3 fresh grounded news/web sources + 2 official BPS sources (max 5 clickable links)
    const freshWebSources = groundingSources.slice(0, 3);
    const officialBackfill = DEFAULT_OFFICIAL_SOURCES.filter(
      (def) => !freshWebSources.some((g) => g.url === def.url)
    );
    const mergedSources: GroundingSourceLink[] = [
      ...freshWebSources,
      ...officialBackfill,
    ].slice(0, 5);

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
    const errMsg = err instanceof Error ? err.message : '';
    const isMissingKey = errMsg === 'NO_AI_KEY_CONFIGURED';
    const isQuotaHit = errMsg.includes('HTTP_429');
    return jsonResponse(
      {
        success: false,
        error: isMissingKey
          ? 'API Key AI belum dipasang di Supabase. Buka Supabase Dashboard -> Edge Functions -> Secrets, lalu tambahkan NVIDIA_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY, atau GROQ_API_KEY.'
          : isQuotaHit
          ? 'Kuota sementara (RPM/TPD) seluruh model AI yang terpasang sedang tercapai. Tambah cadangan NVIDIA_API_KEY / CEREBRAS_API_KEY / OPENROUTER_API_KEY di Supabase Secrets agar otomatis lanjut tanpa jeda, atau tunggu 1 menit lalu coba lagi.'
          : 'Layanan analisis AI sedang sibuk atau API key AI tidak valid/habis kuota di Supabase Secrets. Silakan periksa dan coba lagi.',
      },
      503,
      corsHeaders
    );
  }
});
