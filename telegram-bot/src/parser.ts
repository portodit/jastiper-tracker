import { ParsedBatchInputSchema, type ParsedBatchInput } from "./types.js";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY ?? "";

const SYSTEM_PROMPT = `Kamu adalah parser data batch jastiper. Parse pesan pengguna dan ekstrak field berikut:

Field yang mungkin ada:
- isNewJastiper: boolean (true = jastiper baru, false = jastiper lama)
- nama: string (nama lengkap jastiper, untuk jastiper baru)
- no_wa: string (nomor WhatsApp, untuk jastiper baru)
- usn_ig: string (username Instagram, untuk jastiper baru)
- jastiperId: number (ID jastiper di sistem, untuk jastiper lama — DEFAULT ke null jika tidak yakin)
- negara: string (CHINA, JEPANG, MALAYSIA, SINGAPURA, KOREA, HONGKONG — normalisasi ke huruf kapital semua)
- kota: string (nama kota)
- distrik: string (opsional, nama distrik/kecamatan)
- metode: enum ["KIRIM HP", "OFFLINE", "ONLINE"] — NORMALISASI:
  * "kirim hp", "kirim", "hp", "handphone", "kirimhp", "hand phone" → "KIRIM HP"
  * "offline", "offline store", "tokopedia", "shopee", "grab", "gojek", "store" → "OFFLINE"
  * "online", "online store", "web", "website", "lazada", "blibli", "bukalapak", "tiktok", "shopee online" → "ONLINE"
  * Default: null jika tidak disebutkan
- kuota: number (jumlah unit, default 5 jika tidak disebutkan)
- tanggal_berangkat: string format DD/MM/YYYY atau YYYY-MM-DD
- tanggal_kepulangan: string format DD/MM/YYYY atau YYYY-MM-DD

INSTRUKSI PENTING:
1. isNewJastiper = true jika ada field nama/no_wa/usn_ig. isNewJastiper = false jika HANYA ada no_wa/usn_ig untuk lookup.
2. jastiperId hanya diisi jika isNewJastiper = false DAN kamu YAKIN bisa menemukan ID dari no_wa atau usn_ig yang diberikan. Jika tidak yakin, null.
3. Semua field lain yang tidak disebutkan → null / default.
4. negara: normalisasi string jadi kapital semua. Jika tidak jelas negara mana, null.
5. tanggal: konversi ke format YYYY-MM-DD. Jika ambigu, null.

BALAS HANYA DENGAN JSON OBJECT SAJA, TANPA MARKDOWN, TANPA KETERANGAN.

Contoh output:
{"isNewJastiper":true,"nama":"Budi Santoso","no_wa":"628123456789","usn_ig":"@budisan","negara":"CHINA","kota":"Chongqing","distrik":null,"metode":"KIRIM HP","kuota":5,"tanggal_berangkat":"2026-01-10","tanggal_kepulangan":"2026-01-20"}
`;

export async function parseBatchInput(
  userMessage: string
): Promise<ParsedBatchInput> {
  if (!OPENROUTER_API_KEY || OPENROUTER_API_KEY === "sk-or-v1-...") {
    throw new Error("OpenRouter API key not configured. Set OPENROUTER_API_KEY in .env");
  }

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "HTTP-Referer": "https://jastiper-tracker.bot",
      "X-Title": "Jastiper Tracker Bot",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-lite",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      max_tokens: 512,
      temperature: 0.1,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenRouter error ${res.status}: ${err}`);
  }

  const json = await res.json() as { choices: { message: { content: string } }[] };
  const raw = json.choices[0]?.message?.content?.trim() ?? "{}";

  // Strip markdown code blocks if present
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

  const parsed = JSON.parse(cleaned);
  return ParsedBatchInputSchema.parse(parsed);
}
