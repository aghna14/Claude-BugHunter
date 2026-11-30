# LINMAS Ciamis

**Sistem Informasi Gerbang Aplikasi & Pengamanan** — portal manajemen kerentanan dan keamanan aplikasi untuk Dinas Komunikasi dan Informatika Kabupaten Ciamis.

LINMAS dipakai untuk menginventarisasi aplikasi perangkat daerah (OPD), mencatat temuan kerentanan, menjalankan asesmen keamanan, menerbitkan sertifikat, dan menyediakan **watermark resmi** yang dapat dipasang di website OPD serta diverifikasi publik lewat QR.

---

## Fitur Utama

| Modul | Kemampuan |
| --- | --- |
| **Dashboard** | Statistik temuan, tren 6 bulan, distribusi severity, SLA mendesak, antrean review, aktivitas terbaru |
| **Kerentanan** | Daftar & filter (severity, status, OPD, pencarian), detail temuan (CVSS, evidence, dampak, rekomendasi, progres SLA), catat temuan, ubah status, hapus. Setiap temuan menandai **sumbernya** (manual / pemindaian internal / pemindaian eksternal) |
| **Pemindaian Eksternal** | Unggah hasil pemindaian pihak ketiga (Acunetix, Nessus, Burp, ZAP, Nikto, dll.) dalam format XML/JSON/CSV/Nikto/PDF. Berkas diurai otomatis menjadi daftar temuan yang dapat ditambah/ubah/hapus sebelum disimpan, lalu tiap temuan disimpan sebagai baris kerentanan dengan sumber **eksternal** sehingga ikut alur triase/perbaikan/verifikasi yang sama |
| **Aplikasi OPD** | Inventaris aplikasi, pengajuan aplikasi baru, detail dengan tab ringkasan/temuan/asesmen/sertifikat, review & keputusan, penerbitan sertifikat |
| **Pengajuan** | Antrean review, riwayat keputusan, notifikasi otomatis ke OPD |
| **Asesmen** | Penjadwalan asesmen (pentest / VA / code review), skor risiko, ringkasan hasil, temuan per asesmen |
| **Sertifikat & Watermark** | Sertifikat 12 bulan, watermark SVG/PNG dengan QR verifikasi, kode embed siap tempel, pencabutan sertifikat |
| **Verifikasi Publik** | Halaman `/verify/[kode]` tanpa login, penghitung verifikasi otomatis |
| **Laporan PDF** | Rekap kerentanan (berfilter), laporan per temuan, laporan per aplikasi, inventaris aplikasi, rekap sertifikat — semua berkop LINMAS |
| **Perangkat Daerah** | CRUD OPD dengan statistik aplikasi, cakupan sertifikasi, dan kontak |
| **Pengguna** | CRUD pengguna, reset password, aktif/nonaktif, pembatasan peran |
| **Pengaturan** | Profil, ganti password, tema gelap/terang, ringkasan akun & sistem |
| **Notifikasi** | Pusat notifikasi dengan filter tipe dan status baca |

### Peran & Hak Akses

- **Super Admin / Administrator** — akses penuh, kelola pengguna & OPD, cabut sertifikat.
- **Auditor** — review pengajuan, catat temuan, jalankan asesmen, terbitkan sertifikat.
- **Operator OPD** — hanya melihat data instansinya sendiri, mengajukan aplikasi, memperbarui status perbaikan.

---

## Tumpukan Teknologi

- **Next.js 16.4** (App Router, Turbopack, Server Actions)
- **React 19.3**
- **Prisma 6.19** + **MySQL 8**
- **Tailwind CSS 4.3**
- **Recharts** (grafik), **lucide-react** (ikon)
- **@react-pdf/renderer** (laporan PDF), **sharp** + **qrcode** (watermark)
- **jose** (sesi JWT httpOnly) + **bcryptjs** (password hash)
- **Zod** (validasi formulir)

---

## Menjalankan Secara Lokal

### 1. Prasyarat

- Node.js 22+
- MySQL 8 berjalan di `localhost:3306`

### 2. Konfigurasi lingkungan

Buat file `.env` di root proyek:

```env
DATABASE_URL="mysql://root:drizzle123@localhost:3306/sigap_ciamis"
SESSION_SECRET="ganti-dengan-string-acak-panjang"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_APP_NAME="LINMAS Ciamis"
```

### 3. Siapkan basis data

```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS sigap_ciamis CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
npm install
npx prisma db push
npx prisma db seed
```

### 4. Jalankan

```bash
npm run dev
```

Buka <http://localhost:3000>.

### 5. Build produksi

```bash
npm run build
npm start
```

---

## Akun Demo

