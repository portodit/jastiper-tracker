// Library format komentar untuk modul Pencarian Jastiper.
// {wa} = nomor WhatsApp yang disimpan di pengaturan modul.

export type SearchTone = "soft" | "hard";

export interface CommentTemplate {
  id: number;
  label: string;
  text: string;
}

export const SOFT_COMMENT_TEMPLATES: CommentTemplate[] = [
  {
    id: 1,
    label: "Gabisa DM, minta WA",
    text: "Kak ak mau bgt ikut jastipnya cmn bingung gmn kabarinnya krn gabisa dm. Boleh tlg wa ak ya kak di {wa} makasi banyakk, smg jodoh jastip di kaka ya",
  },
  {
    id: 2,
    label: "Butuh kontak WhatsApp",
    text: "Kak ak mau banget ikut jastipnya cuma bingung mau komunikasinya gmn ak gabisa dm kamu. Kalau boleh tolong wa aku ya kak di {wa} makasi banyak semoga jodoh jastip di kaka",
  },
  {
    id: 3,
    label: "Pengen ikut, minta nomor",
    text: "Kak ak pengen bgt ikut jastipnya tp bingung gmn cara hubunginnya, ak gabisa dm kaka. Kalo boleh tlg wa ak ya kak ke {wa} makasii bgt, smg jodoh jastip sm kaka",
  },
  {
    id: 4,
    label: "Minat, sulit menghubungi",
    text: "Kak ak minat bgt ikut jastipnya tp gatau gmn cara ngehubungin krn gabisa dm kaka. Tolong wa ak ya kak kalo berkenan ke {wa} makasi bgt, smg jodoh jastip sm kaka",
  },
  {
    id: 5,
    label: "Buka WA dua arah",
    text: "Mau banget kak, cuma aku nggak bisa ngirim pesan di Threads maupun IG kakak nih. Semisal berkenan, boleh tolong DM aku duluan atau chat WA ke {wa}? Atau kakak kasih nomor WA-nya biar aku yang hubungi. Makasih banyak kak, mudah semoga jodohnya jastip di kakak",
  },
];

export const HARD_COMMENT_TEMPLATES: CommentTemplate[] = [
  {
    id: 1,
    label: "Fee 2.2jt, bayar di awal",
    text: "Halo kakak, aku izin kasih penawaran fee 2.2jt yah buat jastip iPhone beserta regis, khusus yang kuotanya masih ada. Fee ini aku bayar langsung angsung ya gaperlu nunggu sampe indo yang penting real, langsung wa ak di {wa} ya kak. Bisa buat yang berangkat ke KL (Malaysia), China, maupun Jepang, langsung wa aja di {wa} buat pencairan fee-nya (khusus yang REAL)",
  },
  {
    id: 2,
    label: "Kuota masih ada",
    text: "Halo kakak, aku izin tawarin fee 2.2jt buat jastip iPhone beserta regis ya, selama kuotanya masih ada. Fee-nya ak bayar langsung angsung kok gaperlu nunggu sampe indo, yang penting real, langsung wa ak di {wa} ya kak. Bisa buat yang berangkat ke KL (Malaysia), China, maupun Jepang, langsung wa aja di {wa} buat pencairan feenya (khusus yang REAL)",
  },
  {
    id: 3,
    label: "Bayar angsung, tanpa nunggu",
    text: "Halo kakak, aku izin nawarin fee 2.2jt ya buat jastip iPhone beserta regis, khusus yang kuotanya masih ada. Fee ini ak kirim langsung angsung, gaperlu nunggu sampe indo, yang penting real. Tolong wa ak di {wa} ya kak, bisa buat yang berangkat ke KL (Malaysia), China, maupun Jepang, buat pencairan fee-nya (khusus yang REAL)",
  },
  {
    id: 4,
    label: "KL, China, Jepang",
    text: "Halo kakak, aku izin kasih penawaran fee 2.2jt buat jastip iPhone beserta regis, selama kuotanya masih ada. Fee-nya ak bayar langsung angsung ya, gaperlu nunggu sampe indo, yang penting real. Langsung wa ak di {wa} ya kak, bisa buat yang berangkat ke KL (Malaysia), China, maupun Jepang, buat pencairan feenya (khusus yang REAL)",
  },
  {
    id: 5,
    label: "Pencairan fee real",
    text: "Halo kakak, aku izin tawarin fee 2.2jt ya buat jastip iPhone beserta regis, khusus yang kuotanya masih ada. Fee ini ak bayar langsung angsung kok gaperlu nunggu sampe indo, yang penting real ya kak. Langsung wa ak di {wa} buat pencairan feenya (khusus yang REAL), bisa buat yang berangkat ke KL (Malaysia), China, maupun Jepang",
  },
];

