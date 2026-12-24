function esc(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export const TEMPLATES = {
    welcome: `<b>👋 Selamat datang di Jastiper Tracker Bot!</b>

Gunakan bot ini untuk membuat batch baru via Telegram.

Pilih tipe jastiper di bawah:`,

    welcome_authenticated: (email: string) => `<b>✅ Logged in sebagai ${esc(email)}</b>

Gunakan /newbatch untuk membuat batch baru.
Gunakan /logout untuk logout.

Pilih tipe jastiper:`,

    mainMenu: (email: string) => `<b>🏠 MENU UTAMA</b>

👤 ${esc(email)}

Pilih menu di bawah:`,

    loginPrompt: `<b>🔐 Login Required</b>

Masukkan email kamu untuk login:`,

    loginPasswordPrompt: (email: string) => `<b>📧 Email:</b> <code>${esc(email)}</code>

Masukkan password kamu:`,

    loginSuccess: (email: string) => `<b>✅ Login berhasil!</b>
👤 <code>${esc(email)}</code>`,

    loginFailed: `<b>❌ Login gagal.</b> Email atau password salah.

Ketik /start untuk login ulang.`,

    parsingInProgress: `<b>⏳ Memproses data...</b>

Sedang di-parse dengan AI...`,

    parsingError: (err: string) => `<b>❌ Gagal parse data:</b>
<code>${esc(err)}</code>

Pastikan format sesuai template. Coba lagi atau ketik /cancel untuk membatalkan.`,

    profileNotFound: (lookup: string) => `<b>❌ Jastiper tidak ditemukan</b>

Data <code>${esc(lookup)}</code> tidak cocok dengan jastiper manapun di sistem.

Buka aplikasi dan cek nomor WA/IG yang benar, atau buat sebagai jastiper baru.`,

    creatingProfile: `<b>⏳ Membuat profil jastiper baru...</b>`,

    creatingBatch: `<b>⏳ Membuat batch...</b>`,

    batchCreated: (batch: { batchCode: string; jastiperName: string; country?: string; city?: string; departureDate?: string; returnDate?: string; totalUnit: number; procurementMethod?: string }) => `<b>🎉 Batch Berhasil Dibuat!</b>

✅ <b>Batch Code:</b> <code>${esc(batch.batchCode)}</code>
👤 <b>Jastiper:</b> ${esc(batch.jastiperName)}
🌍 <b>Negara:</b> ${esc(batch.country ?? "-")}
🏙️ <b>Kota:</b> ${esc(batch.city ?? "-")}
📅 <b>Berangkat:</b> ${esc(batch.departureDate ?? "-")}
📅 <b>Pulang:</b> ${esc(batch.returnDate ?? "-")}
📦 <b>Kuota:</b> ${batch.totalUnit} unit
🛒 <b>Metode:</b> ${esc(batch.procurementMethod ?? "-")}

Buka aplikasi untuk melengkapi data biaya dan penjualan.`,

    notAuthenticated: `<b>❌ Kamu belum login.</b>

Ketik /start untuk login.`,

    logoutSuccess: `👋 <b>Logout berhasil.</b>

Ketik /start untuk login ulang.`,

    cancelSuccess: `<b>❌ Dibatalkan.</b>

Ketik /menu untuk mulai lagi.`,

    unknownCommand: (cmd: string) => `<b>❓ Perintah tidak dikenal:</b> <code>${esc(cmd)}</code>

Gunakan /start untuk melihat perintah yang tersedia.`,

    menuBiaya: `<b>💰 TAMBAH BIAYA</b>

Ketik <b>kode batch</b> yang ingin ditambahkan biayanya.

Contoh: <code>APJE1-006</code>

<b>Ketik kode batch:</b>`,

    biayaGreeting: (batch: any) => {
        const unitDone = (batch.unitProgress?.filled ?? 0) >= (batch.unitProgress?.total ?? 0);
        const unitStatus = unitDone ? "✅" : "⬜";
        const otherCount = (typeof batch.otherCostsAdded === 'number' ? batch.otherCostsAdded : (batch.otherProgress?.filled ?? 0));
        const otherDone = otherCount > 0;
        const otherStatus = otherDone ? "✅" : "⬜";
        return `<b>💰 TAMBAH BIAYA — ${esc(batch.batchCode)}</b>

👤 <b>Jastiper:</b> ${esc(batch.jastiperName)}
🌍 <b>Negara:</b> ${esc(batch.negara ?? "-")}
🏙️ <b>Kota:</b> ${esc(batch.kota ?? "-")}
📅 <b>Berangkat:</b> ${esc(batch.departureDate ?? "-")}
📅 <b>Pulang:</b> ${esc(batch.returnDate ?? "-")}
📦 <b>Kuota:</b> ${batch.totalUnit} unit

━━━━━━━━━━━━━━━━━━━━
<b>Progress:</b>
${unitStatus} Biaya Unit — ${batch.unitProgress?.filled ?? 0}/${batch.unitProgress?.total ?? 0} unit
${otherStatus} Biaya Lainnya — ${otherCount} item${otherCount > 0 ? " ✅" : ""}
━━━━━━━━━━━━━━━━━━━━

Pilih jenis biaya:`;
    },

    biayaUnitTemplateRemaining: (remainingCount: number, filledCount: number, total: number, negara: string | null, procurementMethod: string | null) => {
        const defaultCurrency = (() => {
            const n = (negara ?? "").toLowerCase();
            if (n.includes("jepang") || n.includes("japan")) return "JPY";
            if (n.includes("china") || n.includes("cina")) return "RMB";
            if (n.includes("malaysia")) return "MYR";
            if (n.includes("singapura") || n.includes("singapore")) return "SGD";
            if (n.includes("thail") || n.includes("thailand")) return "THB";
            if (n.includes("vietnam")) return "VND";
            if (n.includes("korea")) return "KRW";
            if (n.includes("hongkong") || n.includes("hk")) return "HKD";
            if (n.includes("taiwan")) return "TWD";
            return "RMB";
        })();
        const methodOptions = (() => {
            const m = (procurementMethod ?? "").toUpperCase();
            if (m.includes("OFFLINE") && m.includes("ONLINE")) return "OFFLINE / ONLINE";
            if (m.includes("OFFLINE")) return "OFFLINE";
            if (m.includes("ONLINE")) return "ONLINE";
            if (m.includes("TITIPBELI")) return "TITIPBELI";
            return "OFFLINE / ONLINE";
        })();
        const unitLines: string[] = [];
        for (let i = filledCount + 1; i <= total; i++) {
            unitLines.push(`<b>#${i} ━━━</b>
- Item:
- Harga: , Kurs:
- IMEI:
- Tempat Beli:
- Metode: ${methodOptions}
- Currency: ${defaultCurrency}
- Payment Status: LUNAS / DP
- Nilai DP: (kosongkan jika LUNAS)`);
        }
        return "<b>📦 INPUT BIAYA UNIT</b>\n\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            `Sisa <b>${remainingCount} unit</b> (sudah terisi: <b>${filledCount}/${total}</b>)\n` +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            "FORMAT PENGISIAN:\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            unitLines.join("\n\n") +
            "\n\n━━━━━━━━━━━━━━━━━━━━\n" +
            "<b>Ketik data unit yang ingin disimpan, lalu kirim.</b>";
    },

    biayaUnitTemplate1: (total: number, negara: string, procurementMethod: string) => {
        const defaultCurrency = (() => {
            const n = (negara ?? "").toLowerCase();
            if (n.includes("jepang") || n.includes("japan")) return "JPY";
            if (n.includes("china") || n.includes("cina")) return "RMB";
            if (n.includes("malaysia")) return "MYR";
            if (n.includes("singapura") || n.includes("singapore")) return "SGD";
            if (n.includes("thail") || n.includes("thailand")) return "THB";
            if (n.includes("vietnam")) return "VND";
            if (n.includes("korea")) return "KRW";
            if (n.includes("hongkong") || n.includes("hk")) return "HKD";
            if (n.includes("taiwan")) return "TWD";
            return "RMB";
        })();
        const methodOptions = (() => {
            const m = (procurementMethod ?? "").toUpperCase();
            if (m.includes("OFFLINE") && m.includes("ONLINE")) return "OFFLINE / ONLINE";
            if (m.includes("OFFLINE")) return "OFFLINE";
            if (m.includes("ONLINE")) return "ONLINE";
            if (m.includes("TITIPBELI")) return "TITIPBELI";
            return "OFFLINE / ONLINE";
        })();
        const unitLines: string[] = [];
        for (let i = 1; i <= total; i++) {
            unitLines.push(`<b>#${i} ━━━</b>
- Item:
- Harga: , Kurs:
- IMEI:
- Tempat Beli:
- Metode: ${methodOptions}
- Currency: ${defaultCurrency}
- Payment Status: LUNAS / DP
- Nilai DP: (kosongkan jika LUNAS)`);
        }
        return "<b>📦 INPUT BIAYA UNIT</b>\n\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            "FORMAT PENGISIAN:\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            unitLines.join("\n\n") +
            "\n\n━━━━━━━━━━━━━━━━━━━━\n<b>Ketik data unit yang ingin disimpan, lalu kirim.</b>";
    },

    biayaUnitTemplate2: (negara: string | null) => {
        const defaultCurrency = (() => {
            const n = (negara ?? "").toLowerCase();
            if (n.includes("jepang") || n.includes("japan")) return "JPY";
            if (n.includes("china") || n.includes("cina")) return "RMB";
            if (n.includes("malaysia")) return "MYR";
            if (n.includes("singapura") || n.includes("singapore")) return "SGD";
            if (n.includes("thail") || n.includes("thailand")) return "THB";
            if (n.includes("vietnam")) return "VND";
            if (n.includes("korea")) return "KRW";
            if (n.includes("hongkong") || n.includes("hk")) return "HKD";
            if (n.includes("taiwan")) return "TWD";
            return "RMB";
        })();
        const rules = [
            "Tidak wajib isi semua slot. Kosongkan / hapus unit yang tidak dipakai.",
            "Unit yang DIISI HARUS lengkap: Item, Harga, Kurs, Currency, Payment Status.",
            "IMEI & Tempat Beli opsional.",
            `Currency default: ${defaultCurrency}. Jika langsung dalam Rupiah, gunakan IDR.`,
            `Kurs: angka kurs mata uang (contoh: 2670 untuk ${defaultCurrency}).`,
            "Payment Status: LUNAS atau DP. Nilai DP boleh dikosongkan.",
        ].map(r => "• " + r).join("\n");
        const offlineStore = "JANPARA / IOSYS";
        const onlineStore = "MERCARI";
        return `<b>📋 ATURAN & CONTOH:</b>

━━━━━━━━━━━━━━━━━━━━
<b>ATURAN:</b>
━━━━━━━━━━━━━━━━━━━━
${rules}

━━━━━━━━━━━━━━━━━━━━
<b>CONTOH PENGISIAN:</b>
━━━━━━━━━━━━━━━━━━━━

<b>Offline Store (${offlineStore}):</b>
#1:
- Item: iPhone 13 Basic 128GB Pink
- Harga: 68000 JPY, Kurs: 2670
- IMEI: 123456789012345
- Tempat Beli: ${offlineStore}
- Currency: JPY
- Payment Status: LUNAS
- Nilai DP:

<b>Online Store (${onlineStore}):</b>
#2:
- Item: iPhone 14 Pro Max 256GB Black
- Harga: 95000 JPY, Kurs: 2670
- IMEI:
- Tempat Beli: ${onlineStore}
- Currency: JPY
- Payment Status: DP
- Nilai DP: 5000000

<b>Jika langsung dalam IDR (tanpa kurs):</b>
#3:
- Item: iPhone 15 Basic 128GB Blue
- Harga: , Kurs:
- IMEI:
- Tempat Beli: ${offlineStore}
- Currency: IDR
- Payment Status: LUNAS
- Nilai DP:

<b>Hapus Unit yang tidak dipakai:</b>
#4:
- Item:
... (kosongkan / hapus)

━━━━━━━━━━━━━━━━━━━━
<b>Ketik data unit yang ingin disimpan, lalu kirim.</b>`;
    },

    biayaMissingUnits: (missing: number[], quota: number) => {
        if (missing.length === 0) return null;
        return `<b>⚠️ Ada unit yang belum terisi!</b>

Kuota batch ini: <b>${quota} unit</b>
Yang belum terisi: <b>#${missing.join(", #")}</b>

Lengkapi data unit tersebut, lalu kirim ulang.`;
    },

    biayaUnitCorrections: (corrections: Array<{ unitNum: number; original: string; suggested: string }>) => {
        const lines = [`<b>🔍 Perbaikan Nama Model:</b>`];
        for (const c of corrections) {
            lines.push(`<b>Unit ${c.unitNum}:</b>
"${esc(c.original)}" → "${esc(c.suggested)}"`);
        }
        lines.push(`\nKonfirmasi perbaikan di atas?`);
        return lines.join("\n");
    },

    biayaUnitErrors: (errors: Array<{ unitNum: number; fields: string[] }>) => {
        const lines = [`<b>⚠️ Ada field yang belum terisi:</b>`];
        for (const e of errors) {
            lines.push(`<b>Unit ${e.unitNum}:</b> ${e.fields.join(", ")} belum diisi.`);
        }
        lines.push(`\nPerbaiki data di atas, lalu kirim ulang.`);
        return lines.join("\n");
    },

    biayaUnitValidasi: (units: Array<{ unitNum: number; itemName?: string; harga?: number; currency?: string; kurs?: number; isPaid?: boolean }>, batchCode: string, missingUnits?: string[], quota?: number) => {
        const filledUnits = units.filter(u => u.itemName && u.itemName.trim().length > 0);
        const lines = [`<b>📋 RINGKASAN DATA UNIT:</b>
<code>${batchCode}</code>
━━━━━━━━━━━━━━━━━━━━`];
        for (const u of filledUnits) {
            const hargaDisplay = u.currency === "IDR"
                ? `Rp ${(u.harga ?? 0).toLocaleString("id-ID")}`
                : `${u.harga} ${u.currency} × ${u.kurs}`;
            const statusEmoji = u.isPaid ? "✅" : "⬜";
            lines.push(`${statusEmoji} <b>Unit ${u.unitNum}:</b> ${esc(u.itemName ?? "")}
  💰 ${hargaDisplay} | ${u.isPaid ? "Lunas" : "DP"}`);
        }
        if (missingUnits && missingUnits.length > 0) {
            lines.push(`⬜ <b>Unit ${missingUnits.join(", ")}:</b> <i>pending</i>`);
        }
        lines.push(`━━━━━━━━━━━━━━━━━━━━\n\nSimpan ${filledUnits.length} unit di atas?`);
        return lines.join("\n");
    },

    biayaUnitSaved: (savedCount: number, batchCode: string) => `<b>✅ ${savedCount} unit berhasil disimpan!</b>

Batch <code>${esc(batchCode)}</code> diupdate.

Pilih aksi berikutnya:`,

    biayaUnitEmptyInput: () => `<b>⚠️ Tidak ada data unit yang dikenali.</b>

Pastikan format sesuai template. Kirim ulang data unit dengan format:
<code>Unit 1:
- Item: iPhone 13 Basic 128GB Pink
- Harga: 1709 RMB, Kurs: 2670
- Currency: RMB
- Payment Status: Lunas</code>`,

    biayaBatchNotFound: (code: string) => `<b>❌ Batch tidak ditemukan</b>

Kode batch <code>${esc(code)}</code> tidak ada di sistem.

Ketik kode batch yang benar (contoh: <code>APJE1-006</code>):`,

    menuRekap: `<b>📊 REKAP PRODUK</b>

Fitur rekap produk belum tersedia via Telegram.

<b>Cara pakai:</b>
1. Buka aplikasi web
2. Menu <b>Rekap Produk</b> di sidebar
3. Pilih batch untuk melihat ringkasan unit

<code>Buka: http://localhost:8000</code>`,

    menuInvoice: `<b>🧾 BUAT INVOICE</b>

Fitur buat invoice belum tersedia via Telegram.

<b>Cara pakai:</b>
1. Buka aplikasi web
2. Masuk ke halaman batch yang dituju
3. Pilih tab "Penjualan"
4. Klik "Buat Invoice"

<code>Buka: http://localhost:8000</code>`,

    // ─── JASTIPER BARU FLOW ───────────────────────────────────────────────
    jastiperBaruStep1_form: `═══════════════════════════════
       DATA JASTIPER
═══════════════════════════════
Nama Lengkap   :
WhatsApp       : *(wajib)
Instagram      : (opsional)
═══════════════════════════════
       DATA BATCH
═══════════════════════════════
Negara         :
Kota           :
Berangkat      : DD/MM/YYYY
Pulang         : DD/MM/YYYY
Metode         :
Store Name     : (jika OFFLINE STORE)
Platform       : (jika ONLINE STORE)
Pengirim       : (jika KIRIM HP)
Kuota          :
═══════════════════════════════`,

    jastiperBaruStep1_guide: `📋 <b>PANDUAN PENGISIAN:</b>

<b>DATA JASTIPER:</b>
• <b>Nama Lengkap</b> — nama lengkap (min. 2 kata)
• <b>WhatsApp</b> — nomor HP jastiper *(WAJIB, contoh: 0812xxxx)
• <b>Instagram</b> — username tanpa @ (opsional)

<b>DATA BATCH:</b>
• <b>Negara</b> — CHINA / JEPANG / MALAYSIA / THAILAND / VIETNAM / KOREA / HONGKONG / TAIWAN / SINGAPURA / INDONESIA
• <b>Kota</b> — nama kota atau distrik (opsional)
• <b>Berangkat</b> — tanggal berangkat (DD/MM/YYYY)
• <b>Pulang</b> — tanggal pulang (DD/MM/YYYY)
• <b>Metode</b> — OFFLINE STORE / ONLINE STORE / KIRIM HP / OFFLINE + ONLINE STORE
  - OFFLINE STORE → isi Store Name (contoh: JANPARA, BIC Camera)
  - ONLINE STORE → isi Platform (contoh: MERCARI, TOKOPEDIA, LAZADA)
  - KIRIM HP → isi Pengirim (contoh: "Isna - Nanjing")
• <b>Kuota</b> — jumlah unit max (default: 5)

<b>Copas form di atas, isi datanya, lalu kirim!</b>`,

    // ─── JASTIPER LAMA FLOW ───────────────────────────────────────────────
    jastiperLamaCari: `<b>🔄 JASTIPER LAMA</b>

Ketik <b>nama jastiper</b> atau <b>kode batch</b> untuk identifikasi.

Contoh:
• "AMINAH IKA SARI"
• "AICH1-001"
• "batch aminah china"

<b>Ketik untuk mencari:</b>`,

    jastiperLamaStep2_form: `═══════════════════════════════
       DATA BATCH
═══════════════════════════════
Negara         :
Kota           :
Berangkat      : DD/MM/YYYY
Pulang         : DD/MM/YYYY
Metode         :
Store Name     : (jika offline)
Platform       : (jika online)
Pengirim       : (jika kirim HP)
Kuota          :
═══════════════════════════════`,

    jastiperLamaStep2_guide: `📋 <b>PANDUAN PENGISIAN:</b>

• <b>Negara</b> — CHINA / JEPANG / MALAYSIA / THAILAND / VIETNAM / KOREA / HONGKONG / TAIWAN / SINGAPURA
• <b>Kota</b> — nama kota atau distrik
• <b>Berangkat</b> — tanggal berangkat (DD/MM/YYYY)
• <b>Pulang</b> — tanggal pulang (DD/MM/YYYY)
• <b>Metode</b> — OFFLINE STORE / ONLINE STORE / KIRIM HP
  - OFFLINE STORE → isi Store Name
  - ONLINE STORE → isi Platform
  - KIRIM HP → isi Pengirim (contoh: "Isna - Nanjing")
• <b>Kuota</b> — jumlah unit (default: 5)

<b>Copas form di atas, isi datanya, lalu kirim!</b>`,

    jastiperLamaDitemukan: (name: string, batchCode?: string) => `<b>🔄 JASTIPER LAMA — ${esc(name)}</b>
${batchCode ? `📋 Batch terakhir: <code>${esc(batchCode)}</code>\n` : ""}Jastiper ditemukan! Isi data batch baru:`,

    jastiperLamaTidakDitemukan: (query: string) => `<b>❌ Jastiper tidak ditemukan</b>

"<code>${esc(query)}</code>" tidak cocok dengan data manapun.

Pastikan nama jastiper atau kode batch benar. Contoh:
• "AMINAH IKA SARI"
• "AICH1-001"

<b>Coba lagi:</b>`,

    // ─── AI VALIDATION TEMPLATES ──────────────────────────────────────────
    aiValidating: `<b>🔍 AI Memvalidasi data...</b>`,

    aiFormIncomplete: (issues: string[]) => {
        const lines = [`<b>⚠️ Form belum lengkap!</b>
AI menemukan ${issues.length} masalah:
`];
        issues.forEach((issue, i) => {
            lines.push(`${i + 1}. ${issue}`);
        });
        lines.push(`\nSilakan ketik ulang dengan data yang lengkap.`);
        return lines.join("\n");
    },

    aiFormValid: (data: string) => `<b>✅ Data Lengkap!</b>

${data}

Ketik <b>YA</b> untuk simpan, <b>TIDAK</b> untuk ulangi.`,

    // ─── BIAYA LAINNYA WIZARD ─────────────────────────────────────────────
    biayaLainCategorySelect: (batchCode: string, existingCosts?: Array<{ itemName: string; amount: number; originalAmount: number; currency: string; isPaid: boolean; category: string }>) => {
        let costsBlock = "";
        if (existingCosts && existingCosts.length > 0) {
            const categoryIcons: Record<string, string> = {
                ongkir_cina: "🚚 LN",
                ongkir_indo: "🚚 ID",
                fee_jastip: "💰 Fee",
                pajak: "🏛️ Pajak",
                servis: "🔧 Servis",
                dus: "📦 Dus",
            };
            costsBlock = `\n<b>📋 Item sudah tercatat:</b>\n`;
            for (const c of existingCosts) {
                const icon = categoryIcons[c.category] ?? "📌";
                const paid = c.isPaid ? "✅ Lunas" : "⏳ DP";
                if (c.currency === "IDR") {
                    costsBlock += `${icon} ${c.itemName} — <code>Rp ${c.amount.toLocaleString("id-ID")}</code> ${paid}\n`;
                } else {
                    const origDisplay = c.originalAmount && c.originalAmount > 0
                        ? `${c.currency} ${c.originalAmount.toLocaleString("id-ID")}`
                        : `${c.currency} ${c.amount.toLocaleString("id-ID")}`;
                    costsBlock += `${icon} ${c.itemName} — <code>${origDisplay}</code> ${paid}\n`;
                }
            }
            costsBlock += `━━━━━━━━━━━━━━━━━━━━\n`;
        }
        return `<b>📋 INPUT BIAYA LAINNYA</b>

Batch <code>${esc(batchCode)}</code>
━━━━━━━━━━━━━━━━━━━━
${costsBlock}Pilih jenis biaya yang ingin ditambahkan:`;
    },

    biayaLainAllForm: function (negara: string, quota: number, unitList: string): string {
        const ccy = negara.toLowerCase().includes("jepang") ? "JPY" :
            negara.toLowerCase().includes("china") || negara.toLowerCase().includes("cina") ? "RMB" : "IDR";
        const unitHint = quota > 0
            ? "Nominal akan dibagi rata ke " + quota + " unit."
            : "Nominal akan dibagi rata ke semua unit yang sudah ter-input.";
        return "<b>📝 INPUT SEMUA BIAYA LAINNYA</b>\n\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            "Isi <b>satu atau lebih</b> jenis biaya di bawah ini.\n" +
            "Bidang yang <b>dikosongkan</b> akan diabaikan.\n" +
            "━━━━━━━━━━━━━━━━━━━━\n\n" +
            "<b>━━━ ONGKIR LUAR NEGERI ━━━</b>\n" +
            "Nominal: [" + ccy + "]\n" +
            "Payment: [Lunas / DP]\n" +
            "DPAmount: [Rp — kosongkan jika Lunas]\n" +
            "  → " + unitHint + "\n\n" +
            "<b>━━━ ONGKIR INDONESIA ━━━</b>\n" +
            "Nominal: [IDR]\n" +
            "Payment: [Lunas / DP]\n" +
            "DPAmount: [Rp — kosongkan jika Lunas]\n" +
            "  → " + unitHint + "\n\n" +
            "<b>━━━ FEE JASTIP ━━━</b>\n" +
            "Fee Nominal: [IDR]\n" +
            "Payment: [Lunas / DP]\n" +
            "DPAmount: [Rp — kosongkan jika Lunas]\n" +
            "  → " + unitHint + "\n\n" +
            "<b>━━━ PAJAK & BEA ━━━</b>\n" +
            "Pajak1 Nominal: [IDR]\n" +
            "Pajak1 Currency: [IDR / JPY / RMB]\n" +
            "Pajak1 Kurs: [angka]\n" +
            "Pajak1 Payment: [Lunas / DP]\n" +
            "Pajak1 DPAmount: [Rp]\n" +
            "  → BAGI RATA: kosongkan Unit1/Unit2\n" +
            "  → PER UNIT: Pajak1 Unit1: [nominal]\n" +
            "             Pajak1 Unit2: [nominal]\n\n" +
            "Pajak2 Nominal:\n" +
            "Pajak2 Currency:\n" +
            "Pajak2 Payment: [Lunas / DP]\n" +
            "Pajak2 DPAmount: [Rp]\n" +
            "  → BAGI RATA: kosongkan Unit1/Unit2\n" +
            "  → PER UNIT: Pajak2 Unit1: [nominal]\n" +
            "             Pajak2 Unit2: [nominal]\n\n" +
            "<b>━━━ SERVIS ━━━</b>\n" +
            "Servis1 Tipe: [HOUSING / SUNTIK / TAGON / LCD]\n" +
            "Servis1 Nominal: [IDR]\n" +
            "Servis1 Payment: [Lunas / DP]\n" +
            "Servis1 DPAmount: [Rp]\n" +
            "Servis1 Unit: [nomor unit]\n\n" +
            "<b>━━━ DUS ━━━</b>\n" +
            "Dus1 Seri: [misal: iPhone 14]\n" +
            "Dus1 Nominal: [IDR]\n" +
            "Dus1 Payment: [Lunas / DP]\n" +
            "Dus1 DPAmount: [Rp]\n" +
            "Dus1 Unit: [nomor unit]\n\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            "<b>UNIT YANG TERSEDIA:</b>\n" +
            unitList + "\n\n" +
            "━━━━━━━━━━━━━━━━━━━━\n" +
            "Ketik data yang ingin disimpan, lalu kirim.";
    },

    biayaLainOngkirCinaForm: (negara: string, currency: string) => `<b>📦 ONGKIR LUAR NEGERI</b>

━━━━━━━━━━━━━━━━━━━━
<b>FORMAT:</b>
Nominal: [${currency}] (angka saja)

Nominal akan dibagi rata ke semua unit yang sudah ter-input biaya unitnya.

<b>CONTOH:</b>
Nominal: 1000

Ketik data di atas, lalu kirim.`,

    biayaLainOngkirIndoForm: () => `<b>🚚 ONGKIR INDONESIA</b>

━━━━━━━━━━━━━━━━━━━━
<b>FORMAT:</b>
Nominal: [IDR] (angka saja)

Nominal akan dibagi rata ke semua unit yang sudah ter-input biaya unitnya.

<b>CONTOH:</b>
Nominal: 150000

Ketik data di atas, lalu kirim.`,

    biayaLainFeeJastipForm: () => `<b>💰 FEE JASTIP</b>

━━━━━━━━━━━━━━━━━━━━
<b>FORMAT:</b>
Fee Nominal: [IDR] (angka saja)

Nominal akan dibagi rata ke semua unit yang sudah ter-input biaya unitnya.

<b>CONTOH:</b>
Fee Nominal: 300000

Ketik data di atas, lalu kirim.`,

    biayaLainPajakForm_header: (unitList: string) => `<b>🏛️ PAJAK & BEA</b>

━━━━━━━━━━━━━━━━━━━━
Maks 2 unit per item pajak.

━━━━━━━━━━━━━━━━━━━━
<b>UNIT YANG TERSEDIA:</b>
${unitList}

━━━━━━━━━━━━━━━━━━━━
Ketik unit yang ingin didaftarkan, lalu kirim.

Contoh:
Unit yang didaftarkan: #1, #3
(atau ketik hanya #1 jika 1 unit saja)`,

    biayaLainPajakForm_bagi_rata: (nominal: number, currency: string, kurs: number, unitNums: number[], unitList: string) => `<b>FORMAT — BAGI RATA</b>

━━━━━━━━━━━━━━━━━━━━
Unit yang didaftarkan: ${unitList}

Nominal: [IDR]
Currency: [IDR / JPY / RMB]
Kurs: [angka — kosongkan jika IDR]

💡 Nominal dibagi rata ke ${unitNums.length} unit.

💡 Nominal dibagi rata ke ${unitNums.length} unit.

━━━━━━━━━━━━━━━━━━━━
Contoh:
Nominal: 433000
Currency: IDR
Kurs:

Ketik data, lalu kirim.`,

    biayaLainPajakForm_per_unit: (nominal: number, currency: string, kurs: number, unitNums: number[], unitList: string) => `<b>FORMAT — PER UNIT</b>

━━━━━━━━━━━━━━━━━━━━
Unit yang didaftarkan: ${unitList}

Nominal: [IDR]
Currency: [IDR / JPY / RMB]
Kurs: [angka — kosongkan jika IDR]
${unitNums.map(n => `Harga #${n}: [IDR]`).join("\n")}

💡 Total semua harga ≤ Nominal.

━━━━━━━━━━━━━━━━━━━━
Contoh:
Nominal: 433000
Currency: IDR
Kurs:
Harga #${unitNums[0]}: 300000
${unitNums.length > 1 ? `Harga #${unitNums[1]}: 133000` : ""}

Ketik data, lalu kirim.`,

    biayaLainServisForm: (unitList: string) => `<b>🔧 SERVIS</b>

━━━━━━━━━━━━━━━━━━━━
<b>FORMAT:</b>
Tipe: [HOUSING / SUNTIK / TAGON / LCD]
Nominal: [IDR]
Unit: [nomor unit yang dikaitkan]

<b>Catatan:</b> Nama item otomatis mengikuti tipe.

<b>CONTOH:</b>
Tipe: SUNTIK
Nominal: 250000
Unit: 1

━━━━━━━━━━━━━━━━━━━━
<b>UNIT YANG TERSEDIA:</b>
${unitList}

Ketik data di atas, lalu kirim.`,

    biayaLainDusForm: (seriesList: string) => `<b>📦 DUS</b>

━━━━━━━━━━━━━━━━━━━━
<b>FORMAT:</b>
Seri: [seri HP, misal: iPhone 14]
Nominal: [IDR]
Unit: [nomor unit dengan seri ini]
  → kosong = semua unit dengan seri tsb

<b>CONTOH:</b>
Seri: iPhone 14
Nominal: 50000
Unit: 1,2,3

<b>⚠️ Validasi Seri:</b>
Jika unit yang dipilih TIDAK cocok dengan seri yang ditulis, data akan dilewati dan kamu akan diberi tahu.

━━━━━━━━━━━━━━━━━━━━
<b>SERI YANG TERSEDIA:</b>
${seriesList}

Ketik data di atas, lalu kirim.`,

    biayaLainConfirm: (category: string, summary: string) => `<b>✅ KONFIRMASI SIMPAN</b>

━━━━━━━━━━━━━━━━━━━━
<b>Jenis:</b> ${category}

${summary}

━━━━━━━━━━━━━━━━━━━━
Ketik <b>YA</b> untuk simpan, <b>TIDAK</b> untuk ulangi.`,

    biayaLainAllConfirm: (items: Array<{ name: string }>, summary: string) => `<b>✅ KONFIRMASI SIMPAN</b>

━━━━━━━━━━━━━━━━━━━━
<b>Item yang akan disimpan:</b>
${items.map(i => `• ${i.name}`).join("\n")}

━━━━━━━━━━━━━━━━━━━━
${summary}

━━━━━━━━━━━━━━━━━━━━
Ketik <b>YA</b> untuk simpan, <b>TIDAK</b> untuk ulangi.`,

    biayaLainSaved: (category: string, itemName: string, batchCode: string, isPaid: boolean) => `<b>✅ Biaya Lainnya berhasil disimpan!</b>

<b>Jenis:</b> ${category}
<b>Item:</b> ${esc(itemName)}
<b>Status:</b> ${isPaid ? "✅ Lunas" : "⏳ DP"}

Batch <code>${esc(batchCode)}</code> diupdate.`,

    biayaLainAllSaved: (items: string[], batchCode: string) => `<b>✅ ${items.length} biaya lainnya berhasil disimpan!</b>

${items.map(i => `• ${i}`).join("\n")}

Batch <code>${esc(batchCode)}</code> diupdate.`,

    biayaLainParseError: () => `<b>⚠️ Format tidak dikenali.</b>

Pastikan format sesuai contoh yang diberikan. Kirim ulang data dengan format yang benar.`,

    biayaLainValidationError: (issues: string[]) => `<b>⚠️ Data belum lengkap.</b>

${issues.map((i, n) => `${n + 1}. ${i}`).join("\n")}

Perbaiki dan kirim ulang.`,
};
