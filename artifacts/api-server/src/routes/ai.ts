import { Router, type IRouter } from "express";
import { ParseJastiperTextBody } from "@workspace/api-zod";
import { db, jastiperProfilesTable, jastiperBatchesTable, suppliersTable } from "@workspace/db";
import { ilike, eq, count } from "drizzle-orm";

const router: IRouter = Router();
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MODEL = "google/gemini-2.5-flash-lite";

interface JastiperSession {
  data: {
    name: string | null;
    nameConfirmed: boolean | null;
    destination: string | null;
    city: string | null;
    departureDate: string | null;
    returnDate: string | null;
    procurementMethod: string | null;
    unitQuantity: number | null;
    profileId: number | null;
    profileCode: string | null;
    batchCount: number | null;
  };
  hasStartedConversation: boolean;
}

const sessions = new Map<string, JastiperSession>();

function getOrCreateSession(sessionId: string): JastiperSession {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      data: {
        name: null,
        nameConfirmed: null,
        destination: null,
        city: null,
        departureDate: null,
        returnDate: null,
        procurementMethod: null,
        unitQuantity: null,
        profileId: null,
        profileCode: null,
        batchCount: null,
      },
      hasStartedConversation: false,
    });
  }
  return sessions.get(sessionId)!;
}

function resetSession(sessionId: string) {
  sessions.set(sessionId, {
    data: {
      name: null,
      nameConfirmed: null,
      destination: null,
      city: null,
      departureDate: null,
      returnDate: null,
      procurementMethod: null,
      unitQuantity: null,
      profileId: null,
      profileCode: null,
      batchCount: null,
    },
    hasStartedConversation: false,
  });
}

function getMissingFields(data: JastiperSession["data"]): string[] {
  const missing: string[] = [];
  if (!data.name || data.nameConfirmed !== true) missing.push("nama jastiper");
  if (!data.destination) missing.push("negara tujuan (China/Jepang)");
  if (!data.city) missing.push("kota tujuan");
  if (!data.departureDate) missing.push("tanggal berangkat");
  if (!data.returnDate) missing.push("tanggal pulang");
  if (!data.procurementMethod) missing.push("metode pengiriman (Kirim HP/Offline Store/Online Store)");
  if (!data.unitQuantity) missing.push("jumlah unit yang dibawa");
  return missing;
}

function parseNaturalDate(text: string): string | null {
  const months: Record<string, string> = {
    'januari': '01', 'februari': '02', 'maret': '03', 'april': '04',
    'mei': '05', 'juni': '06', 'juli': '07', 'agustus': '08',
    'september': '09', 'oktober': '10', 'november': '11', 'desember': '12',
    'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04',
    'jun': '06', 'jul': '07', 'aug': '08', 'sep': '09',
    'okt': '10', 'nov': '11', 'des': '12',
  };

  let match = text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (match) return `${match[1].padStart(2,'0')}/${match[2].padStart(2,'0')}/${match[3]}`;

  match = text.match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/i);
  if (match) {
    const monthStr = match[2].toLowerCase();
    if (months[monthStr]) {
      return `${match[1].padStart(2,'0')}/${months[monthStr]}/${match[3]}`;
    }
  }

  return null;
}

function normalizeCountry(text: string): string | null {
  const t = text.toLowerCase();
  if (t.includes("china") || t.includes("cina")) return "China";
  if (t.includes("jepang") || t.includes("japan") || t.includes("nippon")) return "Jepang";
  return null;
}

function normalizeMethod(text: string): string | null {
  const t = text.toLowerCase();
  if (t.includes("kirim") || t.includes("hp") || t.includes("phone") || t.includes("handphone")) return "Kirim HP";
  if (t.includes("offline") || t.includes("toko") || t.includes("store") || t.includes("langsung")) return "Offline Store";
  if (t.includes("online") || t.includes("website") || t.includes("web") || t.includes("beli online")) return "Online Store";
  return null;
}

function parseNumber(text: string): number | null {
  const match = text.match(/(\d+)/);
  if (match) return parseInt(match[1]);
  return null;
}

// Auto-correct common city typos
function normalizeCity(city: string): string {
  const cityMap: Record<string, string> = {
    'shenzn': 'Shenzhen',
    'shenzen': 'Shenzhen',
    'guangzou': 'Guangzhou',
    'guangzhou': 'Guangzhou',
    'gzhou': 'Guangzhou',
    'beijin': 'Beijing',
    'beijing': 'Beijing',
    'bj': 'Beijing',
    'shanghai': 'Shanghai',
    'hangzhou': 'Hangzhou',
    'nanjing': 'Nanjing',
    'tokyo': 'Tokyo',
    'osaka': 'Osaka',
    'nagoya': 'Nagoya',
  };
 const normalized = city.toLowerCase().trim();
  return cityMap[normalized] || city;
}