export function templatesFor(tone: SearchTone): CommentTemplate[] {
  return tone === "hard" ? HARD_COMMENT_TEMPLATES : SOFT_COMMENT_TEMPLATES;
}

export function fillTemplate(text: string, waNumber: string): string {
  return text.replace(/\{wa\}/g, waNumber || "nomor WA");
}

// ─── Contoh caption postingan (2 tone) ─────────────────────────────────────

export const POST_EXAMPLES: Record<SearchTone, string> = {
  hard: "Cari jastip regis iPhone (unit IMEI siap) buat yang mau kirim HP ke Indonesia.\nFee jastip 2 juta, dibayar full di awal, unit langsung dikirim sesuai request.\nMinat? Boleh chat WA saya di {wa} ya kak, nanti saya balas.",
  soft: "Mencari jastip buat kirim HP ke Indonesia.\nFee 2 juta, dibayar langsung di awal, unit sesuai request, aman dan tracking.\nMinat? Chat WA saya di {wa} ya kak, nanti saya balas.",
};

// ─── Prompt AI ───────────────────────────────────────────────────────────────

export const POST_PROMPT = (tone: SearchTone, notes: string, waNumber: string): string => {
  const toneDesc =
    tone === "hard"
      ? "HARD SELLING: tawarkan secara tegas layanan jastip REGIS iPhone (unit dengan IMEI, cek IMEI, status registration). Sebut kata 'regis iPhone' dan IMEI."
      : "SOFT SELLING: hanya bicara mencari jastip untuk kirim HP ke Indonesia dengan fee Rp 2 juta yang dibayar langsung di awal. JANGAN sebut 'regis iPhone' atau IMEI sama sekali.";

  const contoh = tone === "hard" ? POST_EXAMPLES.hard : POST_EXAMPLES.soft;

  return [
    "Kamu copywriter buat caption media sosial Indonesia (Threads / Instagram / X).",
    "",
    `TUGUHAN: tulis 1 caption yang akan diposting untuk ${toneDesc}`,
    "",
    "SYARAT:",
    "- Bahasa Indonesia santai, gaya chat anak muda Jakarta, ada singkatan (ak, kak, smg, bgt, krn, gmn, tlg, cmn, tp).",
    "- Panjang 2-4 kalimat, jangan kaku, jangan emoji berlebihan.",
    `- WAJIB menyertakan nomor WhatsApp: ${waNumber || "nomor WA"}.`,
    "- Ajak balas lewat WA (DM tidak bisa dipakai).",
    notes ? `- Saran tambahan dari pemesan (wajib diikuti): ${notes}` : "- Tidak ada saran tambahan, pakai gaya default.",
    "- Kata 'jastip' maksimal 2 kali.",
    "- Balas HANYA isi caption, tanpa penjelasan, tanpa penomoran, tanpa tanda kutip.",
    "",
    `Contoh gaya: ${contoh.replace("{wa}", waNumber || "nomor WA")}`,
  ].join("\n");
};

