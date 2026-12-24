import "dotenv/config";
import * as fs from "node:fs";
import * as path from "node:path";
import TelegramBot from "node-telegram-bot-api";
import {
  getSession,
  updateSession,
  resetSession,
  deleteSession,
} from "./sessions.js";
import {
  login,
  getProfiles,
  createProfile,
  findProfileByName,
  checkEmail,
  identifyJastiperLama,
  parseJastiperBaruFullForm,
  parseAndValidateBatch,
  createBatch,
  tryCreateBatch,
  deleteBatch,
  getNextBatchOrder,
  getBatches,
  getBatchBySeq,
  getBatchDetail,
  addCost,
  getCosts,
  getIphoneModels,
  parseUnitData,
  applyCorrectionsToUnits,
  fixBatchCode,
  fixEmailTypo,
  type BatchDetail,
  type PendingUnitData,
} from "./api.js";
import { TEMPLATES } from "./templates.js";

// ─── Single instance guard ───────────────────────────────────────────────────
const PID_FILE = path.join(process.cwd(), ".bot.pid");
try {
  if (fs.existsSync(PID_FILE)) {
    const oldPid = parseInt(fs.readFileSync(PID_FILE, "utf-8").trim(), 10);
    try { process.kill(oldPid, 0); } catch { /* stale PID, safe */ }
  }
  fs.writeFileSync(PID_FILE, String(process.pid));
} catch { /* ignore */ }

// Cleanup PID file on exit
process.on("exit", () => {
  try { fs.unlinkSync(PID_FILE); } catch { /* ignore */ }
});

const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN!, { polling: true });

const MD = { parse_mode: "HTML" as const };

// Anti-duplicate: track recently processed message IDs
const processedMsgs = new Set<number>();
const processedCallbacks = new Set<string>();
const DEBOUNCE_MS = 2000;

function markProcessed(msgId: number) {
  processedMsgs.add(msgId);
  setTimeout(() => processedMsgs.delete(msgId), DEBOUNCE_MS);
}

function isAlreadyProcessed(msgId: number): boolean {
  return processedMsgs.has(msgId);
}

/**
 * Atomically claim a callback slot. Returns false if already claimed by another
 * concurrent request (should be ignored). Returns true if this call owns it.
 */
function tryClaimCallback(key: string): boolean {
  if (processedCallbacks.has(key)) return false;
  processedCallbacks.add(key);
  setTimeout(() => processedCallbacks.delete(key), DEBOUNCE_MS);
  return true;
}

// ─── Pending confirmation ─────────────────────────────────────────────────────

interface PendingBatch {
  chatId: number;
  parsedBatch: {
    negara: string;
    kota: string;
    tanggal_berangkat: string;
    tanggal_kepulangan: string;
    metode: string;
    offlineStoreName?: string;
    onlineStoreName?: string;
    shippedBy?: string;
    kuota: number;
  };
  token: string;
  profileId: number;
  isNewJastiper: boolean;
  profileName?: string;
  profileWhatsapp?: string;
  profileInstagram?: string;
  corrections: string[];
  duplicateExistingCode?: string;
  jastiperName?: string;
}

let pendingBatch: PendingBatch | null = null;
let pendingUnitData: PendingUnitData | null = null;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function hasValidToken(s: ReturnType<typeof getSession>["state"]) {
  return "token" in s && typeof (s as { token: string }).token === "string";
}

function isAuth(s: ReturnType<typeof getSession>["state"]) {
  return s.stage === "authenticated" || s.stage === "biaya_unit_input" || s.stage === "biaya_cari" || s.stage === "biaya_lain_input" || s.stage === "pajak_tipe" || s.stage === "pajak_unit";
}

function getAuthEmail(s: ReturnType<typeof getSession>["state"]): string {
  if (s.stage === "authenticated") return s.email;
  if (s.stage === "biaya_unit_input" || s.stage === "biaya_cari" || s.stage === "biaya_lain_input" || s.stage === "pajak_tipe" || s.stage === "pajak_unit") return s.email ?? "User";
  return "";
}

function getAuthToken(s: ReturnType<typeof getSession>["state"]): string | null {
  if (s.stage === "authenticated" || s.stage === "biaya_unit_input" || s.stage === "biaya_cari" || s.stage === "biaya_lain_input") return s.token;
  return null;
}

// Decode email from JWT token (payload is base64url)
function getEmailFromToken(token: string): string {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
    const decoded = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return decoded.email ?? "User";
  } catch {
    return "User";
  }
}