// Find nearest supplier/agent based on city
async function findNearestSupplier(city: string, country: string) {
  try {
    const suppliers = await db.select().from(suppliersTable)
      .where(eq(suppliersTable.country, country));

    if (suppliers.length === 0) return null;

    // Simple matching: find supplier whose location matches or contains city name
    const cityLower = city.toLowerCase();
    const match = suppliers.find(s =>
      s.location.toLowerCase().includes(cityLower) ||
      cityLower.includes(s.location.toLowerCase())
    );

    return match || suppliers[0]; // Return match or first supplier
  } catch {
    return null;
  }
}

// Build detailed response for missing fields
function buildMissingFieldsResponse(missing: string[]): string {
  if (missing.length === 0) return "";

  const listItems = missing.map((item, i) => `${i + 1}. ${item}`).join("\n");

  return `\n\nInfo yang masih kurang:\n${listItems}\n\nSilakan lengkapi info di atas ya!`;
}

// Build confirmation summary
function buildSummary(data: JastiperSession["data"]): string {
  return `Semua data sudah lengkap!

Ringkasan Batch Jastiper:

Nama: ${data.name}${data.profileCode ? ` (${data.profileCode})` : ''}
Negara: ${data.destination}
Kota: ${data.city}
Berangkat: ${data.departureDate}
Pulang: ${data.returnDate}
Metode: ${data.procurementMethod}
Unit: ${data.unitQuantity} unit

Klik "Proses & Simpan Data" untuk menyimpan! 😊`;
}