| Peran | Email | Password |
| --- | --- | --- |
| Super Admin | `admin@ciamiskab.go.id` | `Admin#123` |
| Auditor | `auditor@ciamiskab.go.id` | `Auditor#123` |
| Operator OPD (Disdik) | `disdik@ciamiskab.go.id` | `Opd#1234` |

Data awal: 30 perangkat daerah, 33 aplikasi, 76 temuan, asesmen, dan 9 sertifikat.

---

## Struktur Proyek

```
prisma/
  schema.prisma        Model data (Opd, User, Application, Assessment,
                       Vulnerability, Certificate, ActivityLog, Notification,
                       Report, ExternalScan, FindingRule)
  seed.ts              Data awal & akun demo
src/
  app/
    (dashboard)/       Halaman terautentikasi (dashboard, kerentanan, aplikasi,
                       pemindaian eksternal, ...)
    actions/           Server Actions (auth, vulnerabilities, external-scans, ...)
    api/
      reports/         Route handler PDF
      external-scans/  Unduhan berkas hasil pemindaian pihak ketiga
      watermark/       Generator watermark SVG/PNG + QR
      search/          Pencarian command palette
    verify/[code]/     Halaman verifikasi publik
    login/             Halaman masuk
  components/          AppShell, badge, modal, chart, pagination, dll.
  lib/                 prisma, auth, constants, utils, pdf/documents,
                       external-scan-parse (parser laporan pihak ketiga)
proxy.ts               Proteksi rute berbasis sesi
```

---

## Alur Sertifikasi

1. OPD mengajukan aplikasi (`/applications/new`).
2. Diskominfo mereview pengajuan (`/submissions` → detail aplikasi).
3. Auditor menjalankan asesmen (`/assessments`) dan mencatat temuan.
4. OPD memperbaiki temuan; status diperbarui hingga **Terverifikasi**.
5. Aplikasi disetujui, lalu **sertifikat diterbitkan**.
6. OPD memasang watermark di footer website:

```html
<a href="http://localhost:3000/verify/SIGAP-2026-0001" target="_blank" rel="noopener">
  <img src="http://localhost:3000/api/watermark/SIGAP-2026-0001?format=png" width="260" alt="Terverifikasi LINMAS" />
</a>
```

QR pada watermark mengarah ke halaman verifikasi publik yang menampilkan status sertifikat secara real-time.

---

## Impor Hasil Pemindaian Pihak Ketiga

Hasil pemindaian dari alat luar (Acunetix, Nessus, Burp Suite, OWASP ZAP, Nikto, atau format generik) tidak berhenti sebagai angka ringkasan. Semua temuan masuk ke **daftar kerentanan yang sama** dengan temuan internal, sehingga dapat ditriase, diperbaiki, diselesaikan, diverifikasi, ditutup, atau ditandai risiko diterima lewat alur standar.

1. Buka **Pemindaian Eksternal** (`/external-scans`) → **Unggah Hasil Pemindaian**.
2. Pilih aplikasi dan berkas laporan. Berkas diurai **di peramban** (XML/JSON/CSV/Nikto) menjadi daftar temuan yang bisa ditambah, diubah, atau dihapus sebelum disimpan. Bila format tidak dikenali (mis. PDF), jumlah temuan diisi manual dan berkas tetap terlampir.
3. Setelah disimpan, tiap temuan menjadi baris `Vulnerability` dengan `source = EXTERNAL`, tenggat SLA sesuai severity, dan notifikasi ke OPD terkait.
4. Temuan ditriase seperti biasa dari halaman detail (ubah status + disposisi). Tindakan ini juga memperbarui ringkasan laporan.
5. Laporan PDF asli (bila ada) digabung ke laporan aplikasi; berkas non-PDF tetap dapat diunduh.
6. Menghapus unggahan akan menghapus temuan impornya (relasi *cascade*).

Deteksi duplikat memakai sidik jari ber-namespace `external|` agar tidak bertabrakan dengan pemindai internal, dan menghormati aturan disposisi (`SUPPRESS` / `ACCEPT` / `SEVERITY`) yang sama.

---

## Catatan Keamanan

- Sesi disimpan pada cookie `httpOnly`, `SameSite=Lax`, berlaku 7 hari.
- Password di-hash dengan bcrypt (cost 10).
- Setiap Server Action memvalidasi input dengan Zod dan memeriksa peran pengguna.
- Data OPD dibatasi pada level query (`opdId`) untuk peran Operator OPD.
- Ganti `SESSION_SECRET` dan password akun demo sebelum dipakai di produksi.

---

© 2026 Dinas Komunikasi dan Informatika Kabupaten Ciamis.