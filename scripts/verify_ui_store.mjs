import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const playwright = await import(
  pathToFileURL("C:/Users/Bliad/Documents/GitHub/IVALORA-GADGET/node_modules/playwright/index.mjs").href
);
const { chromium } = playwright;

const root = path.resolve(import.meta.dirname, "..");
const credentials = JSON.parse(readFileSync(path.join(root, "login.json"), "utf8"));
const OUT = path.join(root, "scripts", "ui-shots");
const BASE = "http://localhost:8083";

const log = (...a) => console.log(...a);

async function main() {
  const browser = await chromium.launch({
    executablePath: "C:/Users/Bliad/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe",
  });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  page.on("pageerror", (e) => log("PAGE ERROR:", e.message));

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', credentials.email);
  await page.fill('input[type="password"]', credentials.password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, "0-login-hasil.png"), fullPage: true });
  log("body text:", (await page.locator("body").innerText()).slice(0, 600));
  await page.getByRole("button", { name: /Batch Baru/i }).waitFor({ timeout: 20000 });
  await page.waitForLoadState("networkidle");
  log("login OK ->", page.url());

  await page.getByRole("button", { name: /Batch Baru/i }).click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, "1-form-buka.png") });

  // Mode Jastiper Baru
  await page.getByRole("button", { name: "Jastiper Baru", exact: true }).click();
  await page.waitForTimeout(300);

  const threadsLabel = page.getByText("Username Thread", { exact: false }).first();
  log("kolom Username Thread ada:", await threadsLabel.isVisible());

  await page.getByPlaceholder("Nama Lengkap").fill("BUDI SANTOSO");
  await page.getByPlaceholder("0812...").first().fill("081234567890");
  await page.getByPlaceholder("username thread").first().fill("budi_santoso");
  await page.screenshot({ path: path.join(OUT, "2-jastiper-baru.png") });

  // Negara + kota
  await page.getByRole("combobox").filter({ hasText: "Pilih Negara" }).click();
  await page.getByPlaceholder("Cari negara...").fill("China");
  await page.getByRole("option", { name: "China" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("combobox").filter({ hasText: /Ketik atau pilih kota/i }).click();
  await page.getByPlaceholder("Ketik nama kota atau distrik...").fill("Guangzhou");
  await page.waitForTimeout(400);
  const cityOption = page.getByRole("option", { name: "Guangzhou" });
  if (await cityOption.count()) {
    await cityOption.click();
  } else {
    await page.getByRole("button", { name: /Tambah "Guangzhou" sebagai kota baru/ }).click();
  }
  await page.waitForTimeout(600);

  // Metode Pengadaan: Offline + Online + Kirim HP
  await page.getByRole("button", { name: /Offline Store/i }).click();
  await page.getByRole("button", { name: /Online Store/i }).click();
  await page.waitForTimeout(400);

  // Nama Store (Offline) -> dropdown
  await page.getByRole("combobox").filter({ hasText: /Contoh: Guang Ann/i }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, "3-dropdown-offline.png") });
  const offlineOptions = await page.getByRole("option").allInnerTexts();
  log("opsi offline store:", JSON.stringify(offlineOptions));

  // Pilih yang tersimpan
  await page.getByRole("option").filter({ hasText: "UNITECH" }).first().click();
  await page.waitForTimeout(300);
  log("nilai offline terpilih:", await page.getByRole("combobox").filter({ hasText: /UNITECH/i }).innerText());

  // Nama Store (Online) -> cari + buat baru
  await page.getByRole("combobox").filter({ hasText: /Contoh: AIHUISHOU/i }).click();
  await page.waitForTimeout(300);
  await page.getByPlaceholder("Cari nama store...").fill("AIHUISHOU");
  await page.waitForTimeout(300);
  const onlineOptions = await page.getByRole("option").allInnerTexts();
  log("opsi online store:", JSON.stringify(onlineOptions));
  await page.getByRole("option").filter({ hasText: "AIHUISHOU" }).first().click();
  await page.waitForTimeout(300);

  // Kirim HP -> dropdown pengirim
  await page.getByRole("button", { name: /Kirim HP/i }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, "4a-setelah-kirim-hp.png"), fullPage: true });
  log("dialog text:", (await page.locator('[role="dialog"]').innerText()).slice(0, 800));
  const senderCombo = page.locator("div.space-y-2").filter({ hasText: "Nama Pengirim" }).getByRole("combobox").first();
  log("nilai pengirim (dari rekomendasi AI):", await senderCombo.innerText());
  await senderCombo.click();
  await page.waitForTimeout(400);
  const senderOptions = await page.getByRole("option").allInnerTexts();
  log("opsi pengirim:", JSON.stringify(senderOptions));
  await page.screenshot({ path: path.join(OUT, "4-dropdown-pengirim.png") });
  await page.getByRole("option").filter({ hasText: "Isna" }).first().click();
  await page.waitForTimeout(300);

  await page.screenshot({ path: path.join(OUT, "5-form-terisi.png"), fullPage: true });

  // A. Buat nilai store baru lewat dropdown
  const offlineCombo = page.locator("div.space-y-2").filter({ hasText: "Nama Store (Offline)" }).getByRole("combobox").first();
  await offlineCombo.click();
  await page.waitForTimeout(300);
  await page.getByPlaceholder("Cari nama store...").fill("DASHATOU BARU");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, "6-tambah-nilai-baru.png") });
  const addNewBtn = page.getByRole("button", { name: /Tambah "DASHATOU BARU" sebagai nama baru/ });
  if (await addNewBtn.count()) await addNewBtn.click();
  else await page.getByRole("option").filter({ hasText: "DASHATOU BARU" }).first().click();
  await page.waitForTimeout(800);
  log("offline store setelah buat baru:", await offlineCombo.innerText());

  // B. Offline == Online (seller sama) harus ditolak
  const onlineCombo = page.locator("div.space-y-2").filter({ hasText: "Nama Store (Online)" }).getByRole("combobox").first();
  await onlineCombo.click();
  await page.waitForTimeout(300);
  await page.getByPlaceholder("Cari nama store...").fill("DASHATOU BARU");
  await page.waitForTimeout(300);
  const addBtn = page.getByRole("button", { name: /Tambah "DASHATOU BARU" sebagai nama baru/ });
  if (await addBtn.count()) await addBtn.click();
  else await page.getByRole("option").filter({ hasText: "DASHATOU BARU" }).first().click();
  await page.waitForTimeout(700);
  const warningVisible = await page.getByText("Nama store offline dan online tidak boleh sama").isVisible();
  log("peringatan seller dobel muncul:", warningVisible);
  await page.screenshot({ path: path.join(OUT, "7-seller-dobel.png"), fullPage: true });

  // C. Kembalikan online store, isi tanggal, lalu simpan
  await onlineCombo.click();
  await page.waitForTimeout(300);
  await page.getByPlaceholder("Cari nama store...").fill("AIHUISHOU");
  await page.waitForTimeout(300);
  await page.getByRole("option").filter({ hasText: "AIHUISHOU" }).first().click();
  await page.waitForTimeout(500);
  log("peringatan hilang setelah diganti:", !(await page.getByText("Nama store offline dan online tidak boleh sama").isVisible()));

  const depBtn = page.locator("div.space-y-2").filter({ hasText: "Berangkat" }).getByRole("button").first();
  await depBtn.click();
  await page.waitForTimeout(600);
  const dayButtons = await page.locator('td[role="gridcell"] button').allInnerTexts();
  log("tombol hari:", JSON.stringify(dayButtons.slice(0, 40)));
  await page.screenshot({ path: path.join(OUT, "8a-kalender.png"), fullPage: true });
  await page.locator('td[role="gridcell"] button').filter({ hasText: /^10$/ }).first().click();
  await page.waitForTimeout(400);
  const retBtn = page.locator("div.space-y-2").filter({ hasText: "Pulang" }).getByRole("button").first();
  await retBtn.click();
  await page.waitForTimeout(500);
  await page.locator('td[role="gridcell"] button').filter({ hasText: /^20$/ }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, "8-final.png"), fullPage: true });

  const submit = page.getByRole("button", { name: /PROSES & SIMPAN DATA/i });
  log("tombol simpan enabled:", !(await submit.isDisabled()));
  await submit.click();
  await page.waitForTimeout(2500);
  log("url setelah simpan:", page.url());
  log("toast:", (await page.locator("body").innerText()).includes("Batch baru berhasil dibuat"));
  await page.screenshot({ path: path.join(OUT, "9-hasil-simpan.png"), fullPage: true });

  await browser.close();
}

main().catch((err) => {
  console.error("GAGAL:", err);
  process.exit(1);
});