router.post("/ai/parse", async (req, res): Promise<void> => {
  const parsed = ParseJastiperTextBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  if (!OPENROUTER_API_KEY) {
    res.status(500).json({ error: "OPENROUTER_API_KEY is not configured" });
    return;
  }

  const userText = parsed.data.text.trim();
  // Create unique session ID per browser/tab using a simple counter or random ID
  const sessionId = req.headers["x-session-id"] as string || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const session = getOrCreateSession(sessionId);

  // Reset command
  if (/^(mulai|baru|reset|clear|ulangi)/i.test(userText)) {
    resetSession(sessionId);
    res.json({
      reply: "Oke, kita mulai dari awal! 🔄\n\nSaya siap membantu mencatat batch jastiper baru. Berikan informasi berikut:\n\n1. Nama jastiper\n2. Negara tujuan (China/Jepang)\n3. Kota tujuan\n4. Tanggal berangkat\n5. Tanggal pulang\n6. Metode pengiriman (Kirim HP/Offline Store/Online Store)\n7. Jumlah unit yang dibawa\n\nSilakan ketik semua info yang kamu punya!",
      isComplete: false,
      parsed: { ...session.data },
      reset: true,
    });
    return;
  }

  // First message - show all required info
  if (!session.hasStartedConversation) {
    // Check if first message already contains key data
    const hasName = /([A-Za-z]{2,30})\s+(mau|ke|di)/i.test(userText) || /^(adit|andi|budi|cici|dian|eka|fani|gita|hadi|iris|joko|kiki|lisa|mila|nisa|ono|putu|rina|santi|tia|umar|vina|wati|xena|yani|zara)/i.test(userText);
    const hasCountry = /ke\s*(china|jepang|cina|nippon|japan)/i.test(userText);

    if (hasName && hasCountry) {
      // Skip welcome message, go straight to extraction
      session.hasStartedConversation = true;
    } else {
      // Show welcome message
      session.hasStartedConversation = true;
      res.json({
        reply: `Halo! 👋 Saya asisten Jastiper AI.

Saya akan bantu mencatat batch jastiper baru. Berikan informasi berikut:

DATA YANG DIPERLUKAN:

1. Nama jastiper
2. Negara tujuan (China/Jepang)
3. Kota tujuan
4. Tanggal berangkat (DD/MM/YYYY)
5. Tanggal pulang (DD/MM/YYYY)
6. Metode pengiriman (Kirim HP / Offline Store / Online Store)
7. Jumlah unit yang dibawa

Silakan ketik semua info yang kamu punya, boleh sekaligus atau satu per satu! 😊`,
        isComplete: false,
        parsed: { ...session.data },
        waitingForData: true,
      });
      return;
    }
  }

  // If session has data but user sends random text, check if we should reset
  const hasAnyData = session.data.name || session.data.destination;
  const isRandomText = userText.length < 10 && !/ke\s/i.test(userText) && !/mau\s/i.test(userText);

  if (hasAnyData && isRandomText && !session.data.city && !session.data.departureDate) {
    // User might be starting fresh with random text, reset session
    resetSession(sessionId);
    session.hasStartedConversation = true;
    res.json({
      reply: `Halo! 👋 Saya asisten Jastiper AI.

Saya akan bantu mencatat batch jastiper baru. Berikan informasi berikut:

DATA YANG DIPERLUKAN:

1. Nama jastiper
2. Negara tujuan (China/Jepang)
3. Kota tujuan
4. Tanggal berangkat (DD/MM/YYYY)
5. Tanggal pulang (DD/MM/YYYY)
6. Metode pengiriman (Kirim HP / Offline Store / Online Store)
7. Jumlah unit yang dibawa

Silakan ketik semua info yang kamu punya, boleh sekaligus atau satu per satu! 😊`,
      isComplete: false,
      parsed: { ...session.data },
      waitingForData: true,
    });
    return;
  }

  // Extract data from user text using AI
  let extractedData: any = {
    negara: null,
    kota: null,
    berangkat: null,
    pulang: null,
    metode: null,
    unit: null,
  };

  try {
    const aiPrompt = `
Kamu adalah asisten yang membantu mencatat data jastiper.

Pesan user: "${userText}"

Ekstrak SEMUA informasi dari pesan user. Cari:
- Nama jastiper (nama orang)
- Negara (China/Jepang)
- Kota tujuan
- Tanggal berangkat (DD/MM/YYYY)
- Tanggal pulang (DD/MM/YYYY)
- Metode pengiriman (Kirim HP/Offline Store/Online Store)
- Jumlah unit (angka)

Jawab HANYA dalam JSON valid, tanpa markdown:
{"nama": "string/null", "negara": "string/null", "kota": "string/null", "berangkat": "DD/MM/YYYY/null", "pulang": "DD/MM/YYYY/null", "metode": "string/null", "unit": angka/null}
`;

    const aiRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Jastiper Tracker"
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: aiPrompt }],
        max_tokens: 200,
        temperature: 0.1,
      }),
    });

    const aiData = await aiRes.json() as any;
    let content = aiData.choices?.[0]?.message?.content || "{}";
    content = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    extractedData = JSON.parse(content);
  } catch (err) {
    console.error("AI extraction error:", err);
  }

  // Also try local parsing as backup
  const dateParsed = parseNaturalDate(userText);
  if (dateParsed && !session.data.departureDate && !session.data.returnDate) {
    // If both dates empty, assume it's departure date
    if (!session.data.departureDate) extractedData.berangkat = dateParsed;
  }

  const countryParsed = normalizeCountry(userText);
  if (countryParsed) extractedData.negara = countryParsed;

  const methodParsed = normalizeMethod(userText);
  if (methodParsed) extractedData.metode = methodParsed;

  const unitParsed = parseNumber(userText);
  if (unitParsed) extractedData.unit = unitParsed;

  // Extract name if not set
  if (!session.data.name || session.data.nameConfirmed !== true) {
    const namePatterns = [
      /(?:nama[:\s]+)([A-Za-z\s]{2,30})/i,
      /(?:jastiper[:\s]+)([A-Za-z\s]{2,30})/i,
      /^([A-Za-z]{2,30})(?:\s|$|\s+mau|\s+ke)/i,
    ];

    for (const pattern of namePatterns) {
      const match = userText.match(pattern);
      if (match && match[1]) {
        let name = match[1].trim().split(/\s+/)[0];
        if (name.length >= 2) {
          name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
          extractedData.nama = name;
          break;
        }
      }
    }

    if (extractedData.nama && !session.data.name) {
      session.data.name = extractedData.nama;

      // Check database for existing jastiper
      try {
        const profiles = await db.select().from(jastiperProfilesTable)
          .where(ilike(jastiperProfilesTable.name, `%${extractedData.nama}%`));

        if (profiles.length > 0) {
          const profile = profiles[0];
          const batches = await db.select({ val: count() }).from(jastiperBatchesTable)
            .where(eq(jastiperBatchesTable.profileId, profile.id));

          session.data.profileId = profile.id;
          session.data.profileCode = profile.jastiperCode;
          session.data.batchCount = batches[0].val;
          session.data.nameConfirmed = true;
        } else {
          session.data.nameConfirmed = true;
        }
      } catch (err) {
        console.error("DB error:", err);
        session.data.nameConfirmed = true;
      }
    }
  }

  // Update session with extracted data
  if (extractedData.negara && !session.data.destination) {
    const country = normalizeCountry(extractedData.negara);
    if (country) {
      session.data.destination = country;
    } else {
      res.json({
        reply: `Maaf, saat ini hanya negara China dan Jepang yang tersedia.\n\nSilakan ulangi dengan menyebutkan negara yang dituju: China atau Jepang.`,
        isComplete: false,
        parsed: { ...session.data },
      });
      return;
    }
  }

  if (extractedData.kota && !session.data.city) {
    const correctedCity = normalizeCity(extractedData.kota);
    session.data.city = correctedCity;
  }

  if (extractedData.berangkat && !session.data.departureDate) {
    session.data.departureDate = extractedData.berangkat;
  }

  if (extractedData.pulang && !session.data.returnDate) {
    session.data.returnDate = extractedData.pulang;
  }

  if (extractedData.metode && !session.data.procurementMethod) {
    const method = normalizeMethod(extractedData.metode);
    if (method) session.data.procurementMethod = method;
  }

  if (extractedData.unit && !session.data.unitQuantity) {
    session.data.unitQuantity = extractedData.unit;
  }

  // If method is "Kirim HP", suggest nearest supplier
  let supplierSuggestion = "";
  if (session.data.procurementMethod === "Kirim HP" && session.data.city && session.data.destination) {
    const supplier = await findNearestSupplier(session.data.city, session.data.destination);
    if (supplier) {
      supplierSuggestion = `\n📍 Rekomendasi Agen: ${supplier.name} (${supplier.location})`;
    }
  }

  // Check for missing fields
  const missing = getMissingFields(session.data);

  if (missing.length === 0) {
    // All data complete!
    res.json({
      reply: buildSummary(session.data),
      isComplete: true,
      parsed: { ...session.data },
    });
    return;
  }

  // Some data is missing - show what's missing
  let reply = "Saya sudah mencatat info berikut:\n\n";

  if (session.data.name) {
    const note = session.data.batchCount ? ` (sudah ikut jastip ${session.data.batchCount} kali)` : " (jastiper baru)";
    reply += `✅ Nama: ${session.data.name}${note}\n`;
  }
  if (session.data.destination) reply += `✅ Negara: ${session.data.destination}\n`;
  if (session.data.city) reply += `✅ Kota: ${session.data.city}\n`;
  if (session.data.departureDate) reply += `✅ Berangkat: ${session.data.departureDate}\n`;
  if (session.data.returnDate) reply += `✅ Pulang: ${session.data.returnDate}\n`;
  if (session.data.procurementMethod) reply += `✅ Metode: ${session.data.procurementMethod}\n`;
  if (session.data.unitQuantity) reply += `✅ Unit: ${session.data.unitQuantity} unit\n`;

  reply += buildMissingFieldsResponse(missing);
  reply += supplierSuggestion;

  res.json({
    reply,
    isComplete: false,
    parsed: { ...session.data },
    missingFields: missing,
  });
});