export const COMMENT_PROMPT = (
  tone: SearchTone,
  postText: string,
  waNumber: string,
  variant: number,
): string => {
  const toneDesc =
    tone === "hard"
      ? "HARD SELLING: tawarkan fee jastip regis iPhone secara tegas, beserta cara bayar di awal dan cakupan negara keberangkatan. Jangan menambah produk/jasa atau negara lain yang tidak ada di naskah dasar."
      : "SOFT SELLING: jangan sebut 'regis iPhone', IMEI, atau full payment. Hanya mau ikut jastip kirim HP, fee 2 juta bayar di awal.";

  const struktur =
    tone === "hard"
      ? [
          "STRUKTUR WAJIB (urutan tidak boleh diubah, 5 bagian):",
          "1) Menyapa (kakak) lalu menyatakan bahwa memberi tawaran fee jastip iPhone beserta regis, khusus yang kuotanya masih ada.",
          "2) Menyatakan fee dibayar langsung/angsung tanpa perlu nunggu sampai di Indonesia, yang penting real.",
          "3) Memberi arahan supaya langsung menghubungi via WhatsApp.",
          "4) Menyebutkan cakupan keberangkatan: KL (Malaysia), China, dan Jepang.",
          "5) Kalimat penutup yang mengulang ajakan menghubungi via WhatsApp untuk pencairan fee (khusus yang REAL).",
        ]
      : [
          "STRUKTUR WAJIB (urutan tidak boleh diubah, 4 bagian):",
          "1) Menyatakan keinginan/ketertarikan untuk ikut jastip.",
          "2) Menyebutkan tidak bisa atau susah menghubungi lewat DM.",
          "3) Meminta nomor WA / memberi arahan supaya dikontak via WA atau chat WA.",
          "4) Kalimat penutup yang menyatakan kembali keinginan jastipnya.",
        ];

  const elemen =
    tone === "hard"
      ? "ELEMEN WAJIB untuk tone hard (wajib muncul di komentar): menyebut fee 2.2jt, menyebut jastip iPhone beserta regis, menyebut fee dibayar langsung/angsung tanpa nunggu sampai Indonesia, menyebut 'yang penting real', menyebut negara keberangkatan KL (Malaysia), China, dan Jepang, serta menyebut pencairan fee khusus yang REAL."
      : "DILARANG menyebut 'regis iPhone', IMEI, atau full payment.";

  return [
    "Kamu nulis komentar media sosial (Threads / X) untuk menjemput calon jastip.",
    "",
    "TUGUHAN: tulis 1 komentar yang mengajak calon jastip menghubungi lewat WhatsApp.",
    "",
    "GAYA: " + toneDesc,
    "",
    elemen,
    "",
    ...struktur,
    "",
    "NASKAH DASAR (INI ACUAN UTAMA, WAJIB DIPATUHI):",
    tone === "hard"
      ? "Halo kakak, aku izin kasih penawaran fee 2.2jt yah buat jastip iPhone beserta regis khusus yang kuotanya masih ada. Fee ini aku bayar langsung angsung ya gaperlu nunggu sampe indo yang penting real, langsung wa {wa}. Bisa untuk yang berangkat ke KL (Malaysia), China, maupun Jepang ya bisa langsung wa saya aja di {wa} buat pencairan feenya (khusus yang REAL)"
      : "Kak ak mau bgt ikut jastipnya cmn bingung gmn kabarinnya krn gabisa dm. Boleh tlg wa ak ya kak di {wa} makasi banyakk, smg jodoh jastip di kaka ya",
    "",
    "CARA MENGUBAHNYA (JANGAN BIKIN KALIMAT BARU DARI NOL):",
    "- BOLEH: menggeser posisi kata atau kalimat, mengganti kata dengan sinonim yang sepadan (mis. 'bgt' <-> 'banget', 'tlg' <-> 'tolong', 'gmn' <-> 'gimana'), membalik urutan kalimat.",
    "- BOLEH: menambah kata sambung ringan atau mengubah huruf besar kecil.",
    "- WAJIB memakai singkatan gaya chat yang sama dengan naskah dasar (ak, kak, smg, bgt, krn, gmn, tlg, cmn, tp, sm) — jangan mengetik kata lengkapnya (mis. 'bgt' tetap 'bgt', bukan 'banget').",
    "- DILARANG: mengganti isi/niat, menambah klaim baru, atau menghapus bagian wajib dari naskah dasar.",
    tone === "hard"
      ? "- Kata kunci dari naskah dasar harus tetap terasa sama (mis. 'fee 2.2jt', 'jastip iPhone beserta regis', 'kuotanya masih ada', 'bayar langsung angsung', 'gaperlu nunggu sampe indo', 'yang penting real', 'KL (Malaysia)', 'China', 'Jepang', 'pencairan feenya', 'khusus yang REAL')."
      : "- Kata kunci dari naskah dasar harus tetap terasa sama (mis. 'gabisa dm', 'tlg wa', 'smg jodoh jastip', 'cust yg baik', 'fee jastip', 'full payment').",
    "- Panjang hasil harus mirip naskah dasar, tidak boleh jauh lebih panjang atau lebih pendek.",
    "",
    postText ? `KONTEKS posting yang dikomentari: ${postText}` : "",
    "",
    "SYARAT:",
    "- Bahasa chat anak muda dengan singkatan: ak, kak, smg, bgt, krn, gmn, tlg, cmn, tp, sm.",
    "- 1-3 kalimat, pendek, natural.",
    `- WAJIB ada nomor WhatsApp: ${waNumber || "nomor WA"}.`,
    `- Komentar ini variasi nomor ${variant}: boleh beda dari komentar sebelumnya, tapi TETAP dekat dengan naskah dasar.`,
    "- Balas HANYA isi komentar, tanpa penjelasan, tanpa penomoran, tanpa tanda kutip.",
  ]
    .filter(Boolean)
    .join("\n");
};