// Convert DD/MM/YYYY → YYYY-MM-DD for PostgreSQL
function toIsoDate(input: string): string {
  const parts = input.trim().split("/");
  if (parts.length === 3) {
    const [d, m, y] = parts;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // Already ISO or other format — pass through
  return input;
}

// Normalize procurement method for DB
function normalizeMethod(method: string): string {
  const m = method.toLowerCase();
  if (m.includes("offline") && m.includes("online")) return "Offline + Online Store";
  if (m.includes("kirim") && m.includes("offline")) return "Kirim HP + Offline Store";
  if (m.includes("kirim") && m.includes("online")) return "Kirim HP + Online Store";
  if (m.includes("kirim hp") || m.includes("kirim")) return "Kirim HP";
  if (m.includes("offline")) return "Offline Store";
  if (m.includes("online")) return "Online Store";
  return method;
}

async function sendMenu(chatId: number, email: string) {
  const kb = [
    [{ text: "📦 BATCH BARU", callback_data: "menu_batch" }],
    [{ text: "💰 TAMBAH BIAYA", callback_data: "menu_biaya" }],
    [{ text: "📊 REKAP PRODUK", callback_data: "menu_rekap" }],
    [{ text: "🧾 BUAT INVOICE", callback_data: "menu_invoice" }],
  ];
  await bot.sendMessage(chatId, TEMPLATES.mainMenu(email), {
    ...MD,
    reply_markup: { inline_keyboard: kb },
  });
}

function formatBatchSummary(b: {
  negara: string;
  kota: string;
  tanggal_berangkat: string;
  tanggal_kepulangan: string;
  metode: string;
  offlineStoreName?: string;
  onlineStoreName?: string;
  shippedBy?: string;
  kuota: number;
  corrections?: string[];
}): string {
  const lines: string[] = [];
  lines.push(`🌍 <b>Negara:</b> ${b.negara}`);
  lines.push(`🏙️ <b>Kota:</b> ${b.kota}`);
  lines.push(`📅 <b>Berangkat:</b> ${b.tanggal_berangkat}`);
  lines.push(`📅 <b>Pulang:</b> ${b.tanggal_kepulangan}`);
  lines.push(`🛒 <b>Metode:</b> ${b.metode}`);
  if (b.offlineStoreName) lines.push(`🏪 <b>Store:</b> ${b.offlineStoreName}`);
  if (b.onlineStoreName) lines.push(`🛍️ <b>Platform:</b> ${b.onlineStoreName}`);
  if (b.shippedBy) lines.push(`📦 <b>Pengirim:</b> ${b.shippedBy}`);
  lines.push(`📦 <b>Kuota:</b> ${b.kuota} unit`);
  if (b.corrections && b.corrections.length > 0) {
    lines.push(`\n🔧 <b>Perbaikan AI:</b>`);
    b.corrections.forEach(c => lines.push(`• ${c}`));
  }
  return lines.join("\n");
}

// ─── Message handler ──────────────────────────────────────────────────────────

bot.on("message", async (msg) => {
  if (!msg.text) return;
  console.log(`[MSG] chat=${msg.chat.id} msgId=${msg.message_id} text="${msg.text}"`);
  const chatId = msg.chat.id;

  // Anti-duplicate: ignore if this message was recently processed
  if (isAlreadyProcessed(msg.message_id)) return;
  markProcessed(msg.message_id);

  const session = getSession(chatId);
  const text = msg.text.trim();

  // ── Commands ──────────────────────────────────────────────────────────────
  if (text.startsWith("/")) {
    const cmd = text.split(" ")[0].toLowerCase();

    if (cmd === "/start") {
      console.log(`[CMD] /start chat=${chatId} stage=${session.state.stage}`);
      if (isAuth(session.state)) {
        await sendMenu(chatId, getAuthEmail(session.state));
      } else if (
        session.state.stage === "awaiting_login_email" ||
        session.state.stage === "awaiting_login_password"
      ) {
        // Already in login flow — don't spam or reset
      } else {
        updateSession(chatId, { stage: "awaiting_login_email" });
        await bot.sendMessage(chatId, TEMPLATES.loginPrompt, MD);
      }
      return;
    }

    if (cmd === "/login") {
      if (isAuth(session.state)) {
        await sendMenu(chatId, getAuthEmail(session.state));
      } else if (
        session.state.stage === "awaiting_login_email" ||
        session.state.stage === "awaiting_login_password"
      ) {
        // Already in login flow
      } else {
        updateSession(chatId, { stage: "awaiting_login_email" });
        await bot.sendMessage(chatId, TEMPLATES.loginPrompt, MD);
      }
      return;
    }

    if (cmd === "/logout") {
      deleteSession(chatId);
      pendingBatch = null;
      pendingUnitData = null;
      await bot.sendMessage(chatId, TEMPLATES.logoutSuccess, MD);
      return;
    }

    if (cmd === "/cancel") {
      resetSession(chatId);
      pendingBatch = null;
      pendingUnitData = null;
      await bot.sendMessage(chatId, TEMPLATES.cancelSuccess, MD);
      return;
    }

    if (cmd === "/menu") {
      if (isAuth(session.state)) {
        await sendMenu(chatId, getAuthEmail(session.state));
      } else {
        await bot.sendMessage(chatId, TEMPLATES.notAuthenticated, MD);
      }
      return;
    }

    // Skip unknown commands during active flows
    const activeFlows = [
      "awaiting_login_email",
      "awaiting_login_password",
      "jb_nama",
      "jl_cari",
      "jl_batch",
      "biaya_cari",
      "biaya_unit_input",
    ];
    if (activeFlows.includes(session.state.stage)) return;

    await bot.sendMessage(chatId, TEMPLATES.unknownCommand(text), MD);
    return;
  }

  // ─── Auth: email stage ────────────────────────────────────────────────
  if (session.state.stage === "awaiting_login_email") {
    if (!text.includes("@")) {
      await bot.sendMessage(chatId, "❌ Email tidak valid. Masukkan email yang benar:");
      return;
    }

    // Step 1: AI fix email typo
    const originalEmail = text.toLowerCase();
    const fixedEmail = await fixEmailTypo(originalEmail);
    const emailToCheck = fixedEmail !== originalEmail ? fixedEmail : originalEmail;

    const emailResult = await checkEmail(emailToCheck);
    console.log(`[AUTH] checkEmail("${emailToCheck}") = ${emailResult.exists}`);

    if (!emailResult.exists) {
      // If AI corrected the email, show it to the user
      const correctionMsg = fixedEmail !== originalEmail
        ? `\n\n💡 <b>AI memperbaiki:</b> <code>${originalEmail}</code> → <code>${fixedEmail}</code>`
        : "";
      await bot.sendMessage(chatId,
        `<b>❌ Email tidak ditemukan</b>${correctionMsg}\n\n<code>${emailToCheck}</code> tidak terdaftar di sistem.\n\nMasukkan email yang sudah terdaftar:`, MD);
      return;
    }

    updateSession(chatId, { stage: "awaiting_login_password", email: emailToCheck, attempts: 0 });
    await bot.sendMessage(chatId, TEMPLATES.loginPasswordPrompt(emailToCheck), MD);
    return;
  }

  // ─── Auth: password stage ─────────────────────────────────────────────
  if (session.state.stage === "awaiting_login_password") {
    try { if (msg.message_id) await bot.deleteMessage(chatId, msg.message_id); } catch { /* ignore */ }
    const attempts = (session.state as { attempts?: number }).attempts ?? 0;

    try {
      const result = await login(session.state.email, text);
      updateSession(chatId, {
        stage: "authenticated",
        userId: result.user.id,
        email: result.user.email,
        token: result.token,
      });
      await bot.sendMessage(chatId, TEMPLATES.loginSuccess(result.user.email), MD);
      await sendMenu(chatId, result.user.email);
    } catch (err) {
      const errMsg = String((err as Error).message);
      if (errMsg === "AUTH_FAILED") {
        const remaining = 2 - attempts;
        if (remaining > 0) {
          updateSession(chatId, {
            stage: "awaiting_login_password",
            email: session.state.email,
            attempts: attempts + 1,
          });
          await bot.sendMessage(chatId,
            `<b>❌ Password salah.</b>\nSisa percobaan: <b>${remaining}x</b>\n\nMasukkan password kamu:`, MD);
        } else {
          await bot.sendMessage(chatId,
            `<b>❌ Password salah 3x.</b>\n\nKetik /start untuk login ulang.`, MD);
          resetSession(chatId);
        }
        return;
      }
      // Unknown error
      const remaining = 2 - attempts;
      if (remaining > 0) {
        updateSession(chatId, {
          stage: "awaiting_login_password",
          email: session.state.email,
          attempts: attempts + 1,
        });
        await bot.sendMessage(chatId,
          `<b>❌ Login gagal.</b>\nSisa percobaan: <b>${remaining}x</b>\n\nMasukkan password kamu:`, MD);
      } else {
        await bot.sendMessage(chatId,
          `<b>❌ Login gagal 3x.</b>\n\nKetik /start untuk login ulang.`, MD);
        resetSession(chatId);
      }
    }
    return;
  }

  // ─── JB_NAMA: collect full form (profile + batch) ──────────────────────
  if (session.state.stage === "jb_nama") {
    const msgSending = await bot.sendMessage(chatId, "🔍 AI memproses & memvalidasi...", MD);
    const result = await parseJastiperBaruFullForm(text);

    if (!result.valid) {
      await bot.editMessageText(
        TEMPLATES.aiFormIncomplete(result.issues),
        { chat_id: chatId, message_id: msgSending.message_id, ...MD }
      );
      return;
    }

    pendingBatch = {
      chatId,
      parsedBatch: {
        negara: result.negara,
        kota: result.kota,
        tanggal_berangkat: result.tanggal_berangkat,
        tanggal_kepulangan: result.tanggal_kepulangan,
        metode: result.metode,
        offlineStoreName: result.offlineStoreName,
        onlineStoreName: result.onlineStoreName,
        shippedBy: result.shippedBy,
        kuota: result.kuota,
      },
      token: session.state.token,
      profileId: 0,
      isNewJastiper: true,
      profileName: result.name,
      profileWhatsapp: result.whatsapp,
      profileInstagram: result.instagram,
      corrections: result.corrections ?? [],
    };

    // Format profile
    const profileBlock = `<b>Nama:</b> ${result.name}${result.whatsapp ? `\n<b>WA:</b> ${result.whatsapp}` : ""}${result.instagram ? `\n<b>IG:</b> @${result.instagram}` : ""}`;

    // Format batch
    const b = result;
    const batchBlock = `<b>Negara:</b> ${b.negara}
<b>Kota:</b> ${b.kota}
<b>Berangkat:</b> ${b.tanggal_berangkat}
<b>Pulang:</b> ${b.tanggal_kepulangan}
<b>Metode:</b> ${b.metode}${b.offlineStoreName ? `\n<b>Store:</b> ${b.offlineStoreName}` : ""}${b.onlineStoreName ? `\n<b>Platform:</b> ${b.onlineStoreName}` : ""}${b.shippedBy ? `\n<b>Pengirim:</b> ${b.shippedBy}` : ""}
<b>Kuota:</b> ${b.kuota} unit`;

    // Pesan 1: hasil data (replace loading message)
    await bot.editMessageText(
      `<b>Data sudah diproses.</b>\n\n${profileBlock}\n\n${batchBlock}`,
      { chat_id: chatId, message_id: msgSending.message_id, ...MD }
    );

    // Pesan 2: perbaikan + tombol konfirmasi
    let correctionsText = "";
    if (result.corrections && result.corrections.length > 0) {
      correctionsText = `\n<b>Perbaikan AI:</b>\n${result.corrections.map(c => `• ${c}`).join("\n")}`;
    }
    await bot.sendMessage(chatId,
      `${correctionsText}\n\nSimpan data ini?`,
      {
        ...MD,
        reply_markup: {
          inline_keyboard: [
            [{ text: "YA - Simpan", callback_data: "confirm_ya" }],
            [{ text: "TIDAK - Ulangi", callback_data: "confirm_tidak" }],
          ],
        },
      }
    );
    return;
  }

  // ─── JL_CARI: search jastiper lama ───────────────────────────────────
  if (session.state.stage === "jl_cari") {
    const msgSending = await bot.sendMessage(chatId, "🔍 Mencari jastiper...", MD);
    const result = await identifyJastiperLama(text, session.state.profiles, session.state.token);

    if (!result.found) {
      await bot.editMessageText(
        TEMPLATES.jastiperLamaTidakDitemukan(text),
        { chat_id: chatId, message_id: msgSending.message_id, ...MD }
      );
      return;
    }

    updateSession(chatId, {
      stage: "jl_batch",
      profileId: result.profileId,
      jastiperName: result.name,
      batchCode: result.lastBatchCode,
      token: session.state.token,
      userId: session.state.userId,
    });
    // Hapus pesan "Mencari jastiper..."
    try { await bot.deleteMessage(chatId, msgSending.message_id); } catch { /* ignore */ }
    // Pesan 1: header + form + tombol salin
    await bot.sendMessage(chatId,
      `${TEMPLATES.jastiperLamaDitemukan(result.name, result.lastBatchCode)}\n${TEMPLATES.jastiperLamaStep2_form}`,
      {
        ...MD,
        reply_markup: {
          inline_keyboard: [
            [{ text: "📋 Salin Form", callback_data: "salin_form_jl" }],
          ],
        },
      }
    );
    // Pesan 2: panduan
    await bot.sendMessage(chatId, TEMPLATES.jastiperLamaStep2_guide, MD);
    return;
  }

  // ─── JL_BATCH: collect + validate batch data for lama ─────────────────
  if (session.state.stage === "jl_batch") {
    const msgSending = await bot.sendMessage(chatId, TEMPLATES.aiValidating, MD);
    const result = await parseAndValidateBatch(text, {
      isNewJastiper: false,
      jastiperName: session.state.jastiperName,
    });

    if (!result.valid) {
      await bot.editMessageText(
        TEMPLATES.aiFormIncomplete(result.issues),
        { chat_id: chatId, message_id: msgSending.message_id, ...MD }
      );
      return;
    }

    pendingBatch = {
      chatId,
      parsedBatch: {
        negara: result.negara,
        kota: result.kota,
        tanggal_berangkat: result.tanggal_berangkat,
        tanggal_kepulangan: result.tanggal_kepulangan,
        metode: result.metode,
        offlineStoreName: result.offlineStoreName,
        onlineStoreName: result.onlineStoreName,
        shippedBy: result.shippedBy,
        kuota: result.kuota,
      },
      token: session.state.token,
      profileId: session.state.profileId,
      isNewJastiper: false,
      corrections: result.corrections ?? [],
    };

    const b = result;
    const batchBlock = `<b>Negara:</b> ${b.negara}
<b>Kota:</b> ${b.kota}
<b>Berangkat:</b> ${b.tanggal_berangkat}
<b>Pulang:</b> ${b.tanggal_kepulangan}
<b>Metode:</b> ${b.metode}${b.offlineStoreName ? `\n<b>Store:</b> ${b.offlineStoreName}` : ""}${b.onlineStoreName ? `\n<b>Platform:</b> ${b.onlineStoreName}` : ""}${b.shippedBy ? `\n<b>Pengirim:</b> ${b.shippedBy}` : ""}
<b>Kuota:</b> ${b.kuota} unit`;

    // Pesan 1: hasil data (replace loading message)
    await bot.editMessageText(
      `<b>Data sudah diproses.</b>\n\n${batchBlock}`,
      { chat_id: chatId, message_id: msgSending.message_id, ...MD }
    );

    // Pesan 2: perbaikan + tombol konfirmasi
    let correctionsText = "";
    if (result.corrections && result.corrections.length > 0) {
      correctionsText = `\n<b>Perbaikan AI:</b>\n${result.corrections.map(c => `• ${c}`).join("\n")}`;
    }
    await bot.sendMessage(chatId,
      `${correctionsText}\n\nSimpan data ini?`,
      {
        ...MD,
        reply_markup: {
          inline_keyboard: [
            [{ text: "YA - Simpan", callback_data: "confirm_ya" }],
            [{ text: "TIDAK - Ulangi", callback_data: "confirm_tidak" }],
          ],
        },
      }
    );
    return;
  }

  // ─── BIAYA_CARI: user types batch code from menu ──────────────────────
  if (session.state.stage === "biaya_cari") {
    const rawCode = text.trim().toUpperCase();
    const state = session.state as { token: string };

    // Helper: check if error is auth expired
    const isAuthError = (err: unknown): boolean => {
      const msg = String((err as Error).message);
      return msg.includes("401") || msg.includes("AUTH_EXPIRED");
    };

    // Helper: fetch batch with auth check
    const tryGetBatch = async (code: string) => {
      const result = await getBatchBySeq(state.token, code);
      return result;
    };

    try {
      // Step 1: AI auto-correct the batch code input
      const msgAi = await bot.sendMessage(chatId, "🔍 AI memperbaiki kode batch...", MD);
      const correctedCode = await fixBatchCode(rawCode);
      await bot.deleteMessage(chatId, msgAi.message_id).catch(() => {});

      let batchDbId: number;
      let batchCode: string;
      let found = false;

      // Step 2: Try corrected code
      try {
        const resolved = await tryGetBatch(correctedCode);
        batchDbId = resolved.id;
        batchCode = resolved.batchCode;
        found = true;
        if (correctedCode !== rawCode) {
          await bot.sendMessage(chatId,
            `<b>🔍 Kode diperbaiki AI:</b> <code>${rawCode}</code> → <code>${correctedCode}</code>`,
            MD
          );
        }
      } catch (err) {
        if (isAuthError(err)) {
          resetSession(chatId);
          await bot.sendMessage(chatId,
            `<b>⚠️ Sesi login expired.</b>\n\nKetik /start untuk login ulang.`, MD);
          return;
        }
        // Step 3: Try raw input
        try {
          const resolved = await tryGetBatch(rawCode);
          batchDbId = resolved.id;
          batchCode = resolved.batchCode;
          found = true;
        } catch (err2) {
          if (isAuthError(err2)) {
            resetSession(chatId);
            await bot.sendMessage(chatId,
              `<b>⚠️ Sesi login expired.</b>\n\nKetik /start untuk login ulang.`, MD);
            return;
          }
          // Step 4: Try sequence number only
          const seqMatch = rawCode.match(/(\d+)$/);
          if (seqMatch) {
            const seqNum = parseInt(seqMatch[1], 10);
            try {
              const resolved = await tryGetBatch(String(seqNum));
              batchDbId = resolved.id;
              batchCode = resolved.batchCode;
              found = true;
              await bot.sendMessage(chatId,
                `<b>🔍 Kode diperbaiki:</b> <code>${rawCode}</code> → <code>${batchCode}</code>`,
                MD
              );
            } catch (err3) {
              if (isAuthError(err3)) {
                resetSession(chatId);
                await bot.sendMessage(chatId,
                  `<b>⚠️ Sesi login expired.</b>\n\nKetik /start untuk login ulang.`, MD);
                return;
              }
              await bot.sendMessage(chatId, TEMPLATES.biayaBatchNotFound(rawCode), MD);
              return;
            }
          } else {
            await bot.sendMessage(chatId, TEMPLATES.biayaBatchNotFound(rawCode), MD);
            return;
          }
        }
      }

      if (!found) {
        await bot.sendMessage(chatId, TEMPLATES.biayaBatchNotFound(rawCode), MD);
        return;
      }

      const batchSeq = parseInt(batchCode.split("-").pop() ?? "0", 10);
      let batch;
      try {
        batch = await getBatchDetail(state.token, batchSeq);
      } catch (err) {
        const errMsg = String((err as Error).message);
        if (errMsg.includes("401") || errMsg.includes("AUTH_EXPIRED")) {
          resetSession(chatId);
          await bot.sendMessage(chatId,
            `<b>⚠️ Sesi login expired.</b>\n\nKetik /start untuk login ulang.`, MD);
          return;
        }
        await bot.sendMessage(chatId, `Gagal memuat batch: ${errMsg}`, MD);
        return;
      }
      const greetingData = buildBiayaGreetingData(batch);

      updateSession(chatId, {
        stage: "biaya_unit_input",
        batchDbId,
        batchSeq,
        batchCode: batch.batchCode,
        token: state.token,
      });

      await bot.sendMessage(chatId,
        TEMPLATES.biayaGreeting(greetingData),
        {
          ...MD,
          reply_markup: {
            inline_keyboard: [
              [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
              [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${batchSeq}` }],
              [{ text: "← Kembali", callback_data: "menu_main" }],
            ],
          },
        }
      );
      return;
    } catch (err) {
      const errMsg = String((err as Error).message);
      if (errMsg.includes("401") || errMsg.includes("AUTH_EXPIRED")) {
        resetSession(chatId);
        await bot.sendMessage(chatId,
          `<b>⚠️ Sesi login expired.</b>\n\nKetik /start untuk login ulang.`, MD);
        return;
      }
      await bot.sendMessage(chatId, `Gagal mencari batch: ${errMsg}`, MD);
      return;
    }
  }

  // ─── BIAYA_UNIT_INPUT: interactive AI-guided unit input ─────────────────
  if (session.state.stage === "biaya_unit_input") {
    const state = session.state as {
      token: string;
      batchDbId: number;
      batchSeq: number;
      batchCode: string;
    };

    // Check if user confirmed save
    if (text.trim().toLowerCase() === "ya" || text.trim().toLowerCase() === "iya" || text.trim().toLowerCase() === "simpan" || text.trim().toLowerCase() === "save") {
      if (!pendingUnitData) {
        await bot.sendMessage(chatId, "Session expired. Kirim ulang data unit.", MD);
        return;
      }
      const msgSending = await bot.sendMessage(chatId, "Menyimpan...", MD);
      try {
        const results = await Promise.all(pendingUnitData.units.map(async (unit) => {
          const exRate = unit.exchangeRate && unit.exchangeRate > 0 ? unit.exchangeRate : 1;
          const idrAmt = unit.originalAmount * exRate;
          await addCost(state.token, {
            batchId: state.batchDbId,
            category: "unit",
            itemName: unit.itemName,
            amount: idrAmt,
            originalAmount: unit.originalAmount,
            exchangeRate: exRate,
            currency: unit.currency.toUpperCase(),
            quantity: 1,
            isPaid: unit.isPaid,
            paidAmount: unit.isPaid ? idrAmt : 0,
            imei: unit.imei || null,
            storeSource: unit.store || null,
          });
          return 1;
        }));
        const saved = results.reduce((a, b) => a + b, 0);
        pendingUnitData = null;
        await bot.editMessageText(
          `<b>✅ ${saved} unit berhasil disimpan!</b>\n\nBatch <code>${state.batchCode}</code> diupdate.`,
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );
        const batch = await getBatchDetail(state.token, state.batchSeq);
        const greetingData = buildBiayaGreetingData(batch);
        await bot.sendMessage(chatId,
          TEMPLATES.biayaGreeting(greetingData),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${state.batchSeq}` }],
                [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${state.batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
      } catch (err) {
        await bot.editMessageText(
          `<b>❌ Gagal menyimpan unit.</b>\n\n${(err as Error).message}`,
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );
        pendingUnitData = null;
      }
      return;
    }

    // Normal flow: parse user input
    const msgSending = await bot.sendMessage(chatId, "🔍 AI memvalidasi data...", MD);

    // Fetch iPhone models and parse
    const [iphoneModels, batchDetail] = await Promise.all([
      getIphoneModels(state.token),
      getBatchDetail(state.token, state.batchSeq),
    ]);

    const quota = batchDetail.totalUnit;
    const parseResult = await parseUnitData(text, quota, iphoneModels);

    await bot.deleteMessage(chatId, msgSending.message_id).catch(() => {});

    // CASE 1: Incomplete — missing units
    if (parseResult.status === "incomplete") {
      // Merge with existing pending data
      const existingUnits = pendingUnitData ? pendingUnitData.units : [];
      const newUnits = [...existingUnits];
      for (const u of parseResult.detectedUnits) {
        const idx = newUnits.findIndex(e => e.unitNum === u.unitNum);
        if (idx >= 0) {
          newUnits[idx] = u;
        } else {
          newUnits.push(u);
        }
      }

      const filledUnits = newUnits.map(u => u.unitNum);
      const missingUnits = Array.from({ length: quota }, (_, i) => i + 1).filter(n => !filledUnits.includes(n));

      const missingMsg = TEMPLATES.biayaMissingUnits(missingUnits, quota);
      if (missingUnits.length === 0) {
        // All units now filled — check for other issues
        const hasErrors = parseResult.errors.length > 0;
        if (hasErrors) {
          pendingUnitData = {
            batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
            batchCode: state.batchCode,
            quota,
            originalInput: text,
            units: newUnits,
            corrections: parseResult.corrections,
            errors: parseResult.errors,
            missingUnits: [],
            awaitingConfirm: false,
          };
          await bot.sendMessage(chatId,
            TEMPLATES.biayaUnitErrors(parseResult.errors),
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🔄 Kirim Ulang Data", callback_data: `biaya_unit:${state.batchSeq}` }],
                  [{ text: "← Kembali", callback_data: "menu_main" }],
                ],
              },
            }
          );
        } else {
          // All filled, no errors — show summary + confirm
          const unitsToSave = parseResult.corrections.length > 0
            ? applyCorrectionsToUnits(newUnits, parseResult.corrections)
            : newUnits;
          pendingUnitData = {
            batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
            batchCode: state.batchCode,
            quota,
            originalInput: text,
            units: unitsToSave,
            corrections: parseResult.corrections,
            errors: [],
            missingUnits: [],
            awaitingConfirm: false,
          };
          const summaryUnits = unitsToSave.map(u => ({
            unitNum: u.unitNum,
            itemName: u.itemName,
            harga: u.originalAmount,
            currency: u.currency,
            kurs: u.exchangeRate,
            isPaid: u.isPaid,
          }));
          await bot.sendMessage(chatId,
            TEMPLATES.biayaUnitValidasi(summaryUnits, state.batchCode, [], undefined),
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "✅ YA - Simpan", callback_data: "biaya_confirm_save" }],
                  [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${state.batchSeq}` }],
                  [{ text: "← Kembali", callback_data: "menu_main" }],
                ],
              },
            }
          );
        }
      } else {
        pendingUnitData = {
          batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
          batchCode: state.batchCode,
          quota,
          originalInput: text,
          units: newUnits,
          corrections: [],
          errors: parseResult.errors,
          missingUnits,
          awaitingConfirm: false,
        };
        await bot.sendMessage(chatId,
          `<b>⬜ Unit terisi: ${filledUnits.join(", ")}</b>\n\nYang belum terisi: <b>Unit ${missingUnits.join(", ")}</b>\n\nPilih aksi:`,
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: `💾 Simpan Unit ${filledUnits.join(", ")} dulu`, callback_data: "biaya_save_partial" }],
                [{ text: `🔄 Lanjut Isi Unit ${missingUnits[0]}`, callback_data: `biaya_continue_fill:${missingUnits[0]}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
      }
      return;
    }

    // CASE 2: Needs review (corrections or errors)
    if (parseResult.status === "needs_review") {
      const units = parseResult.detectedUnits;

      if (parseResult.errors.length > 0) {
        pendingUnitData = {
          batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
          batchCode: state.batchCode,
          quota,
          originalInput: text,
          units,
          corrections: parseResult.corrections,
          errors: parseResult.errors,
          missingUnits: parseResult.missingUnits,
          awaitingConfirm: false,
        };
        await bot.sendMessage(chatId,
          TEMPLATES.biayaUnitErrors(parseResult.errors),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔄 Kirim Ulang Data", callback_data: `biaya_unit:${state.batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      }

      if (parseResult.corrections.length > 0) {
        pendingUnitData = {
          batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
          batchCode: state.batchCode,
          quota,
          originalInput: text,
          units,
          corrections: parseResult.corrections,
          errors: [],
          missingUnits: parseResult.missingUnits,
          awaitingConfirm: false,
        };
        await bot.sendMessage(chatId,
          TEMPLATES.biayaUnitCorrections(parseResult.corrections),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "✅ YA - Terapkan", callback_data: "biaya_apply_correction" }],
                [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${state.batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      }
    }

    // CASE 3: Valid — show summary + confirm
    if (parseResult.status === "valid") {
      const unitsToSave = parseResult.corrections.length > 0
        ? applyCorrectionsToUnits(parseResult.detectedUnits, parseResult.corrections)
        : parseResult.detectedUnits;
      pendingUnitData = {
        batchDbId: state.batchDbId,
            batchSeq: state.batchSeq,
        batchCode: state.batchCode,
        quota,
        originalInput: text,
        units: unitsToSave,
        corrections: parseResult.corrections,
        errors: [],
        missingUnits: [],
        awaitingConfirm: false,
      };
      const summaryUnits = unitsToSave.map(u => ({
        unitNum: u.unitNum,
        itemName: u.itemName,
        harga: u.originalAmount,
        currency: u.currency,
        kurs: u.exchangeRate,
        isPaid: u.isPaid,
      }));
      await bot.sendMessage(chatId,
        TEMPLATES.biayaUnitValidasi(summaryUnits, state.batchCode),
        {
          ...MD,
          reply_markup: {
            inline_keyboard: [
              [{ text: "✅ YA - Simpan", callback_data: "biaya_confirm_save" }],
              [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${state.batchSeq}` }],
              [{ text: "← Kembali", callback_data: "menu_main" }],
            ],
          },
        }
      );
      return;
    }

    // Fallback: unrecognized
    await bot.sendMessage(chatId, TEMPLATES.biayaUnitEmptyInput(), MD);
    return;
  }

  // ─── PAJAK UNIT SELECTION ──────────────────────────────────────────
  if (session.state.stage === "pajak_unit") {
    const text = msg.text?.trim() ?? "";
    const s = session.state as {
      batchSeq: number; batchDbId: number; batchCode: string;
      token: string; pajakTipe: "bagi_rata" | "per_unit";
      negara: string; quota: number;
      units: Array<{ id: number; model: string | null; imei: string | null }>;
      unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null }>;
      email?: string; userId?: number;
      unitNums: number[];
    };

    // Helper: parse a field value from text
    const parseLine = (key: string) => {
      const regex = new RegExp(`${key}:\\s*(.+)`, "i");
      const match = text.match(regex);
      return match ? match[1].trim() : "";
    };
    const parseNum = (key: string) => {
      const val = parseLine(key);
      return val ? parseFloat(val.replace(/[^\d.]/g, "")) : 0;
    };

    // If unitNums already set → user sent format data
    if (s.unitNums.length > 0) {
      const nominal = parseNum("Nominal");
      const currency = parseLine("Currency") || "IDR";
      const kursRaw = parseLine("Kurs");
      const kurs = kursRaw ? parseFloat(kursRaw.replace(/[^\d.]/g, "")) : 1;
      const unitNums = s.unitNums;

      // Build item name: "Pajak Orang #N,#M"
      const itemName = "Pajak Orang #" + unitNums.join(",#");

      if (!nominal || nominal <= 0) {
        await bot.sendMessage(chatId, "❌ Nominal harus diisi dengan angka > 0.\n\nKirim ulang data:", MD);
        return;
      }

      let unitAmounts: Record<string, number> | null = null;

      // Map display unit numbers to actual DB IDs first
      // s.units = from unitsTable (has real DB ids); s.unitDetails = from costItems (no id field)
      // For cost-item-only batches, use unitCostIds (cost item IDs indexed by display position)
      const resolveDisplayUnitId = (displayNum: number): number => {
        if (s.units.length > 0) return s.units[displayNum - 1]?.id ?? displayNum;
        // Fallback: use unitCostIds (cost item IDs from costItems, indexed by display position)
        if ((s as any).unitCostIds && (s as any).unitCostIds.length >= displayNum) {
          return (s as any).unitCostIds[displayNum - 1] ?? displayNum;
        }
        return displayNum;
      };
      const unitIds = unitNums.map(n => resolveDisplayUnitId(n));

      if (s.pajakTipe === "per_unit") {
        unitAmounts = {};
        for (let i = 0; i < unitNums.length; i++) {
          const n = unitNums[i];
          const resolvedId = unitIds[i]; // use resolved DB ID as key
          const val = parseLine(`Harga #${n}`);
          if (val) {
            const amt = parseFloat(val.replace(/[^\d.]/g, ""));
            if (!isNaN(amt)) unitAmounts[String(resolvedId)] = amt;
          }
        }
        const totalPerUnit = Object.values(unitAmounts).reduce((a, b) => a + b, 0);
        if (totalPerUnit > nominal) {
          await bot.sendMessage(chatId,
            `❌ Total harga per unit (${totalPerUnit.toLocaleString("id-ID")}) > Nominal (${nominal.toLocaleString("id-ID")}).\n\nKirim ulang data:`, MD);
          return;
        }
      }

      // Build confirmation
      let confirmLines: string[];
      const currencyDisplay = currency !== "IDR" ? `${currency} ${nominal.toLocaleString("id-ID")}` : `Rp ${nominal.toLocaleString("id-ID")}`;
      const kursDisplay = currency !== "IDR" ? ` (Kurs: ${kurs})` : "";

      if (s.pajakTipe === "per_unit") {
        const totalPerUnit = Object.values(unitAmounts!).reduce((a, b) => a + b, 0);
        confirmLines = [
          `<b>🏛️ PAJAK & BEA — PER UNIT</b>`,
          ``,
          `Unit: ${unitNums.map(n => `#${n}`).join(", ")}`,
          `💰 Nominal: ${currencyDisplay}${kursDisplay}`,
          ``,
          `<b>Per Unit:</b>`,
          ...Object.entries(unitAmounts!).map(([n, amt]) => `  #${n}: Rp ${amt.toLocaleString("id-ID")}`),
          ``,
          `Total: Rp ${totalPerUnit.toLocaleString("id-ID")} / ${currencyDisplay}`,
        ];
      } else {
        const bagiRata = Math.round(nominal / unitNums.length);
        confirmLines = [
          `<b>🏛️ PAJAK & BEA — BAGI RATA</b>`,
          ``,
          `Unit: ${unitNums.map(n => `#${n}`).join(", ")}`,
          `💰 Nominal: ${currencyDisplay}${kursDisplay}`,
          ``,
          `<b>Per Unit:</b>`,
          ...unitNums.map(n => `  #${n}: Rp ${bagiRata.toLocaleString("id-ID")}`),
          ``,
          `<b>Total: ${currencyDisplay}</b>`,
        ];
      }

      updateSession(chatId, {
        stage: "biaya_lain_input" as const,
        batchSeq: s.batchSeq, batchDbId: s.batchDbId, batchCode: s.batchCode,
        token: s.token,
        biayaLainCategory: "pajak",
        biayaLainData: {
          nama: itemName,
          nominal,
          currency,
          kurs: kurs > 0 ? kurs : 1,
          unitIds,
          unitAmounts,
          unitNums,
        },
        email: s.email, userId: s.userId,
      });
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Pajak & Bea", confirmLines.join("\n")),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:pajak:${s.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    }

    // ── First message: parse unit numbers ──
    // Parse unit numbers from text: "#1,#3" or "1,3" or "#1, #3"
    const nums: number[] = [];
    const re = /#?(\d+)/g;
    let mm;
    while ((mm = re.exec(text)) !== null) nums.push(parseInt(mm[1], 10));

    if (nums.length === 0) {
      await bot.sendMessage(chatId, "❌ Tidak ada nomor unit yang dikenali.\n\nKetik nomor unit, contoh: #1,#3", MD);
      return;
    }
    const maxUnit = s.units.length > 0 ? s.units.length
      : s.unitDetails.length > 0 ? s.unitDetails.length
      : s.quota;
    const invalid = nums.filter(n => n < 1 || n > maxUnit);
    if (invalid.length > 0) {
      await bot.sendMessage(chatId, `❌ Unit #${invalid.join(", #")} tidak valid. Unit tersedia: #1 - #${maxUnit}.`, MD);
      return;
    }
    if (nums.length > 2) {
      await bot.sendMessage(chatId, `❌ Maks 2 unit per item pajak.\n\nKamu memilih ${nums.length} unit. Kurangi jadi 2.`, MD);
      return;
    }

    const currencyNegara = s.negara.toLowerCase().includes("jepang") ? "JPY"
      : s.negara.toLowerCase().includes("china") || s.negara.toLowerCase().includes("cina") ? "RMB"
      : "IDR";

    updateSession(chatId, {
      stage: "pajak_unit" as const,
      batchSeq: s.batchSeq, batchDbId: s.batchDbId, batchCode: s.batchCode,
      token: s.token, pajakTipe: s.pajakTipe,
      negara: s.negara, quota: s.quota,
      units: s.units, unitDetails: s.unitDetails,
      unitCostIds: (s as any).unitCostIds,
      email: s.email, userId: s.userId,
      unitNums: nums,
    });

    const unitList = nums.map(n => {
      const name = (s.units.length > 0 ? s.units[n - 1]?.model : s.unitDetails[n - 1]?.itemName) ?? `Unit #${n}`;
      return `${name} (#${n})`;
    }).join(", ");

    if (s.pajakTipe === "bagi_rata") {
      await bot.sendMessage(chatId, TEMPLATES.biayaLainPajakForm_bagi_rata(0, currencyNegara, 0, nums, unitList), MD);
    } else {
      await bot.sendMessage(chatId, TEMPLATES.biayaLainPajakForm_per_unit(0, currencyNegara, 0, nums, unitList), MD);
    }
    return;
  }

  // ─── BIAYA LAINNYA INPUT ─────────────────────────────────────────────
  if (session.state.stage === "biaya_lain_input") {
    const state = session.state as {
      token: string; batchDbId: number; batchSeq: number; batchCode: string;
      biayaLainCategory: string | null; biayaLainData: Record<string, any> | null;
    };
    const text = msg.text?.trim() ?? "";
    const token = state.token;

    // ── User selected a category but hasn't typed input yet ──
    if (!state.biayaLainCategory) {
      await bot.sendMessage(chatId,
        `<b>⚠️ Pilih dulu jenis biaya di atas.</b>\n\nKlik salah satu tombol untuk memilih jenis biaya.`,
        MD
      );
      return;
    }

    const category = state.biayaLainCategory;

    // Fetch batch for country, currency, and unit data
    let negara = "";
    let units: Array<{ id: number; model: string | null; imei: string | null }> = [];
    let quota = 0;
    let unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null }> = [];
    try {
      const b = await getBatchDetail(token, state.batchSeq);
      negara = b.country ?? "";
      units = b.units ?? [];
      quota = b.totalUnit ?? 0;
      unitDetails = b.unitDetails ?? [];
    } catch {}
    const currencyNegara = negara.toLowerCase().includes("jepang") ? "JPY"
      : negara.toLowerCase().includes("china") || negara.toLowerCase().includes("cina") ? "RMB"
      : "IDR";

    // Helper: build unit list string from units table, cost items, or quota
    const buildUnitList = (): string => {
      if (units.length > 0) {
        return units.map((u, i) => `  #${i + 1} ${u.model || "Tanpa nama"}${u.imei ? ` (IMEI: ${u.imei})` : ""}`).join("\n");
      } else if (unitDetails.length > 0) {
        return unitDetails.map((u, i) => {
          const label = u.itemName || `Unit ${i + 1}`;
          const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
          const store = u.store ? ` [${u.store}]` : "";
          return `  #${i + 1} ${label}${imei}${store}`;
        }).join("\n");
      } else if (quota > 0) {
        return Array.from({ length: quota }, (_, i) => `  #${i + 1} Unit ${i + 1}`).join("\n");
      }
      return "  (tidak ada data unit)";
    };

    // Helper: get unit model for unit number (1-based)
    const getUnitModel = (num: number): string | null => {
      if (units.length > 0) return units[num - 1]?.model ?? null;
      if (unitDetails.length > 0) return unitDetails[num - 1]?.itemName ?? null;
      return null;
    };

    // Helper: get last 3 IMEI digits or "-"
    const getUnitImeiShort = (num: number): string => {
      let imei: string | null = null;
      if (units.length > 0) imei = units[num - 1]?.imei ?? null;
      if (!imei && unitDetails.length > 0) imei = unitDetails[num - 1]?.imei ?? null;
      if (!imei) return "-";
      return imei.slice(-3);
    };

    // Helper: format IMEI list as "Unit 1 (IMEI 212), Unit 2 (IMEI -)"
    const formatImeiList = (nums: number[]): string => {
      if (nums.length === 0) return "";
      return nums.map(n => `Unit ${n} (IMEI ${getUnitImeiShort(n)})`).join(", ");
    };

    // Helper: get all unit numbers (for bagi rata items)
    const getAllUnitNums = (): number[] => {
      if (units.length > 0) return units.map((_, i) => i + 1);
      if (unitDetails.length > 0) return unitDetails.map((_, i) => i + 1);
      return Array.from({ length: quota }, (_, i) => i + 1);
    };

    // Helper: check if unit model matches series
    const unitMatchesSeries = (unitNum: number, series: string): boolean => {
      const model = getUnitModel(unitNum);
      if (!model) return true;
      const modelMatch = model.match(/iPhone\s+\d+/i);
      const seriesMatch = series.match(/iPhone\s+\d+/i);
      if (modelMatch && seriesMatch) return modelMatch[0].toLowerCase() === seriesMatch[0].toLowerCase();
      return model.toLowerCase().includes(series.toLowerCase());
    };

    // Helper: extract unit numbers from field
    const extractUnitNums = (unitStr: string): number[] => {
      if (!unitStr || unitStr.toUpperCase() === "ALL") return [];
      return unitStr.split(",").map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
    };

    // Helper: resolve unit index (1-based) to actual DB unit ID
    // Returns null if units table is empty (falls back to using index as id)
    const resolveUnitId = (num: number): number | null => {
      if (units.length > 0) return units[num - 1]?.id ?? null;
      // unitDetails has no DB id — use unitCostIds (cost item IDs indexed by display position)
      if (unitDetails.length > 0) {
        const costId = (session.state as any).unitCostIds?.[num - 1];
        if (costId !== undefined) return costId;
        return num;
      }
      if (quota > 0) return num;
      return null;
    };

    // Helper: convert unit indexes to actual DB unit IDs
    const resolveUnitIds = (nums: number[]): number[] => {
      return nums.map(n => resolveUnitId(n)).filter((id): id is number => id !== null);
    };

    // Helper: effective unit count for auto-division
    const effectiveUnitCount = (): number => {
      if (units.length > 0) return units.length;
      if (unitDetails.length > 0) return unitDetails.length;
      return quota;
    };

    // ── Parse input based on category ──
    const parseLine = (key: string) => {
      const regex = new RegExp(`${key}:\\s*(.+)`, "i");
      const match = text.match(regex);
      return match ? match[1].trim() : "";
    };

    const parseNum = (key: string) => {
      const val = parseLine(key);
      return val ? parseFloat(val.replace(/[^\d.]/g, "")) : 0;
    };

    const parseUnitList = () => {
      const unitStr = parseLine("Unit").toUpperCase();
      if (unitStr === "ALL") return null; // null = semua unit
      const nums = unitStr.split(",").map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
      return nums.length > 0 ? nums : null;
    };

    if (category === "ongkir_cina") {
      const nominal = parseNum("Nominal");
      const kursRaw = parseLine("Kurs");
      const kurs = kursRaw ? parseFloat(kursRaw.replace(/[^\d.]/g, "")) : 1;
      if (!nominal || nominal <= 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(["Nominal harus diisi dengan angka > 0"]), MD);
        return;
      }
      const unitCount = effectiveUnitCount();
      const perUnit = unitCount > 0 ? Math.round(nominal / unitCount) : nominal;
      const unitLabel = unitCount > 0 ? `÷ ${unitCount} unit` : "semua unit";
      const parsed = { nominal, unitCount, perUnit, kurs: kurs > 0 ? kurs : 1, currency: currencyNegara };
      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainData: parsed });
      const summary = `💰 Nominal: ${currencyNegara} ${nominal.toLocaleString("id-ID")}\n📦 Per unit: ${currencyNegara} ${perUnit.toLocaleString("id-ID")} (${unitLabel})`;
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Ongkir Luar Negeri", summary),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    } else if (category === "ongkir_indo") {
      const nominal = parseNum("Nominal");
      if (!nominal || nominal <= 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(["Nominal harus diisi dengan angka > 0"]), MD);
        return;
      }
      const unitCount = effectiveUnitCount();
      const perUnit = unitCount > 0 ? Math.round(nominal / unitCount) : nominal;
      const unitLabel = unitCount > 0 ? `÷ ${unitCount} unit` : "semua unit";
      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainData: { nominal, perUnit, unitCount } });
      const summary = `💰 Nominal: Rp ${nominal.toLocaleString("id-ID")}\n📦 Per unit: Rp ${perUnit.toLocaleString("id-ID")} (${unitLabel})`;
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Ongkir Indonesia", summary),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    } else if (category === "fee_jastip") {
      const nominal = parseNum("Nominal");
      if (!nominal || nominal <= 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(["Nominal harus diisi dengan angka > 0"]), MD);
        return;
      }
      const unitCount = effectiveUnitCount();
      const perUnit = unitCount > 0 ? Math.round(nominal / unitCount) : nominal;
      const unitLabel = unitCount > 0 ? `÷ ${unitCount} unit` : "semua unit";
      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainData: { nominal, perUnit, unitCount } });
      const summary = `💰 Nominal: Rp ${nominal.toLocaleString("id-ID")}\n📦 Per unit: Rp ${perUnit.toLocaleString("id-ID")} (${unitLabel})`;
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Fee Jastip", summary),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    } else if (category === "pajak") {
      const nominal = parseNum("Nominal");
      const currency = parseLine("Currency") || "IDR";
      const kursRaw = parseLine("Kurs");
      const kurs = kursRaw ? parseFloat(kursRaw.replace(/[^\d.]/g, "")) : 1;

      // Parse per-unit prices from "Harga #N: X" format (per unit mode)
      const unitAmounts: Record<string, number> = {};
      const allUnitNums = getAllUnitNums();
      for (const n of allUnitNums) {
        const val = parseLine(`Harga #${n}`);
        if (val !== "") {
          const amt = parseFloat(val.replace(/[^\d.]/g, ""));
          if (!isNaN(amt)) unitAmounts[String(n)] = amt;
        }
      }

      const isPerUnit = Object.keys(unitAmounts).length > 0;
      let resolvedUnitIds: number[];
      if (isPerUnit) {
        resolvedUnitIds = allUnitNums;
      } else {
        // Bagi rata: gunakan semua unit
        resolvedUnitIds = resolveUnitIds([]);
      }

      const errors: string[] = [];
      if (!nominal || nominal <= 0) errors.push("Nominal harus diisi dengan angka > 0");
      if (isPerUnit) {
        const totalPerUnit = Object.values(unitAmounts).reduce((a, b) => a + b, 0);
        if (totalPerUnit > nominal) errors.push(`Total harga per unit (${totalPerUnit.toLocaleString("id-ID")}) > Nominal (${nominal.toLocaleString("id-ID")})`);
      }
      if (errors.length > 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(errors), MD);
        return;
      }

      // Build confirmation
      let confirmLines: string[];
      if (isPerUnit) {
        confirmLines = [
          `💰 Nominal: ${currency} ${nominal.toLocaleString("id-ID")}${currency !== "IDR" ? ` (Kurs: ${kurs})` : ""}`,
          ``,
          `<b>📋 Per Unit (#):</b>`,
          ...Object.entries(unitAmounts).map(([n, amt]) => `  #${n}: ${currency} ${amt.toLocaleString("id-ID")}`),
          ``,
          `Total harga: ${currency} ${Object.values(unitAmounts).reduce((a, b) => a + b, 0).toLocaleString("id-ID")} / ${currency} ${nominal.toLocaleString("id-ID")}`,
        ];
      } else {
        const unitCount = effectiveUnitCount();
        const perUnit = unitCount > 0 ? Math.round(nominal / unitCount) : nominal;
        confirmLines = [
          `💰 Nominal: ${currency} ${nominal.toLocaleString("id-ID")}${currency !== "IDR" ? ` (Kurs: ${kurs})` : ""}`,
          `📦 Unit: #${allUnitNums.join(", #")} (bagi rata)`,
          ``,
          `<b>📋 Per Unit (#):</b>`,
          ...allUnitNums.map(n => `  #${n}: ${currency} ${perUnit.toLocaleString("id-ID")}`),
          ``,
          `<b>Total: ${currency} ${nominal.toLocaleString("id-ID")}</b>`,
        ];
      }

      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainCategory: "pajak", biayaLainData: { nama: "Pajak Orang", nominal, currency, kurs: kurs > 0 ? kurs : 1, unitIds: resolvedUnitIds, unitAmounts: isPerUnit ? unitAmounts : null } });
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Pajak & Bea", confirmLines.join("\n")),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    } else if (category === "servis") {
      const tipeRaw = parseLine("Tipe").toUpperCase();
      const nominal = parseNum("Nominal");
      const unitList = parseUnitList();
      const errors: string[] = [];
      const validTipe = ["HOUSING", "SUNTIK", "TAGON", "LCD"];
      if (!validTipe.includes(tipeRaw)) errors.push(`Tipe harus salah satu: ${validTipe.join(", ")}`);
      if (!nominal || nominal <= 0) errors.push("Nominal harus diisi dengan angka > 0");
      if (!unitList || unitList.length === 0) errors.push("Unit yang dikaitkan harus diisi");
      if (errors.length > 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(errors), MD);
        return;
      }
      const itemName = "Servis " + tipeRaw;
      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainData: { tipe: tipeRaw, itemName, nominal, unitIds: resolveUnitIds(unitList || []) } });
      const summary = `🔧 Tipe: ${tipeRaw}\n📋 Item: ${itemName}\n💰 Nominal: Rp ${nominal.toLocaleString("id-ID")}\n📦 Unit: ${unitList?.join(", ")}`;
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Servis", summary),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;
    } else if (category === "dus") {
      const seri = parseLine("Seri");
      const nominal = parseNum("Nominal");
      const unitList = parseUnitList();
      if (!seri) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(["Seri HP harus diisi"]), MD);
        return;
      }
      if (!nominal || nominal <= 0) {
        await bot.sendMessage(chatId, TEMPLATES.biayaLainValidationError(["Nominal harus diisi dengan angka > 0"]), MD);
        return;
      }
      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainData: { seri, nominal, unitIds: resolveUnitIds(unitList || []) } });
      const unitStr = unitList ? `Unit ${unitList.join(", ")}` : "Semua unit dengan seri tsb";
      const summary = `📦 Seri: ${seri}\n💰 Nominal: Rp ${nominal.toLocaleString("id-ID")}\n📦 ${unitStr}`;
      await bot.sendMessage(chatId,
        TEMPLATES.biayaLainConfirm("Dus", summary),
        { ...MD, reply_markup: { inline_keyboard: [
          [{ text: "💰 LUNAS", callback_data: "bl_save:lunas" }, { text: "⏳ DP", callback_data: "bl_save:dp" }],
          [{ text: "🔄 Ulangi", callback_data: `bl_cat:${category}:${state.batchSeq}` }],
          [{ text: "← Kembali", callback_data: "menu_main" }],
        ]}}
      );
      return;

    // ── ALL CATEGORIES ──
    } else if (category === "all") {
      // Helper: parse payment status from input (takes nominal as param for type safety)
      const parsePayment = (paymentStr: string | undefined, nominalForPayment: number): { isPaid: boolean; paidAmount: number; nominal: number } => {
        const val = (paymentStr || "Lunas").trim().toLowerCase();
        const isPaid = val !== "dp";
        return { isPaid, paidAmount: isPaid ? nominalForPayment : 0, nominal: nominalForPayment };
      };

      // Parse all fields from input
      const ongkirLN: Record<string, any> = {};
      ["Nominal", "Currency", "Kurs", "Unit", "Payment", "DPAmount"].forEach(key => {
        const v = parseLine(key);
        if (v) ongkirLN[key] = v;
      });
      const ongkirIndoNom = parseLine("Nominal");
      const ongkirIndoPayment = parseLine("OngkirIndo Payment");
      const ongkirIndoDPAmount = parseLine("OngkirIndo DPAmount");
      const feeNom = parseLine("Fee Nominal");
      const feePayment = parseLine("Fee Payment");
      const feeDPAmount = parseLine("Fee DPAmount");

      const pajak1: Record<string, any> = {};
      const pajak2: Record<string, any> = {};
      ["Nominal", "Currency", "Kurs", "Unit", "Payment", "DPAmount"].forEach(key => {
        const v = parseLine(`Pajak1 ${key}`);
        if (v) pajak1[key] = v;
        const v2 = parseLine(`Pajak2 ${key}`);
        if (v2) pajak2[key] = v2;
      });

      const servis1: Record<string, any> = {};
      ["Tipe", "Nominal", "Unit", "Payment", "DPAmount"].forEach(key => {
        const v = parseLine(`Servis1 ${key}`) || parseLine(key);
        if (v) servis1[key] = v;
      });

      const dus1: Record<string, any> = {};
      ["Seri", "Nominal", "Unit", "Payment", "DPAmount"].forEach(key => {
        const v = parseLine(`Dus1 ${key}`);
        if (v) dus1[key] = v;
      });

      const filledCategories: string[] = [];
      const parsedAll: Record<string, any> = {};
      const skippedUnits: string[] = [];

      // Ongkir LN — bagi rata otomatis
      if (ongkirLN.Nominal) {
        const nominal = parseFloat(ongkirLN.Nominal.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) || 0;
        const unitCount = effectiveUnitCount();
        if (nominal > 0 && unitCount > 0) {
          const perUnit = Math.round(nominal / unitCount);
          const allUnits = getAllUnitNums();
          const unitTag = allUnits.length > 0 ? " | " + formatImeiList(allUnits) : "";
          const payment = parsePayment(ongkirLN.Payment, nominal);
          const dpAmount = ongkirLN.DPAmount ? parseFloat(ongkirLN.DPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          filledCategories.push(`🚚 Ongkir LN (${currencyNegara} ${nominal.toLocaleString("id-ID")} → ${currencyNegara} ${perUnit.toLocaleString("id-ID")} × ${unitCount} unit) ${paidInfo}${unitTag}`);
          parsedAll.ongkirLN = {
            nominal, perUnit, unitCount,
            kurs: ongkirLN.Kurs ? parseFloat(ongkirLN.Kurs.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 1,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? nominal : dpAmount,
          };
        }
      }

      // Ongkir Indonesia — bagi rata otomatis
      if (ongkirIndoNom) {
        const nominal = parseFloat(ongkirIndoNom.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) || 0;
        const unitCount = effectiveUnitCount();
        if (nominal > 0 && unitCount > 0) {
          const perUnit = Math.round(nominal / unitCount);
          const allUnits = getAllUnitNums();
          const unitTag = allUnits.length > 0 ? " | " + formatImeiList(allUnits) : "";
          const payment = parsePayment(ongkirIndoPayment, nominal);
          const dpAmount = ongkirIndoDPAmount ? parseFloat(ongkirIndoDPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          filledCategories.push(`🚚 Ongkir Indonesia (Rp ${nominal.toLocaleString("id-ID")} → Rp ${perUnit.toLocaleString("id-ID")} × ${unitCount} unit) ${paidInfo}${unitTag}`);
          parsedAll.ongkirIndo = {
            nominal, perUnit, unitCount,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? nominal : dpAmount,
          };
        }
      }

      // Fee Jastip — bagi rata otomatis
      if (feeNom) {
        const nominal = parseFloat(feeNom.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) || 0;
        const unitCount = effectiveUnitCount();
        if (nominal > 0 && unitCount > 0) {
          const perUnit = Math.round(nominal / unitCount);
          const allUnits = getAllUnitNums();
          const unitTag = allUnits.length > 0 ? " | " + formatImeiList(allUnits) : "";
          const payment = parsePayment(feePayment, nominal);
          const dpAmount = feeDPAmount ? parseFloat(feeDPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          filledCategories.push(`💰 Fee Jastip (Rp ${nominal.toLocaleString("id-ID")} → Rp ${perUnit.toLocaleString("id-ID")} × ${unitCount} unit) ${paidInfo}${unitTag}`);
          parsedAll.fee = {
            nominal, perUnit, unitCount,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? nominal : dpAmount,
          };
        }
      }

      // Pajak 1 — auto-label "Pajak Orang 1"
      if (pajak1.Nominal || pajak1.Currency) {
        let nominalRaw = pajak1.Nominal || "";
        let currencyRaw = pajak1.Currency || "IDR";
        // Strip template placeholders like [IDR], [angka]
        nominalRaw = nominalRaw.replace(/[\[\]]/g, "").trim();
        currencyRaw = currencyRaw.replace(/[\[\]]/g, "").trim();
        // Smart swap: if Nominal looks like a currency code and Currency looks like a number, swap
        const nominalIsText = !/\d/.test(nominalRaw);
        const currencyIsNum = /^\d/.test(currencyRaw);
        if (nominalIsText && currencyIsNum) {
          [nominalRaw, currencyRaw] = [currencyRaw, nominalRaw];
        }
        const nominal = parseFloat(nominalRaw.replace(/[^\d.]/g, "")) || 0;
        const currency = currencyRaw || "IDR";
        const kurs = pajak1.Kurs ? parseFloat(pajak1.Kurs.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 1;
        const unitNums = extractUnitNums(pajak1.Unit || "");
        const resolvedUnitIds = resolveUnitIds(unitNums);

        // Parse per-unit amounts — keys must be actual DB unit IDs for backend/frontend compatibility
        const unitAmounts: Record<string, number> = {};
        const maxUnits = Math.max(unitNums.length, 3);
        for (let i = 1; i <= maxUnits; i++) {
          const val = parseLine(`Pajak1 Unit${i}`);
          if (val) {
            const amt = parseFloat(val.replace(/[^\d.]/g, ""));
            if (amt > 0 && resolvedUnitIds[i - 1] !== undefined) {
              unitAmounts[String(resolvedUnitIds[i - 1])] = amt;
            }
          }
        }

        if (nominal > 0 || Object.keys(unitAmounts).length > 0) {
          const effectiveNominal = nominal > 0 ? nominal : Object.values(unitAmounts).reduce((a, b) => a + b, 0);
          const payment = parsePayment(pajak1.Payment, effectiveNominal);
          const dpAmount = pajak1.DPAmount ? parseFloat(pajak1.DPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          let label = `🏛️ Pajak Orang 1 (${currency} ${effectiveNominal.toLocaleString("id-ID")}) ${paidInfo}`;
          if (Object.keys(unitAmounts).length > 0) {
            const breakdown = Object.entries(unitAmounts).map(([u, a]) => `  ${formatImeiList([Number(u)])}: ${currency} ${a.toLocaleString("id-ID")}`).join("\n");
            label += `\n  ${breakdown}`;
          } else if (unitNums.length > 0) {
            const unitCount = unitNums.length || effectiveUnitCount();
            const perUnit = unitCount > 0 ? Math.round(effectiveNominal / unitCount) : effectiveNominal;
            label += ` (÷${unitCount} @ ${currency} ${perUnit.toLocaleString("id-ID")}) | ${formatImeiList(unitNums)}`;
          }
          filledCategories.push(label);
          parsedAll.pajak1 = {
            nama: "Pajak Orang 1", nominal: effectiveNominal, currency, kurs: kurs || 1,
            unitIds: resolvedUnitIds.length > 0 ? resolvedUnitIds : null,
            unitAmounts: Object.keys(unitAmounts).length > 0 ? unitAmounts : null,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? effectiveNominal : dpAmount,
          };
        }
      }

      // Pajak 2 — auto-label "Pajak Orang 2"
      if (pajak2.Nominal || pajak2.Currency) {
        let nominalRaw = pajak2.Nominal || "";
        let currencyRaw = pajak2.Currency || "IDR";
        nominalRaw = nominalRaw.replace(/[\[\]]/g, "").trim();
        currencyRaw = currencyRaw.replace(/[\[\]]/g, "").trim();
        const nominalIsText = !/\d/.test(nominalRaw);
        const currencyIsNum = /^\d/.test(currencyRaw);
        if (nominalIsText && currencyIsNum) {
          [nominalRaw, currencyRaw] = [currencyRaw, nominalRaw];
        }
        const nominal = parseFloat(nominalRaw.replace(/[^\d.]/g, "")) || 0;
        const currency = currencyRaw || "IDR";
        const kurs = pajak2.Kurs ? parseFloat(pajak2.Kurs.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 1;
        const unitNums = extractUnitNums(pajak2.Unit || "");
        const resolvedUnitIds = resolveUnitIds(unitNums);

        const unitAmounts2: Record<string, number> = {};
        const maxUnits2 = Math.max(unitNums.length, 3);
        for (let i = 1; i <= maxUnits2; i++) {
          const val = parseLine(`Pajak2 Unit${i}`);
          if (val) {
            const amt = parseFloat(val.replace(/[^\d.]/g, ""));
            if (amt > 0 && resolvedUnitIds[i - 1] !== undefined) {
              unitAmounts2[String(resolvedUnitIds[i - 1])] = amt;
            }
          }
        }

        if (nominal > 0 || Object.keys(unitAmounts2).length > 0) {
          const effectiveNominal = nominal > 0 ? nominal : Object.values(unitAmounts2).reduce((a, b) => a + b, 0);
          const payment = parsePayment(pajak2.Payment, effectiveNominal);
          const dpAmount = pajak2.DPAmount ? parseFloat(pajak2.DPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          let label = `🏛️ Pajak Orang 2 (${currency} ${effectiveNominal.toLocaleString("id-ID")}) ${paidInfo}`;
          if (Object.keys(unitAmounts2).length > 0) {
            const breakdown = Object.entries(unitAmounts2).map(([u, a]) => `  IMEI ${getUnitImeiShort(Number(u))}: ${currency} ${a.toLocaleString("id-ID")}`).join("\n");
            label += `\n  ${breakdown}`;
          } else if (unitNums.length > 0) {
            const unitCount = unitNums.length || effectiveUnitCount();
            const perUnit = unitCount > 0 ? Math.round(effectiveNominal / unitCount) : effectiveNominal;
            label += ` (÷${unitCount} @ ${currency} ${perUnit.toLocaleString("id-ID")}) | ${formatImeiList(unitNums)}`;
          }
          filledCategories.push(label);
          parsedAll.pajak2 = {
            nama: "Pajak Orang 2", nominal: effectiveNominal, currency, kurs: kurs || 1,
            unitIds: resolvedUnitIds.length > 0 ? resolvedUnitIds : null,
            unitAmounts: Object.keys(unitAmounts2).length > 0 ? unitAmounts2 : null,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? effectiveNominal : dpAmount,
          };
        }
      }

      // Servis 1 — auto-generate itemName from tipe
      if (servis1.Nominal) {
        const nominal = parseFloat(servis1.Nominal.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) || 0;
        const tipe = (servis1.Tipe || "HOUSING").toUpperCase();
        const unitNums = extractUnitNums(servis1.Unit || "");
        const resolvedServisUnitIds = resolveUnitIds(unitNums);
        const itemName = "Servis " + tipe;
        if (nominal > 0) {
          const unitTag = unitNums.length > 0 ? " | " + formatImeiList(unitNums) : "";
          const payment = parsePayment(servis1.Payment, nominal);
          const dpAmount = servis1.DPAmount ? parseFloat(servis1.DPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          filledCategories.push(`🔧 ${itemName} (Rp ${nominal.toLocaleString("id-ID")}) ${paidInfo}${unitTag}`);
          parsedAll.servis1 = {
            tipe, itemName, nominal, unitIds: resolvedServisUnitIds,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? nominal : dpAmount,
          };
        }
      }

      // Dus 1 — validate unit/series match
      if (dus1.Seri || dus1.Nominal) {
        const nominal = parseFloat(dus1.Nominal.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) || 0;
        const seri = dus1.Seri || "";
        let unitNums = extractUnitNums(dus1.Unit || "");

        if (units.length > 0 && unitNums.length > 0) {
          // Validate: filter out units whose model doesn't match series
          const validUnits: number[] = [];
          for (const n of unitNums) {
            if (unitMatchesSeries(n, seri)) {
              validUnits.push(n);
            } else {
              const model = getUnitModel(n);
              skippedUnits.push(`Unit ${n} (${model || "?"}) bukan seri ${seri} — dilewati`);
            }
          }
          unitNums = validUnits;
        }

        if (nominal > 0 && unitNums.length > 0) {
          const resolvedDusUnitIds = resolveUnitIds(unitNums);
          const payment = parsePayment(dus1.Payment, nominal);
          const dpAmount = dus1.DPAmount ? parseFloat(dus1.DPAmount.replace(/[\[\]]/g, "").replace(/[^\d.]/g, "")) : 0;
          const paidInfo = payment.isPaid ? "✅ Lunas" : `⏳ DP (Rp ${dpAmount.toLocaleString("id-ID")})`;
          filledCategories.push(`📦 Dus: ${seri} (Rp ${nominal.toLocaleString("id-ID")}) ${paidInfo} | ${formatImeiList(unitNums)}`);
          parsedAll.dus1 = {
            seri, nominal,
            unitIds: resolvedDusUnitIds,
            isPaid: payment.isPaid,
            paidAmount: payment.isPaid ? nominal : dpAmount,
          };
        } else if (nominal > 0 && unitNums.length === 0) {
          skippedUnits.push(`Dus "${seri}" dilewati — tidak ada unit yang cocok`);
        }
      }

      if (filledCategories.length === 0) {
        const noDataMsg = `<b>⚠️ Tidak ada biaya yang diisi.</b>\n\nIsi minimal salah satu bidang biaya, lalu kirim ulang.`;
        await bot.sendMessage(chatId, noDataMsg, MD);
        return;
      }

      // Build confirmation text with skipped units warning
      let confirmText = `📋 <b>RINGKASAN BIAYA LAINNYA</b>\n\n`;
      confirmText += `━━━━━━━━━━━━━━━━━━━━\n`;
      confirmText += filledCategories.map(c => `${c}`).join("\n\n") + "\n";
      if (skippedUnits.length > 0) {
        confirmText += `━━━━━━━━━━━━━━━━━━━━\n`;
        confirmText += `⚠️ <b>Unit dilewati:</b>\n`;
        skippedUnits.forEach(u => { confirmText += `  – ${u}\n`; });
      }
      confirmText += `━━━━━━━━━━━━━━━━━━━━\n`;
      confirmText += `<b>Total: ${filledCategories.length} item biaya</b>`;

      updateSession(chatId, { stage: "biaya_lain_input" as const, ...state, biayaLainCategory: "all", biayaLainData: parsedAll });
      await bot.sendMessage(chatId, confirmText, {
        ...MD,
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ YA - SIMPAN", callback_data: "bl_save_all" }],
            [{ text: "🔄 ULANGI", callback_data: `bl_cat:all:${state.batchSeq}` }],
            [{ text: "← KEMBALI", callback_data: `biaya_lain:${state.batchSeq}` }],
          ],
        },
      });
      return;
    }
  }
});

// ─── Callback queries ──────────────────────────────────────────────────────────

bot.on("callback_query", async (query) => {
  try {
    const chatId = query.message?.chat.id;
    const msgId = query.message?.message_id;
    if (!chatId || !query.data) return;
    if (!msgId) return;

    // Anti-duplicate
    if (isAlreadyProcessed(msgId)) return;
    markProcessed(msgId);

    const session = getSession(chatId);

    if (query.data === "menu_biaya") {
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const token = getAuthToken(session.state)!;
      const email = getAuthEmail(session.state);
      updateSession(chatId, { stage: "biaya_cari", token, email, userId: (session.state as { userId?: number }).userId ?? 0 });
      await bot.sendMessage(chatId, TEMPLATES.menuBiaya, MD);
    } else if (query.data === "menu_rekap") {
      await bot.sendMessage(chatId, TEMPLATES.menuRekap, MD);
    } else if (query.data === "menu_invoice") {
      await bot.sendMessage(chatId, TEMPLATES.menuInvoice, MD);
    } else if (query.data === "menu_main") {
      if (isAuth(session.state)) {
        await sendMenu(chatId, getAuthEmail(session.state));
      } else {
        await bot.sendMessage(chatId, TEMPLATES.notAuthenticated, MD);
      }
    } else if (query.data === "menu_batch") {
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const kb = [
        [{ text: "🆕 Jastiper Baru", callback_data: "jb_start" }],
        [{ text: "🔄 Jastiper Lama", callback_data: "jl_start" }],
        [{ text: "← Kembali", callback_data: "menu_main" }],
      ];
      await bot.sendMessage(chatId, "<b>📦 BATCH BARU</b>\n\nPilih tipe jastiper:", {
        ...MD,
        reply_markup: { inline_keyboard: kb },
      });
    } else if (query.data === "jb_start") {
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      updateSession(chatId, {
        stage: "jb_nama",
        jastiperName: "",
        token: getAuthToken(session.state)!,
        userId: (session.state as { userId?: number }).userId ?? 0,
      });
      // Pesan 1: form + tombol salin
      await bot.sendMessage(chatId, TEMPLATES.jastiperBaruStep1_form, {
        ...MD,
        reply_markup: {
          inline_keyboard: [
            [{ text: "📋 Salin Form", callback_data: "salin_form_jb" }],
          ],
        },
      });
      // Pesan 2: panduan
      await bot.sendMessage(chatId, TEMPLATES.jastiperBaruStep1_guide, MD);
    } else if (query.data === "jl_start") {
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      await bot.sendMessage(chatId, "⏳ Memuat data jastiper...", MD);
      const profiles = await getProfiles(getAuthToken(session.state)!);
      updateSession(chatId, {
        stage: "jl_cari",
        token: getAuthToken(session.state)!,
        userId: (session.state as { userId?: number }).userId ?? 0,
        profiles,
      });
      await bot.sendMessage(chatId, TEMPLATES.jastiperLamaCari, MD);
    } else if (query.data === "salin_form_jb") {
      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(chatId, TEMPLATES.jastiperBaruStep1_form, MD);
      return;
    } else if (query.data === "salin_form_jl") {
      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(chatId, TEMPLATES.jastiperLamaStep2_form, MD);
      return;
    } else if (query.data === "confirm_ya") {
      await bot.answerCallbackQuery(query.id);
      if (!pendingBatch || pendingBatch.chatId !== chatId) {
        await bot.sendMessage(chatId, "Session expired. Ketik /menu untuk mulai lagi.", MD);
        return;
      }
      const pb = { ...pendingBatch };
      pendingBatch = null;
      await bot.sendMessage(chatId, "Menyimpan...", MD);
      try {
        let profileId = pb.profileId;
        let jastiperName = pb.profileName ?? "";

        if (pb.isNewJastiper) {
          // Check if profile with same name already exists
          const existingProfile = await findProfileByName(pb.token, pb.profileName ?? "");
          if (existingProfile) {
            profileId = existingProfile.id;
            jastiperName = existingProfile.name;
          } else {
            const newProfile = await createProfile(pb.token, {
              name: pb.profileName ?? "Jastiper Baru",
              whatsapp: pb.profileWhatsapp ?? undefined,
              instagram: pb.profileInstagram ?? undefined,
            });
            profileId = newProfile.id;
            jastiperName = newProfile.name;
          }
        }

        const batchOrder = await getNextBatchOrder(pb.token, profileId);
        const batchName = `Batch #${String(batchOrder).padStart(3, "0")}`;
        const offlineStore = pb.parsedBatch.offlineStoreName ? `${pb.parsedBatch.offlineStoreName} (Offline)` : "";
        const onlineStore = pb.parsedBatch.onlineStoreName ? `${pb.parsedBatch.onlineStoreName} (Online)` : "";
        const storeName = [onlineStore, offlineStore].filter(Boolean).join(" & ") || undefined;

        const result = await tryCreateBatch(pb.token, {
          profileId,
          batchName,
          batchOrder,
          country: pb.parsedBatch.negara,
          city: pb.parsedBatch.kota,
          departureDate: toIsoDate(pb.parsedBatch.tanggal_berangkat),
          returnDate: toIsoDate(pb.parsedBatch.tanggal_kepulangan),
          totalUnit: pb.parsedBatch.kuota,
          procurementMethod: normalizeMethod(pb.parsedBatch.metode),
          storeName,
          status: "deal",
        });

        if (!result.success) {
          // Duplicate batch found
          const state = session.state as { token: string; userId: number; email?: string };
          const tokenEmail = getEmailFromToken(state.token);
          updateSession(chatId, {
            stage: "authenticated",
            userId: state.userId,
            email: tokenEmail,
            token: state.token,
          });
          // Store duplicate info for the delete handler
          pendingBatch = { ...pb, jastiperName, duplicateExistingCode: result.existingBatchCode };
          await bot.sendMessage(chatId,
            `⚠️ <b>Batch duplikat!</b>\n\nBatch <code>${result.existingBatchCode ?? "ini"}</code> sudah punya tanggal berangkat & pulang yang sama.\n\nApa yang ingin dilakukan?`,
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🗑️ Hapus Batch Lama", callback_data: "dup_hapus_lama" }],
                  [{ text: "❌ Batal Simpan", callback_data: "dup_batal" }],
                ],
              },
            }
          );
          return;
        }

        const newBatch = result.batch;

        const dashboardUrl = process.env.DASHBOARD_URL ?? "https://localhost:8082";
        // Extract sequence number from batch code (e.g. "APJE1-006" -> "6")
        const batchSeq = String(parseInt(newBatch.batchCode?.split("-").pop() ?? String(newBatch.id), 10));
        const batchUrl = `${dashboardUrl}/batch/${batchSeq}`;

        await bot.sendMessage(chatId,
          `🎉 <b>Batch ${newBatch.batchCode} berhasil dibuat!</b>\n\n` +
          `👤 <b>Jastiper:</b> ${jastiperName}\n` +
          `🌍 <b>Negara:</b> ${pb.parsedBatch.negara}\n` +
          `🏙️ <b>Kota:</b> ${pb.parsedBatch.kota}\n` +
          `📅 <b>Berangkat:</b> ${pb.parsedBatch.tanggal_berangkat}\n` +
          `📅 <b>Pulang:</b> ${pb.parsedBatch.tanggal_kepulangan}\n` +
          `📦 <b>Kuota:</b> ${pb.parsedBatch.kuota} unit\n\n` +
          `${batchUrl}`,
          {
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [
                [{ text: "💰 Tambah Biaya", callback_data: `goto_biaya:${batchSeq}` }],
                [{ text: "🏠 Kembali ke Menu", callback_data: "menu_main" }],
              ],
            },
          }
        );
        // Update session to authenticated so user stays logged in and can navigate
        const state = session.state as { token: string; userId: number; email?: string };
        const tokenEmail = getEmailFromToken(state.token);
        updateSession(chatId, {
          stage: "authenticated",
          userId: state.userId,
          email: tokenEmail,
          token: state.token,
        });
      } catch (err) {
        const errMsg = String((err as Error).message);
        // Handle duplicate batch error
        if (errMsg.includes("DUPLICATE_BATCH")) {
          const state = session.state as { token: string; userId: number; email?: string };
          const tokenEmail = getEmailFromToken(state.token);
          updateSession(chatId, {
            stage: "authenticated",
            userId: state.userId,
            email: tokenEmail,
            token: state.token,
          });
          await bot.sendMessage(chatId,
            `⚠️ <b>Batch duplikat!</b>\n\nBatch dengan tanggal berangkat dan pulang yang sama sudah ada untuk jastiper ini.\n\nGanti tanggal atau ketik /menu untuk pilih menu lain.`, MD);
          return;
        }
        await bot.sendMessage(chatId, `<b>Gagal:</b> ${errMsg.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}`, MD);
        resetSession(chatId);
      }
      return;
    } else if (query.data === "confirm_tidak") {
      await bot.answerCallbackQuery(query.id);
      if (!pendingBatch || pendingBatch.chatId !== chatId) {
        await bot.sendMessage(chatId, "Session expired. Ketik /menu untuk mulai lagi.", MD);
        pendingBatch = null;
        resetSession(chatId);
        return;
      }
      // Ulangi — kirim ulang form tanpa ubah stage
      pendingBatch.corrections = [];
      if (pendingBatch.isNewJastiper) {
        await bot.sendMessage(chatId, TEMPLATES.jastiperBaruStep1_form, MD);
        await bot.sendMessage(chatId, TEMPLATES.jastiperBaruStep1_guide, MD);
      } else {
        await bot.sendMessage(chatId, TEMPLATES.jastiperLamaStep2_form, MD);
        await bot.sendMessage(chatId, TEMPLATES.jastiperLamaStep2_guide, MD);
      }
      return;
    } else if (query.data === "dup_hapus_lama") {
      await bot.answerCallbackQuery(query.id);
      if (!pendingBatch || !pendingBatch.duplicateExistingCode) {
        await bot.sendMessage(chatId, "Session expired. Silakan mulai lagi dari /menu.", MD);
        return;
      }
      const state2 = { token: getAuthToken(session.state)! };
      const oldCode = pendingBatch.duplicateExistingCode;
      try {
        // Find the old batch by code across ALL profiles with the same name
        const profiles = await getProfiles(state2.token);
        const nameNormalized = (pendingBatch.profileName ?? pendingBatch.jastiperName ?? "").trim().toLowerCase();
        const matchingProfiles = profiles.filter(p => p.name.trim().toLowerCase() === nameNormalized);
        let oldBatch: { id: number; batchCode: string } | null = null;
        for (const prof of matchingProfiles) {
          const batches = await getBatches(state2.token, prof.id);
          const found = batches.find(b => b.batchCode === oldCode);
          if (found) { oldBatch = found; break; }
        }
        if (!oldBatch) {
          await bot.sendMessage(chatId, `Batch lama <code>${oldCode}</code> tidak ditemukan.`, MD);
          pendingBatch = null;
          return;
        }
        await deleteBatch(state2.token, oldBatch.id);
        await bot.sendMessage(chatId, `🗑️ Batch <code>${oldCode}</code> dihapus. Menyimpan batch baru...`, MD);
        // Capture values and find correct profile ID
        const targetProfile = matchingProfiles[0];
        const savedBatch = { ...pendingBatch! };
        savedBatch.profileId = targetProfile.id;
        savedBatch.jastiperName = targetProfile.name;
        pendingBatch = null;
        // Retry create with same data but correct profile
        const batchOrder = await getNextBatchOrder(state2.token, savedBatch.profileId);
        const batchName = `Batch #${String(batchOrder).padStart(3, "0")}`;
        const offlineStore = savedBatch.parsedBatch.offlineStoreName ? `${savedBatch.parsedBatch.offlineStoreName} (Offline)` : "";
        const onlineStore = savedBatch.parsedBatch.onlineStoreName ? `${savedBatch.parsedBatch.onlineStoreName} (Online)` : "";
        const storeName = [onlineStore, offlineStore].filter(Boolean).join(" & ") || undefined;
        const newBatch = await createBatch(state2.token, {
          profileId: savedBatch.profileId,
          batchName,
          batchOrder,
          country: savedBatch.parsedBatch.negara,
          city: savedBatch.parsedBatch.kota,
          departureDate: toIsoDate(savedBatch.parsedBatch.tanggal_berangkat),
          returnDate: toIsoDate(savedBatch.parsedBatch.tanggal_kepulangan),
          totalUnit: savedBatch.parsedBatch.kuota,
          procurementMethod: normalizeMethod(savedBatch.parsedBatch.metode),
          storeName,
          status: "deal",
        });
        const dashboardUrl = process.env.DASHBOARD_URL ?? "https://localhost:8082";
        const batchSeq = String(parseInt(newBatch.batchCode?.split("-").pop() ?? String(newBatch.id), 10));
        const batchUrl = `${dashboardUrl}/batch/${batchSeq}`;
        await bot.sendMessage(chatId,
          `🎉 <b>Batch ${newBatch.batchCode} berhasil dibuat!</b>\n\n` +
          `👤 <b>Jastiper:</b> ${targetProfile.name}\n` +
          `🌍 <b>Negara:</b> ${savedBatch.parsedBatch.negara}\n` +
          `🏙️ <b>Kota:</b> ${savedBatch.parsedBatch.kota}\n` +
          `📅 <b>Berangkat:</b> ${savedBatch.parsedBatch.tanggal_berangkat}\n` +
          `📅 <b>Pulang:</b> ${savedBatch.parsedBatch.tanggal_kepulangan}\n` +
          `📦 <b>Kuota:</b> ${savedBatch.parsedBatch.kuota} unit\n\n` +
          `${batchUrl}`,
          {
            parse_mode: "HTML",
            reply_markup: {
              inline_keyboard: [
                [{ text: "💰 Tambah Biaya", callback_data: `goto_biaya:${batchSeq}` }],
                [{ text: "🏠 Kembali ke Menu", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      } catch (err) {
        console.error("[dup_hapus_lama error]", (err as Error).message);
        await bot.sendMessage(chatId, `Gagal menghapus batch lama: ${(err as Error).message}`, MD);
        return;
      }
    } else if (query.data === "dup_batal") {
      await bot.answerCallbackQuery(query.id);
      pendingBatch = null;
      await bot.sendMessage(chatId, "Batch baru tidak jadi disimpan. Silakan mulai lagi dari /menu.", MD);
      return;
    } else if (query.data?.startsWith("goto_biaya:")) {
      const seqStr = query.data.replace("goto_biaya:", "");
      const seq = parseInt(seqStr, 10);
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const token = (session.state as { token: string }).token;
      await bot.answerCallbackQuery(query.id);

      try {
        // getBatchDetail now interprets parameter as sequence number
        const batch = await getBatchDetail(token, seq);
        const greetingData = buildBiayaGreetingData(batch);
        const batchSeq = parseInt(batch.batchCode?.split("-").pop() ?? String(seq), 10);
        const batchDbId = batch.id;

        updateSession(chatId, {
          stage: "biaya_unit_input",
          batchDbId,
          batchSeq,
          batchCode: batch.batchCode,
          token,
        });

        await bot.sendMessage(chatId,
          TEMPLATES.biayaGreeting(greetingData),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
                [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
      } catch (err) {
        await bot.sendMessage(chatId, `Gagal memuat batch: ${(err as Error).message}`, MD);
      }
      return;
    } else if (query.data?.startsWith("biaya_unit:")) {
      const batchSeq = parseInt(query.data.replace("biaya_unit:", ""), 10);
      const callbackKey = `biaya_unit:${chatId}:${batchSeq}`;
      if (!tryClaimCallback(callbackKey)) return;
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const token = (session.state as { token: string }).token;
      await bot.answerCallbackQuery(query.id);

      try {
        const batch = await getBatchDetail(token, batchSeq);
        updateSession(chatId, {
          stage: "biaya_unit_input",
          batchDbId: batch.id,
          batchSeq,
          batchCode: batch.batchCode,
          token,
        });

        const filled = batch.totalUnitsAdded ?? 0;
        const total = batch.totalUnit;

        // Rule 2: jika 3/3, kuota sudah terpenuhi
        if (filled >= total) {
          await bot.sendMessage(chatId,
            `<b>📦 INPUT BIAYA UNIT</b>\n\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Kuota batch <b>${batch.batchCode}</b> sudah terpenuhi!\n` +
            `Semua <b>${total} unit</b> sudah terisi.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Gunakan <b>📋 Biaya Lainnya</b> untuk menambahkan biaya opsional.`,
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
                  [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${batchSeq}` }],
                  [{ text: "← Kembali", callback_data: "menu_main" }],
                ],
              },
            }
          );
          return;
        }

        // Rule 1: jika 2/3, hanya tampilkan Unit 3
        const remaining = total - filled;
        await bot.sendMessage(chatId,
          TEMPLATES.biayaUnitTemplateRemaining(remaining, filled, total, batch.country, batch.procurementMethod),
          MD
        );
        await bot.sendMessage(chatId, TEMPLATES.biayaUnitTemplate2(batch.country), MD);
      } catch (err) {
        await bot.sendMessage(chatId, `Gagal memuat template: ${(err as Error).message}`, MD);
      }
      return;
    } else if (query.data?.startsWith("biaya_lain:")) {
      const batchSeq = parseInt(query.data.replace("biaya_lain:", ""), 10);
      const callbackKey = `biaya_lain:${chatId}:${batchSeq}`;
      if (!tryClaimCallback(callbackKey)) return;
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const token = (session.state as { token: string }).token;
      await bot.answerCallbackQuery(query.id);

      try {
        const batch = await getBatchDetail(token, batchSeq);
        const filled = batch.totalUnitsAdded ?? 0;
        const total = batch.totalUnit;

        if (filled < total) {
          await bot.sendMessage(chatId,
            `<b>📋 INPUT BIAYA LAINNYA</b>\n\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Belum bisa menambah biaya lainnya.\n\n` +
            `Syarat: <b>Semua unit harus sudah terisi lengkap</b>.\n` +
            `Saat ini: <b>${filled}/${total} unit</b> terisi.\n\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `Lengkapi dulu data unit via <b>📱 Biaya Unit</b>,` +
            ` lalu coba lagi.`,
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
                  [{ text: "← Kembali", callback_data: "menu_main" }],
                ],
              },
            }
          );
          return;
        }

        // All units filled — show category selection with existing costs
        const costs = await getCosts(token, batch.id);
        const otherCosts = costs
            .filter(c => c.category !== "unit")
            .map(c => ({
                itemName: c.itemName,
                amount: c.amount,
                originalAmount: c.originalAmount,
                currency: c.currency,
                isPaid: c.isPaid,
                category: c.category,
            }));

        updateSession(chatId, {
          stage: "biaya_lain_input",
          batchDbId: batch.id,
          batchSeq,
          batchCode: batch.batchCode,
          token,
          biayaLainCategory: null,
          biayaLainData: null,
        });

        await bot.sendMessage(chatId,
          TEMPLATES.biayaLainCategorySelect(batch.batchCode, otherCosts.length > 0 ? otherCosts : undefined),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "🚚 Ongkir Luar Negeri", callback_data: `bl_cat:ongkir_cina:${batchSeq}` },
                  { text: "🚚 Ongkir Indo", callback_data: `bl_cat:ongkir_indo:${batchSeq}` },
                ],
                [
                  { text: "💰 Fee Jastip", callback_data: `bl_cat:fee_jastip:${batchSeq}` },
                  { text: "🏛️ Pajak & Bea", callback_data: `bl_cat:pajak:${batchSeq}` },
                ],
                [
                  { text: "🔧 Servis", callback_data: `bl_cat:servis:${batchSeq}` },
                  { text: "📦 Dus", callback_data: `bl_cat:dus:${batchSeq}` },
                ],
                [{ text: "📝 Isi Semua Sekaligus", callback_data: `bl_cat:all:${batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      } catch (err) {
        await bot.sendMessage(chatId, `Gagal memuat batch: ${(err as Error).message}`, MD);
        return;
      }
    } else if (query.data?.startsWith("bl_cat:")) {
      const parts = query.data.split(":");
      const category = parts[1];
      const batchSeq = parseInt(parts[2], 10);
      if (!isAuth(session.state)) {
        await bot.answerCallbackQuery(query.id, { text: "Kamu belum login", show_alert: true });
        return;
      }
      const token = (session.state as { token: string }).token;
      await bot.answerCallbackQuery(query.id);

      const state = session.state as { token: string; batchDbId: number; batchSeq: number; batchCode: string };
      updateSession(chatId, { stage: "biaya_lain_input" as const, token: state.token, batchDbId: state.batchDbId, batchSeq: state.batchSeq, batchCode: state.batchCode, biayaLainCategory: category, biayaLainData: null });

      try {
        const batch = await getBatchDetail(token, batchSeq);
        const negara = batch.country ?? "";
        const currencyNegara = negara.toLowerCase().includes("jepang") ? "JPY"
          : negara.toLowerCase().includes("china") || negara.toLowerCase().includes("cina") ? "RMB"
          : "IDR";

        if (category === "ongkir_cina") {
          const negaraLabel = negara.includes("Jepang") ? "Jepang" : negara.includes("China") ? "Cina" : negara || "Luar Negeri";
          await bot.sendMessage(chatId, TEMPLATES.biayaLainOngkirCinaForm(negaraLabel, currencyNegara), MD);
        } else if (category === "ongkir_indo") {
          await bot.sendMessage(chatId, TEMPLATES.biayaLainOngkirIndoForm(), MD);
        } else if (category === "fee_jastip") {
          await bot.sendMessage(chatId, TEMPLATES.biayaLainFeeJastipForm(), MD);
        } else if (category === "pajak") {
          const units = batch.units ?? [];
          const unitDetails = batch.unitDetails ?? [];
          const quota = batch.totalUnit ?? 0;
          const unitList = units.length > 0
            ? units.map((u, i) => `  #${i + 1} ${u.model || "Tanpa nama"}${u.imei ? ` (IMEI: ${u.imei})` : ""}`).join("\n")
            : unitDetails.length > 0
              ? unitDetails.map((u, i) => {
                const label = u.itemName || `Unit ${i + 1}`;
                const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
                return `  #${i + 1} ${label}${imei}`;
              }).join("\n")
              : quota > 0
                ? Array.from({ length: quota }, (_, i) => `  #${i + 1} Unit ${i + 1}`).join("\n")
                : "  (tidak ada data unit)";
          updateSession(chatId, {
            stage: "pajak_tipe" as const,
            batchSeq,
            batchDbId: batch.id,
            batchCode: batch.batchCode,
            token,
            negara: negara,
            quota,
            units,
            unitDetails,
            unitCostIds: (batch as any).unitCostIds,
            email: (session.state as { email?: string }).email,
            userId: (session.state as { userId?: number }).userId ?? 0,
          });
          await bot.sendMessage(chatId,
            `<b>🏛️ PAJAK & BEA</b>\n\nMaks 2 unit per item pajak.\n\n━━━━━━━━━━━━━━━━━━━━\n<b>UNIT YANG TERSEDIA:</b>\n${unitList}\n\n━━━━━━━━━━━━━━━━━━━━\nPilih TIPE:`,
            {
              ...MD,
              reply_markup: {
                inline_keyboard: [
                  [{ text: "1️⃣ BAGI RATA", callback_data: "pajak_tipe:bagi_rata" }],
                  [{ text: "2️⃣ PER UNIT", callback_data: "pajak_tipe:per_unit" }],
                  [{ text: "← Kembali", callback_data: "menu_main" }],
                ],
              },
            }
          );
        } else if (category === "servis") {
          const units = batch.units ?? [];
          const unitDetails = batch.unitDetails ?? [];
          const quota = batch.totalUnit ?? 0;
          const unitList = units.length > 0
            ? units.map((u, i) => `  #${i + 1} ${u.model || "Tanpa nama"}${u.imei ? ` (IMEI: ${u.imei})` : ""}`).join("\n")
            : unitDetails.length > 0
              ? unitDetails.map((u, i) => {
                const label = u.itemName || `Unit ${i + 1}`;
                const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
                return `  #${i + 1} ${label}${imei}`;
              }).join("\n")
              : quota > 0
                ? Array.from({ length: quota }, (_, i) => `  #${i + 1} Unit ${i + 1}`).join("\n")
                : "  (tidak ada data unit)";
          await bot.sendMessage(chatId, TEMPLATES.biayaLainServisForm(unitList), MD);
        } else if (category === "dus") {
          const units = batch.units ?? [];
          const unitDetails = batch.unitDetails ?? [];
          const quota = batch.totalUnit ?? 0;
          const seriesMap = new Map<string, string[]>();
          units.forEach((u, i) => {
            const model = u.model ?? "";
            const match = model.match(/iPhone\s+\d+/i);
            const series = match ? match[0].trim() : "Lainnya";
            if (!seriesMap.has(series)) seriesMap.set(series, []);
            seriesMap.get(series)!.push(String(i + 1));
          });
          let seriesList: string;
          if (seriesMap.size > 0) {
            seriesList = Array.from(seriesMap.entries()).map(([s, u]) => `  • ${s} → Unit ${u.join(", ")}`).join("\n");
          } else if (unitDetails.length > 0) {
            seriesList = unitDetails.map((u, i) => {
              const label = u.itemName || `Unit ${i + 1}`;
              const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
              return `  • ${label}${imei}`;
            }).join("\n");
          } else if (quota > 0) {
            seriesList = Array.from({ length: quota }, (_, i) => `  • Unit ${i + 1}: (unit ${i + 1})`).join("\n");
          } else {
            seriesList = "  (tidak ada data unit)";
          }
          await bot.sendMessage(chatId, TEMPLATES.biayaLainDusForm(seriesList), MD);
        } else if (category === "all") {
          const units = batch.units ?? [];
          const unitDetails = batch.unitDetails ?? [];
          const quota = batch.totalUnit ?? 0;
          let unitList: string;
          if (units.length > 0) {
            unitList = units.map((u, i) => `  • Unit ${i + 1}: ${u.model || "Tanpa nama"}${u.imei ? ` (IMEI: ${u.imei})` : ""}`).join("\n");
          } else if (unitDetails.length > 0) {
            unitList = unitDetails.map((u, i) => {
              const label = u.itemName || `Unit ${i + 1}`;
              const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
              const store = u.store ? ` [${u.store}]` : "";
              return `  • ${label}${imei}${store}`;
            }).join("\n");
          } else if (quota > 0) {
            unitList = Array.from({ length: quota }, (_, i) => `  • Unit ${i + 1}: (unit ${i + 1})`).join("\n");
          } else {
            unitList = "  (tidak ada data unit)";
          }
          await bot.sendMessage(chatId, TEMPLATES.biayaLainAllForm(negara, quota, unitList), MD);
        }
      } catch (err) {
        await bot.sendMessage(chatId, `Gagal memuat form: ${(err as Error).message}`, MD);
      }
      return;
    } else if (query.data?.startsWith("pajak_tipe:")) {
      await bot.answerCallbackQuery(query.id);
      const tipe = query.data!.replace("pajak_tipe:", "") as "bagi_rata" | "per_unit";
      const s = session.state as {
        batchSeq: number; batchDbId: number; batchCode: string;
        token: string; negara: string; quota: number;
        units: Array<{ id: number; model: string | null; imei: string | null }>;
        unitDetails: Array<{ itemName: string | null; imei: string | null; store: string | null }>;
        email?: string; userId?: number;
      };
      updateSession(chatId, {
        stage: "pajak_unit" as const,
        batchSeq: s.batchSeq, batchDbId: s.batchDbId, batchCode: s.batchCode,
        token: s.token, pajakTipe: tipe,
        negara: s.negara, quota: s.quota,
        units: s.units, unitDetails: s.unitDetails,
        email: s.email, userId: s.userId,
        unitNums: [],
      });
      const unitList = s.units.length > 0
        ? s.units.map((u, i) => `  #${i + 1} ${u.model || "Tanpa nama"}${u.imei ? ` (IMEI: ${u.imei})` : ""}`).join("\n")
        : s.unitDetails.length > 0
          ? s.unitDetails.map((u, i) => {
            const label = u.itemName || `Unit ${i + 1}`;
            const imei = u.imei ? ` (IMEI: ${u.imei})` : "";
            return `  #${i + 1} ${label}${imei}`;
          }).join("\n")
          : s.quota > 0
            ? Array.from({ length: s.quota }, (_, i) => `  #${i + 1} Unit ${i + 1}`).join("\n")
            : "  (tidak ada data unit)";
      const tipeLabel = tipe === "bagi_rata" ? "BAGI RATA" : "PER UNIT";
      await bot.sendMessage(chatId,
        `TIPE: ${tipeLabel}\n\n━━━━━━━━━━━━━━━━━━━━\nKetik unit yang ingin didaftarkan.\n\nContoh:\n#1,#3\n(atau #1 saja jika 1 unit)\n\n━━━━━━━━━━━━━━━━━━━━\n<b>UNIT YANG TERSEDIA:</b>\n${unitList}`,
        MD
      );
      return;
    } else if (query.data?.startsWith("bl_save:")) {
      await bot.answerCallbackQuery(query.id);
      if (!isAuth(session.state)) {
        await bot.sendMessage(chatId, "Session expired. Mulai ulang dari menu utama.", MD);
        return;
      }
      const paymentStatus = query.data === "bl_save:lunas" ? "lunas" : "dp";
      const state = session.state as {
        token: string; batchDbId: number; batchSeq: number; batchCode: string;
        biayaLainCategory: string | null; biayaLainData: Record<string, any> | null;
      };
      const { token, batchDbId, batchSeq, batchCode, biayaLainCategory: category, biayaLainData: data } = state;

      if (!category || !data) {
        await bot.sendMessage(chatId, "Session expired. Mulai ulang dari menu utama.", MD);
        return;
      }

      const isPaid = paymentStatus === "lunas";
      const nominal = data.nominal ?? 0;
      const paidAmount = isPaid ? nominal : 0;

      const msgSending = await bot.sendMessage(chatId, "Menyimpan...", MD);

      try {
        // Build cost item based on category
        if (category === "ongkir_cina") {
          await addCost(token, {
            batchId: batchDbId,
            category: "ongkir_cina",
            itemName: "Ongkir Luar Negeri",
            amount: data.nominal,
            quantity: data.unitCount || 1,
            currency: data.currency || "RMB",
            exchangeRate: data.kurs || 1,
            originalAmount: data.nominal,
            isPaid,
            paidAmount,
          });
        } else if (category === "ongkir_indo") {
          await addCost(token, {
            batchId: batchDbId,
            category: "ongkir_indo",
            itemName: "Ongkir Indonesia",
            amount: data.nominal,
            quantity: data.unitCount || 1,
            currency: "IDR",
            exchangeRate: 1,
            isPaid,
            paidAmount,
          });
        } else if (category === "fee_jastip") {
          await addCost(token, {
            batchId: batchDbId,
            category: "fee_jastip",
            itemName: "Fee Jastip",
            amount: data.nominal,
            quantity: data.unitCount || 1,
            currency: "IDR",
            exchangeRate: 1,
            isPaid,
            paidAmount,
          });
        } else if (category === "pajak") {
          await addCost(token, {
            batchId: batchDbId,
            category: "pajak",
            itemName: data.nama ?? "Pajak Orang",
            amount: data.nominal,
            currency: data.currency || "IDR",
            exchangeRate: data.kurs || 1,
            originalAmount: data.nominal,
            unitIds: data.unitIds ?? undefined,
            unitAmounts: data.unitAmounts ?? undefined,
            isPaid,
            paidAmount,
          });
        } else if (category === "servis") {
          await addCost(token, {
            batchId: batchDbId,
            category: "servis",
            itemName: data.itemName,
            amount: data.nominal,
            currency: "IDR",
            exchangeRate: 1,
            unitIds: data.unitIds ?? undefined,
            isPaid,
            paidAmount,
          });
        } else if (category === "dus") {
          await addCost(token, {
            batchId: batchDbId,
            category: "dus",
            itemName: `Dus ${data.seri}`,
            amount: data.nominal,
            currency: "IDR",
            exchangeRate: 1,
            series: data.seri,
            unitIds: data.unitIds ?? undefined,
            isPaid,
            paidAmount,
          });
        }

        await bot.editMessageText(
          TEMPLATES.biayaLainSaved(
            category === "ongkir_cina" ? "Ongkir Luar Negeri"
            : category === "ongkir_indo" ? "Ongkir Indonesia"
            : category === "fee_jastip" ? "Fee Jastip"
            : category === "pajak" ? "Pajak & Bea"
            : category === "servis" ? "Servis"
            : "Dus",
            data.itemName ?? data.nama ?? data.seri ?? "Biaya",
            batchCode,
            isPaid
          ),
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );

        // Refresh greeting
        const batch = await getBatchDetail(token, batchSeq);
        const greetingData = buildBiayaGreetingData(batch);
        await bot.sendMessage(chatId,
          TEMPLATES.biayaGreeting(greetingData),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
                [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      } catch (err) {
        await bot.deleteMessage(chatId, msgSending.message_id).catch(() => {});
        await bot.sendMessage(chatId, `Gagal menyimpan: ${(err as Error).message}`, MD);
        return;
      }
    } else if (query.data === "bl_save_all") {
      await bot.answerCallbackQuery(query.id);
      if (!isAuth(session.state)) {
        await bot.sendMessage(chatId, "Session expired. Mulai ulang dari menu utama.", MD);
        return;
      }
      const state = session.state as {
        token: string; batchDbId: number; batchSeq: number; batchCode: string;
        biayaLainCategory: string | null; biayaLainData: Record<string, any> | null;
      };
      const { token, batchDbId, batchSeq, batchCode, biayaLainData: data } = state;

      if (!data) {
        await bot.sendMessage(chatId, "Session expired. Mulai ulang dari menu utama.", MD);
        return;
      }

      // Fetch batch to get country for currency and build unit position→ID map
      let negara = "";
      let unitPosToId: number[] = [];
      try {
        const batch = await getBatchDetail(token, batchSeq);
        negara = batch.country ?? "";
        // unitPosToId[position-1] = cost item ID for that unit (1-indexed positions)
        unitPosToId = (batch.costs || [])
          .filter(c => c.category === "unit")
          .map(c => c.id);
      } catch {}
      const currencyOngkirLN = negara.toLowerCase().includes("jepang") ? "JPY"
        : negara.toLowerCase().includes("china") ? "RMB" : "IDR";

      const msgSending = await bot.sendMessage(chatId, "Menyimpan...", MD);
      const savedItems: string[] = [];

      try {
        // Ongkir Luar Negeri
        if (data.ongkirLN) {
          const { nominal, unitCount, kurs } = data.ongkirLN;
          await addCost(token, {
            batchId: batchDbId, category: "ongkir_cina", itemName: "Ongkir Luar Negeri",
            amount: nominal, quantity: unitCount || 1,
            currency: currencyOngkirLN, exchangeRate: kurs || 1, originalAmount: nominal,
            isPaid: false, paidAmount: 0,
          });
          savedItems.push(`Ongkir Luar Negeri (÷${unitCount || 1} unit)`);
        }

        // Ongkir Indonesia — bagi rata per unit
        if (data.ongkirIndo) {
          const { nominal, perUnit, unitCount } = data.ongkirIndo;
          await addCost(token, {
            batchId: batchDbId, category: "ongkir_indo", itemName: "Ongkir Indonesia",
            amount: nominal, quantity: unitCount || 1,
            currency: "IDR", exchangeRate: 1,
            isPaid: false, paidAmount: 0,
          });
          savedItems.push(`Ongkir Indonesia (÷${unitCount || 1} unit)`);
        }

        // Fee Jastip — bagi rata per unit
        if (data.fee) {
          const { nominal, perUnit, unitCount } = data.fee;
          await addCost(token, {
            batchId: batchDbId, category: "fee_jastip", itemName: "Fee Jastip",
            amount: nominal, quantity: unitCount || 1,
            currency: "IDR", exchangeRate: 1,
            isPaid: false, paidAmount: 0,
          });
          savedItems.push(`Fee Jastip (÷${unitCount || 1} unit)`);
        }

        // Pajak 1 & 2
        for (const pKey of ["pajak1", "pajak2"]) {
          const p = data[pKey];
          if (!p || !p.nominal) continue;
          const nominal = typeof p.nominal === "number" ? p.nominal : (parseFloat(String(p.nominal || "0").replace(/[^\d.]/g, "")) || 0);
          if (nominal <= 0) continue;
          // Convert unit position numbers to actual cost item IDs
          const actualUnitIds = (p.unitIds || [])
            .map((pos: number) => unitPosToId[Number(pos) - 1])
            .filter((id: number) => id !== undefined);
          await addCost(token, {
            batchId: batchDbId, category: "pajak", itemName: p.nama || `Pajak ${pKey === "pajak1" ? "1" : "2"}`,
            amount: nominal, currency: p.currency || "IDR", exchangeRate: p.kurs || 1, originalAmount: nominal,
            unitIds: actualUnitIds.length > 0 ? actualUnitIds : undefined,
            unitAmounts: p.unitAmounts ?? undefined,
            isPaid: false, paidAmount: 0,
          });
          savedItems.push(`Pajak: ${p.nama || `Pajak ${pKey === "pajak1" ? "1" : "2"}`}`);
        }

        // Servis 1 — auto itemName from tipe
        if (data.servis1 && data.servis1.nominal) {
          const nominal = typeof data.servis1.nominal === "number" ? data.servis1.nominal : (parseFloat(String(data.servis1.nominal || "0").replace(/[^\d.]/g, "")) || 0);
          if (nominal > 0) {
            const actualUnitIds = (data.servis1.unitIds || [])
              .map((pos: number) => unitPosToId[Number(pos) - 1])
              .filter((id: number) => id !== undefined);
            await addCost(token, {
              batchId: batchDbId, category: "servis", itemName: data.servis1.itemName || `Servis ${data.servis1.tipe}`,
              amount: nominal, currency: "IDR", exchangeRate: 1,
              unitIds: actualUnitIds.length > 0 ? actualUnitIds : undefined,
              isPaid: false, paidAmount: 0,
            });
            savedItems.push(`Servis: ${data.servis1.itemName || `Servis ${data.servis1.tipe}`}`);
          }
        }

        // Dus 1
        if (data.dus1 && data.dus1.nominal) {
          const nominal = typeof data.dus1.nominal === "number" ? data.dus1.nominal : (parseFloat(String(data.dus1.nominal || "0").replace(/[^\d.]/g, "")) || 0);
          if (nominal > 0 && data.dus1.unitIds && data.dus1.unitIds.length > 0) {
            const actualUnitIds = (data.dus1.unitIds || [])
              .map((pos: number) => unitPosToId[Number(pos) - 1])
              .filter((id: number) => id !== undefined);
            await addCost(token, {
              batchId: batchDbId, category: "dus", itemName: `Dus ${data.dus1.seri || "Lainnya"}`,
              amount: nominal, currency: "IDR", exchangeRate: 1, series: data.dus1.seri || null,
              unitIds: actualUnitIds.length > 0 ? actualUnitIds : undefined,
              isPaid: false, paidAmount: 0,
            });
            savedItems.push(`Dus: ${data.dus1.seri || "-"}`);
          }
        }

        await bot.editMessageText(
          TEMPLATES.biayaLainAllSaved(savedItems, batchCode),
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );

        // Refresh greeting
        const batch = await getBatchDetail(token, batchSeq);
        const greetingData = buildBiayaGreetingData(batch);
        await bot.sendMessage(chatId,
          TEMPLATES.biayaGreeting(greetingData),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${batchSeq}` }],
                [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      } catch (err) {
        await bot.deleteMessage(chatId, msgSending.message_id).catch(() => {});
        await bot.sendMessage(chatId, `Gagal menyimpan: ${(err as Error).message}`, MD);
        return;
      }
    } else if (query.data?.startsWith("biaya_confirm_save")) {
      await bot.answerCallbackQuery(query.id);
      if (!pendingUnitData) {
        await bot.sendMessage(chatId, "Session expired. Kirim ulang data unit.", MD);
        return;
      }
      const p = pendingUnitData;
      const msgSending = await bot.sendMessage(chatId, "Menyimpan...", MD);
      try {
        const results = await Promise.all(p.units.map(async (unit) => {
          const exRate = unit.exchangeRate && unit.exchangeRate > 0 ? unit.exchangeRate : 1;
          const idrAmt = unit.originalAmount * exRate;
          await addCost((session.state as { token: string }).token, {
            batchId: p.batchDbId,
            category: "unit",
            itemName: unit.itemName,
            amount: idrAmt,
            originalAmount: unit.originalAmount,
            exchangeRate: exRate,
            currency: unit.currency.toUpperCase(),
            quantity: 1,
            isPaid: unit.isPaid,
            paidAmount: unit.isPaid ? idrAmt : 0,
            imei: unit.imei || null,
            storeSource: unit.store || null,
          });
          return 1;
        }));
        const saved = results.reduce((a, b) => a + b, 0);
        pendingUnitData = null;
        await bot.editMessageText(
          `<b>✅ ${saved} unit berhasil disimpan!</b>\n\nBatch <code>${p.batchCode}</code> diupdate.`,
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );
        const batch = await getBatchDetail((session.state as { token: string }).token, p.batchSeq);
        const greetingData = buildBiayaGreetingData(batch);
        await bot.sendMessage(chatId,
          TEMPLATES.biayaGreeting(greetingData),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${p.batchSeq}` }],
                [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${p.batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
      } catch (err) {
        await bot.editMessageText(
          `<b>❌ Gagal menyimpan unit.</b>\n\n${(err as Error).message}`,
          { chat_id: chatId, message_id: msgSending.message_id, ...MD }
        );
        pendingUnitData = null;
      }
      return;
    } else if (query.data === "biaya_save_partial") {
      await bot.answerCallbackQuery(query.id);
      if (!pendingUnitData || pendingUnitData.units.length === 0) {
        await bot.sendMessage(chatId, "Session expired. Kirim ulang data unit.", MD);
        return;
      }
      const p = pendingUnitData;
      const token = (session.state as { token: string }).token;

      // Re-parse through AI to get corrections for review
      const msgSending = await bot.sendMessage(chatId, "🔍 AI memvalidasi & perbaikan...", MD);
      const iphoneModels = await getIphoneModels(token);
      const parseResult = await parseUnitData(p.originalInput, p.quota, iphoneModels);
      await bot.deleteMessage(chatId, msgSending.message_id).catch(() => {});

      // Apply corrections to units
      let unitsToSave = parseResult.detectedUnits;
      if (parseResult.corrections.length > 0) {
        unitsToSave = applyCorrectionsToUnits(unitsToSave, parseResult.corrections);
        pendingUnitData = {
          ...p,
          units: unitsToSave,
          corrections: parseResult.corrections,
          originalInput: p.originalInput,
          awaitingConfirm: true,
        };
        await bot.sendMessage(chatId,
          TEMPLATES.biayaUnitCorrections(parseResult.corrections),
          {
            ...MD,
            reply_markup: {
              inline_keyboard: [
                [{ text: "✅ YA - Terapkan & Simpan", callback_data: "biaya_confirm_partial" }],
                [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${p.batchSeq}` }],
                [{ text: "← Kembali", callback_data: "menu_main" }],
              ],
            },
          }
        );
        return;
      }

      // No corrections — show validation summary directly
      pendingUnitData = {
        ...p,
        units: unitsToSave,
        corrections: [],
        originalInput: p.originalInput,
        awaitingConfirm: true,
      };
      const summaryUnits = unitsToSave.map(u => ({
        unitNum: u.unitNum,
        itemName: u.itemName,
        harga: u.originalAmount,
        currency: u.currency,
        kurs: u.exchangeRate,
        isPaid: u.isPaid,
      }));
      await bot.sendMessage(chatId,
        TEMPLATES.biayaUnitValidasi(summaryUnits, p.batchCode),
        {
          ...MD,
          reply_markup: {
            inline_keyboard: [
              [{ text: "✅ YA - Simpan", callback_data: "biaya_confirm_save" }],
              [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${p.batchSeq}` }],
              [{ text: "← Kembali", callback_data: "menu_main" }],
            ],
          },
        }
      );
      return;
    } else if (query.data === "biaya_confirm_partial") {
      // User confirmed partial save after seeing corrections
      await bot.answerCallbackQuery(query.id);
      if (!pendingUnitData || !pendingUnitData.awaitingConfirm) {
        await bot.sendMessage(chatId, "Session expired. Kirim ulang data unit.", MD);
        return;
      }
      const p = pendingUnitData;
      const token = (session.state as { token: string }).token;
      const msgSending = await bot.sendMessage(chatId, "Menyimpan...", MD);
      const results = await Promise.all(p.units.map(async (unit) => {
        const exRate = unit.exchangeRate && unit.exchangeRate > 0 ? unit.exchangeRate : 1;
        const idrAmt = unit.originalAmount * exRate;
        await addCost(token, {
          batchId: p.batchDbId,
          category: "unit",
          itemName: unit.itemName,
          amount: idrAmt,
          originalAmount: unit.originalAmount,
          exchangeRate: exRate,
          currency: unit.currency.toUpperCase(),
          quantity: 1,
          isPaid: unit.isPaid,
          paidAmount: unit.isPaid ? idrAmt : 0,
          imei: unit.imei || null,
          storeSource: unit.store || null,
        });
        return 1;
      }));
      const saved = results.reduce((a, b) => a + b, 0);
      pendingUnitData = null;
      await bot.editMessageText(
        `<b>✅ ${saved} unit berhasil disimpan!</b>\n\nYang belum terisi: <b>Unit ${p.missingUnits.join(", ")}</b>\n\nBisa dilengkapi nanti via menu 📱 Biaya Unit.`,
        { chat_id: chatId, message_id: msgSending.message_id, ...MD }
      );
      // Refresh greeting
      const batch = await getBatchDetail(token, p.batchSeq);
      const greetingData = buildBiayaGreetingData(batch);
      await bot.sendMessage(chatId,
        TEMPLATES.biayaGreeting(greetingData),
        {
          ...MD,
          reply_markup: {
            inline_keyboard: [
              [{ text: "📱 Biaya Unit", callback_data: `biaya_unit:${p.batchSeq}` }],
              [{ text: "📋 Biaya Lainnya", callback_data: `biaya_lain:${p.batchSeq}` }],
              [{ text: "← Kembali", callback_data: "menu_main" }],
            ],
          },
        }
      );
      return;
    } else if (query.data?.startsWith("biaya_continue_fill:")) {
      await bot.answerCallbackQuery(query.id);
      const unitToFill = parseInt(query.data.replace("biaya_continue_fill:", ""), 10);
      await bot.sendMessage(chatId,
        `<b>🔄 Lanjut isi Unit ${unitToFill}</b>\n\nKetik data Unit ${unitToFill} (minimal: Item, Harga, Kurs, Currency, Payment Status).\n\nContoh:\nUnit ${unitToFill}:\n- Item: iPhone ...\n- Harga: ..., Kurs: ...\n- Currency: ...\n- Payment Status: ...`,
        MD
      );
      return;
    } else if (query.data === "biaya_apply_correction") {
      await bot.answerCallbackQuery(query.id);
      if (!pendingUnitData || pendingUnitData.corrections.length === 0) {
        await bot.sendMessage(chatId, "Session expired. Kirim ulang data unit.", MD);
        return;
      }
      const p = pendingUnitData;
      // Apply corrections
      const correctedUnits = applyCorrectionsToUnits(p.units, p.corrections);
      pendingUnitData = { ...p, units: correctedUnits, corrections: [], originalInput: p.originalInput };
      // Show summary
      const summaryUnits = correctedUnits.map(u => ({
        unitNum: u.unitNum,
        itemName: u.itemName,
        harga: u.originalAmount,
        currency: u.currency,
        kurs: u.exchangeRate,
        isPaid: u.isPaid,
      }));
      await bot.sendMessage(chatId,
        TEMPLATES.biayaUnitValidasi(summaryUnits, p.batchCode),
        {
          ...MD,
          reply_markup: {
            inline_keyboard: [
              [{ text: "✅ YA - Simpan", callback_data: "biaya_confirm_save" }],
              [{ text: "🔄 Kirim Ulang", callback_data: `biaya_unit:${p.batchSeq}` }],
              [{ text: "← Kembali", callback_data: "menu_main" }],
            ],
          },
        }
      );
      return;
    }

    await bot.answerCallbackQuery(query.id);
  } catch (err) {
    console.error("[Callback Error]", (err as Error).message);
    try { await bot.answerCallbackQuery(query.id, { text: "Terjadi error", show_alert: true }); } catch {}
  }
});

// ─── Biaya helpers ─────────────────────────────────────────────────────────────

function buildBiayaGreetingData(batch: BatchDetail) {
  const unitFilled = batch.totalUnitsAdded ?? 0;
  const otherFilled = batch.otherCostsAdded ?? 0;
  console.log(`[biaya greeting] batch=${batch.batchCode} units=${unitFilled}/${batch.totalUnit} other=${otherFilled}`);
  return {
    batchCode: batch.batchCode,
    jastiperName: batch.jastiperName,
    negara: batch.country ?? "",
    kota: batch.city ?? "",
    departureDate: formatDateDisplay(batch.departureDate),
    returnDate: formatDateDisplay(batch.returnDate),
    totalUnit: batch.totalUnit,
    status: batch.status,
    unitProgress: { filled: unitFilled, total: batch.totalUnit },
    otherProgress: { filled: otherFilled },
    otherCostsAdded: otherFilled,
  };
}

function formatDateDisplay(isoDate: string): string {
  // Convert YYYY-MM-DD to DD Month YYYY (Indonesian)
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const monthName = months[parseInt(m, 10) - 1] ?? m;
  return `${parseInt(d, 10)} ${monthName} ${y}`;
}

// ─── Error handling ────────────────────────────────────────────────────────────

bot.on("polling_error", (err) => console.error("[Polling]", err.message));
bot.on("error", (err) => console.error("[Error]", err));

console.log("🤖 Jastiper Tracker Bot started!");
console.log(`   Token: ${process.env.TELEGRAM_BOT_TOKEN?.slice(0, 10)}...`);
console.log(`   API:   ${process.env.API_BASE_URL ?? "http://localhost:8000/api"}`);