router.post("/ai/reset", async (req, res): Promise<void> => {
  const sessionId = req.body?.sessionId || "default";
  sessions.delete(sessionId);
  res.json({ success: true });
});

// Recommend logistics/sender based on city
router.post("/ai/recommend-logistics", async (req, res): Promise<void> => {
  const { city } = req.body;

  if (!city) {
    res.status(400).json({ error: "City is required" });
    return;
  }

  const cityLower = city.toLowerCase();

  // Simple recommendation logic based on city
  const recommendations: Record<string, { recommendedSender: string; reason: string }> = {
    'guangzhou': {
      recommendedSender: "Alika - Guangzhou",
      reason: "Alika memiliki gudang di Guangzhou, paling dekat untuk pengiriman dari kota ini."
    },
    'shenzhen': {
      recommendedSender: "Alika - Guangzhou",
      reason: "Alika berada di area Shenzhen-Guangzhou, pengiriman paling cepat."
    },
    'nanjing': {
      recommendedSender: "Isna - Nanjing",
      reason: "Isna berlokasi di Nanjing, cocok untuk pengiriman dari kota ini."
    },
    'beijing': {
      recommendedSender: "Isna - Nanjing",
      reason: "Isna memiliki jaringan ke Beijing via Nanjing hub."
    },
    'shanghai': {
      recommendedSender: "Isna - Nanjing",
      reason: "Isna dapat menjangkau Shanghai dengan cepat via jalur Shanghai-Nanjing."
    },
  };

  // Find matching recommendation
  let recommendation = recommendations[cityLower];

  if (!recommendation) {
    // Default recommendation
    recommendation = {
      recommendedSender: "Alika - Guangzhou",
      reason: "Rekomendasi default: Alika adalah agen utama dengan jangkauan terluas di China."
    };
  }

  res.json(recommendation);
});

export default router;