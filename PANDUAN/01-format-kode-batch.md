# Format Kode Batch Jastiper

## Rumus

```
XXCCCN-YYY
│││││  │││
│││││  ││└─ Urutan batch keseluruhan (001, 002, ..., 200, 201, dst.)
│││││  └─── Digit batch ke-N jastiper ini (1, 2, 3, ...)
││││└─────── 2 huruf kode negara
││└────────── 2 huruf inisial nama jastiper
└──────────── 2 huruf nama
```

## Aturan

### 1. 2 Huruf Inisial Nama
Ambil huruf pertama nama depan + huruf pertama kata kedua.

| Nama Lengkap | Inisial |
|---|---|
| AMINAH IKA SARI | AI |
| ELSERA YULIANA | EY |
| LUJENG LUTHFIA | LL |

**Jika bentrok** (misal AMELIA ANGGI = AA dengan jastiper lain), ambil 3 huruf:
```
AMELIA ANGGI → AGA
```

### 2. 2 Huruf Kode Negara

| Negara | Kode |
|---|---|
| China | CH |
| Japan | JP |
| Indonesia | ID |
| Korea | KR |
| Taiwan | TW |
| Malaysia | MY |
| Thailand | TH |
| Singapore | SG |
| Hong Kong | HK |
| Vietnam | VN |

### 3. Digit Batch Jastiper
Nomor urut batch yang pernah dibuat oleh jastiper **tersebut** (reset per jastiper, bukan per negara).

Contoh:
- Aminah batch 1 ke China → `AICH1`
- Aminah batch 2 ke China → `AICH2`
- Aminah batch 3 ke **Jepang** → `AIJP3` ← angka tetap 3 karena batch ke-3 dia, bukan reset ke 1 karena negara berbeda

### 4. 3 Digit Urutan Batch Keseluruhan
Nomor urut batch di sistem (tidak pernah reset, monoton naik). Urutannya = **urutan pembuatan batch** (batch pertama dibuat = 001), bukan urutan tanggal keberangkatan — jadi kode tidak bergeser ketika ada batch baru dengan tanggal berangkat lebih awal.

Contoh Aminah:
- Batch 1 Aminah ke China → urutan keseluruhan = 001
- Batch 2 Aminah ke China → urutan keseluruhan = 002
- Batch 3 Aminah ke Japan → urutan keseluruhan = 003

Contoh Elysera:
- Batch 1 Elysera ke China → urutan keseluruhan = 004 (lanjutan dari 003)

## Contoh Lengkap

| Batch | Jastiper | Negara | Batch ke-N | Urutan | Kode |
|---|---|---|---|---|---|
| 1 | Aminah Ika Sari | China | 1 | 001 | AICH1-001 |
| 2 | Aminah Ika Sari | China | 2 | 002 | AICH2-002 |
| 3 | Aminah Ika Sari | Japan | 3 | 003 | AIJP3-003 |
| 4 | Elysera Yuliana | China | 1 | 004 | EYCH1-004 |
| 5 | Aminah Ika Sari | Japan | 4 | 005 | AIJP4-005 |
| 6 | Elysera Yuliana | Japan | 2 | 200 | EYJP2-200 |

## Checklist Sebelum Simpan Batch

- [ ] Inisial nama sudah benar (2 huruf, atau 3 jika bentrok)
- [ ] Kode negara sudah benar (2 huruf)
- [ ] Digit batch jastiper sudah increment dari batch sebelumnya
- [ ] Urutan batch keseluruhan sudah benar dan tidak ada duplikat
- [ ] Format: `XXCCCN-YYY` tanpa spasi dan karakter lain
