# Jastiper Tracker Telegram Bot

Bot untuk membuat batch baru via Telegram.

## Setup

```bash
cd telegram-bot
cp .env.example .env
# Edit .env — ganti OPENROUTER_API_KEY dengan key kamu
npm install
npm run dev
```

## Perintah

| Perintah | Fungsi |
|---|---|
| `/start` | Mulai & login |
| `/login` | Login manual (email + password) |
| `/logout` | Logout |
| `/newbatch` | Buat batch baru |
| `/cancel` | Batalkan proses |

## Cara Pakai

1. `/start` → bot auto-login (jika `DEFAULT_EMAIL` & `DEFAULT_PASSWORD` di `.env` terisi)
2. `/newbatch` → pilih **Jastiper Baru** atau **Jastiper Lama**
3. Copy-paste template, isi datanya, kirim ke chat
4. AI akan parse & fuzzy match (metode, negara, dll.)
5. Review ringkasan → ketik **YA** untuk simpan, **TIDAK** untuk ulangi

## Template

### Jastiper Baru
```
JASTIPER-BARU
nama: ADIT
no_wa: 083192925747
usn_ig:
negara: CHINA/JEPANG/MALAYSIA
kota:
distrik: (opsional)
Metode Pengadaan: KIRIM HP/OFFLINE/ONLINE
kuota: 5
tanggal_berangkat:
tanggal_kepulangan:
```

### Jastiper Lama
```
JASTIPER-LAMA
no_wa/usn_ig: 083192925747
negara: CHINA/JEPANG/MALAYSIA
kota:
distrik: (opsional)
Metode Pengadaan: KIRIM HP/OFFLINE/ONLINE
kuota: 5
tanggal_berangkat:
tanggal_kepulangan:
```

## Fuzzy Matching

AI (Gemini Flash via OpenRouter) akan menormalisasi:
- `kirimhp`, `kirim hp`, `hp` → `KIRIM HP`
- `offline store`, `tokped` → `OFFLINE`
- `online`, `lazada`, `tiktok shop` → `ONLINE`
- Semua nama negara di-normalisasi ke kapital
