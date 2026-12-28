# GigsHub API — Final Project Pengembangan Web Service

REST API backend untuk **GigsHub**, aplikasi pendamping acara musik dan konser
(event & concert companion). Backend ini dibangun ulang dengan **Node.js, Express.js,
Sequelize, dan PostgreSQL** berdasarkan gambaran kebutuhan pada SRS GigsHub (mata kuliah PAM).

| | |
|---|---|
| **Nama** | Mayzi Try Hardi Putra |
| **Repository** | https://github.com/mayzihardiputra/0254_GigsHub_PWS |
| **Deployment** | https://0254-gigs-hub-pws.vercel.app |
| **Swagger UI** | https://0254-gigs-hub-pws.vercel.app/api-docs |
| **Chatbot** | https://0254-gigs-hub-pws.vercel.app/chatbot |
| **ERD** | [Google Docs](https://docs.google.com/document/d/1efmS6y5IUp0NK4qLmcHt06TO16PNB9e75VB6nbcc2HM/edit?usp=sharing) |
| **Use Case Diagram** | [Google Docs](https://docs.google.com/document/d/1efmS6y5IUp0NK4qLmcHt06TO16PNB9e75VB6nbcc2HM/edit?usp=sharing) |

## Teknologi

| Komponen | Teknologi |
|---|---|
| Backend | Node.js, Express.js 5 |
| Database & ORM | PostgreSQL (Supabase saat deploy), Sequelize |
| Security | JWT (access + refresh token), bcrypt, rate limit, middleware RBAC |
| Validasi | express-validator |
| Dokumentasi | Swagger UI / OpenAPI 3.0.3 |
| Deployment | Vercel |

## Arsitektur & Struktur Folder

```
Client (Mobile / Postman / Swagger)
        │  HTTP + JSON
        ▼
routes/ ──► middleware/ ──► controller/ ──► models/ (Sequelize) ──► PostgreSQL
```

```
├── chatbot/         # aturan chatbot: pemahaman teks, maksud pertanyaan, dan jawaban
├── config/          # konfigurasi koneksi database (development & production)
├── controller/      # logika tiap fitur (request → response)
├── docs/            # openapi.json, modules/ (dokumentasi per fitur), route Swagger UI
├── middleware/      # autentikasi JWT, RBAC, validasi, rate limit, error handler
├── models/          # model Sequelize + relasi antar tabel
├── public/          # halaman chatbot (HTML, CSS, JavaScript)
├── routes/          # definisi endpoint per modul
├── scripts/         # sinkronisasi tabel & seeder data demo
├── tests/           # smoke test (node:test)
├── utils/           # AppError, token, tanggal, pencarian, cek kepemilikan event
├── validators/      # aturan validasi input per fitur
├── index.js         # entry point Express (diekspor untuk Vercel)
└── vercel.json
```

## Desain Database

Enam entitas saling berelasi (memenuhi syarat minimal 4 entitas):

```mermaid
erDiagram
    users ||--o{ events : "mengelola (id_organizer)"
    users ||--o{ orders : "membuat"
    users ||--o{ reviews : "menulis"
    events ||--o{ lineups : "memiliki"
    events ||--o{ ticket_categories : "menjual"
    events ||--o{ reviews : "menerima"
    ticket_categories ||--o{ orders : "dipesan"

    users {
        int id_user PK
        string nama
        string email UK
        string password_hash
        string no_telepon
        enum role "USER | ORGANIZER"
        string refresh_token_hash
    }
    events {
        int id_event PK
        int id_organizer FK
        string judul
        text deskripsi
        string genre
        string nama_venue
        string kota
        string alamat_venue
        datetime tanggal_mulai
        datetime tanggal_selesai
        string poster_url
        enum status "DRAFT | PUBLISHED | SELESAI | DIBATALKAN"
        boolean is_active
    }
    lineups {
        int id_lineup PK
        int id_event FK
        string nama_artis
        string genre
        string panggung
        datetime waktu_mulai
        datetime waktu_selesai
        int urutan_tampil
        text deskripsi
    }
    ticket_categories {
        int id_kategori_tiket PK
        int id_event FK
        string nama_kategori
        decimal harga
        int kuota
        int terjual
        int maks_per_pesanan
        datetime mulai_jual
        datetime akhir_jual
        text deskripsi
        boolean is_active
    }
    orders {
        int id_order PK
        string kode_order UK
        int id_user FK
        int id_kategori_tiket FK
        int jumlah_tiket
        decimal harga_satuan
        decimal total_harga
        enum status_order
        datetime batas_pembayaran
        datetime tanggal_bayar
        string kode_eticket UK
        enum status_checkin "BELUM | SUDAH"
        datetime waktu_checkin
        boolean is_hidden
    }
    reviews {
        int id_review PK
        int id_user FK
        int id_event FK
        int rating "1-5"
        text komentar
    }
```

Aturan integritas referensial mengikuti SRS: `events`, `ticket_categories`, dan `orders`
memakai `ON DELETE RESTRICT` agar riwayat transaksi aman; `lineups` dan `reviews` memakai
`ON DELETE CASCADE`. Semua tabel memiliki `created_at` dan `updated_at`.

## Menjalankan di Lokal

1. Install dependency: `npm install`
2. Buat database PostgreSQL bernama `gigshub_db`.
3. Salin `.env.example` menjadi `.env`, isi `DB_PASS` serta `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET`
   (buat secret acak dengan `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
4. Buat tabel: `npm run db:sync`
5. Isi data demo (3 akun, 3 event, lineup, kategori tiket, pesanan, dan ulasan): `npm run db:seed`
6. Jalankan server: `npm run dev` (atau `npm start`)
7. Buka Swagger UI: http://localhost:3000/api-docs
8. Jalankan test: `npm test`

### Akun Demo

| Role | Email | Password |
|---|---|---|
| ORGANIZER | organizer@gigshub.id | Password123 |
| USER | user@gigshub.id | Password123 |
| USER | sari@gigshub.id | Password123 |

Untuk mencoba ulasan, gunakan event `Surabaya Indie Fest` yang sudah berlangsung. Akun `user@gigshub.id`
memiliki tiket LUNAS tetapi belum menulis ulasan; ID event-nya terlihat pada `GET /api/orders`.

## Autentikasi

- **Access token** (JWT, 60 menit) berisi `id_user` dan `role`, dikirim lewat header
  `Authorization: Bearer <access_token>`.
- **Refresh token** (JWT, 7 hari) memakai secret berbeda. Server hanya menyimpan
  **hash SHA-256**-nya di kolom `refresh_token_hash`.
- Refresh token **dirotasi** setiap kali dipakai: token lama langsung tidak berlaku.
- **Logout** menghapus hash refresh token sehingga sesi tidak bisa diperbarui lagi.
- Login dibatasi **5 percobaan/menit/IP**.
- **RBAC**: middleware `authorize('ORGANIZER')` menolak role lain dengan HTTP 403.

## Daftar Endpoint

Format response sukses `{ "message", "data" }`, response error `{ "message", "errors" }`.

| Method | Endpoint | Akses | Keterangan | Status |
|---|---|---|---|---|
| POST | `/api/auth/register` | Publik | Registrasi akun USER / ORGANIZER | ✅ |
| POST | `/api/auth/login` | Publik | Login, terbit access + refresh token | ✅ |
| POST | `/api/auth/refresh` | Publik (refresh token) | Perbarui token (rotasi) | ✅ |
| POST | `/api/auth/logout` | Login | Revokasi refresh token | ✅ |
| GET | `/api/auth/me` | Login | Profil user yang login | ✅ |
| GET | `/api/events?q=&genre=&kota=&page=&limit=` | User | Katalog dan pencarian event PUBLISHED | ✅ |
| GET | `/api/events/{id}` | User, Organizer pemilik | Detail event, lineup, tiket, harga terendah, rating | ✅ |
| GET | `/api/organizer/events?q=&status=&page=&limit=` | Organizer | Daftar dan pencarian event miliknya | ✅ |
| POST | `/api/events` | Organizer | Tambah event | ✅ |
| PUT | `/api/events/{id}` | Organizer pemilik | Ubah data / status event | ✅ |
| DELETE | `/api/events/{id}` | Organizer pemilik | Hapus event (soft-delete) | ✅ |
| GET | `/api/events/{id}/lineups?q=&panggung=` | User, Organizer pemilik | Rundown dan pencarian lineup | ✅ |
| POST | `/api/events/{id}/lineups` | Organizer pemilik | Tambah lineup | ✅ |
| PUT / DELETE | `/api/lineups/{id}` | Organizer pemilik | Ubah / hapus lineup | ✅ |
| GET | `/api/events/{id}/ticket-categories?q=&status=` | User, Organizer pemilik | Daftar dan pencarian kategori tiket | ✅ |
| POST | `/api/events/{id}/ticket-categories` | Organizer pemilik | Tambah kategori tiket | ✅ |
| PUT / DELETE | `/api/ticket-categories/{id}` | Organizer pemilik | Ubah / hapus kategori tiket | ✅ |
| GET | `/api/orders?q=&status=&page=&limit=` | User | Riwayat dan pencarian pesanan miliknya | ✅ |
| POST | `/api/orders` | User | Buat pesanan (kuota langsung dipesan) | ✅ |
| GET / DELETE | `/api/orders/{id}` | User pemilik | Detail / hapus pesanan dari riwayat | ✅ |
| PATCH | `/api/orders/{id}/pay` | User pemilik | Bayar (simulasi), terbit kode E-Ticket | ✅ |
| PATCH | `/api/orders/{id}/cancel` | User pemilik | Batalkan pesanan, kuota kembali | ✅ |
| GET | `/api/organizer/events/{id}/orders?q=&status=&checkin=&page=&limit=` | Organizer pemilik | Daftar pesanan event dan ringkasan penjualan | ✅ |
| PATCH | `/api/organizer/orders/check-in` | Organizer pemilik | Check-in dengan kode E-Ticket | ✅ |
| GET | `/api/events/{id}/reviews?q=&rating=&page=&limit=` | User | Daftar dan pencarian ulasan event, ringkasan rating | ✅ |
| POST | `/api/events/{id}/reviews` | User pemilik tiket LUNAS | Tulis ulasan | ✅ |
| GET | `/api/reviews/me?q=&rating=&page=&limit=` | User | Daftar dan pencarian ulasan miliknya | ✅ |
| PUT / DELETE | `/api/reviews/{id}` | User penulis | Ubah / hapus ulasan | ✅ |
| GET | `/api/organizer/events/{id}/reviews?q=&rating=&page=&limit=` | Organizer pemilik | Daftar dan pencarian ulasan event miliknya | ✅ |
| POST | `/api/chatbot` | User | Tanya jawab chatbot (maks. 30 pesan/menit) | ✅ |

### Aturan Bisnis

**Event**
- Status hanya dapat berpindah `DRAFT → PUBLISHED → SELESAI` atau `PUBLISHED → DIBATALKAN`.
- Event dengan pesanan `LUNAS` / `MENUNGGU_PEMBAYARAN` tidak dapat dihapus.
- Jadwal event tidak dapat diubah bila membuat lineup atau periode jual tiket menjadi tidak valid.

**Lineup**
- Harus berada dalam jadwal event dan tidak bentrok dengan lineup lain pada panggung yang sama.
- Lineup pada event `SELESAI` tidak dapat dihapus.

**Kategori tiket**
- Nama unik dalam satu event, dan akhir jual tidak boleh melewati tanggal mulai event.
- Kuota tidak boleh kurang dari jumlah terjual; harga terkunci setelah ada pesanan.
- Kategori yang sudah memiliki pesanan tidak dapat dihapus, hanya dinonaktifkan (`is_active = false`).
- `status_penjualan` dihitung otomatis: `BELUM_DIJUAL`, `DIJUAL`, `HABIS`, atau `DITUTUP`.

**Pesanan**
- Alur status: `MENUNGGU_PEMBAYARAN → LUNAS`, `DIBATALKAN`, atau `KEDALUWARSA`.
- Pesanan dibuat dalam transaksi dengan penguncian baris (`SELECT ... FOR UPDATE`), sehingga kuota tidak
  terlampaui walaupun banyak User memesan bersamaan.
- Batas pembayaran 30 menit. Pesanan yang lewat batas menjadi `KEDALUWARSA` dan kuotanya dikembalikan
  saat data diakses, karena Vercel tidak menjalankan penjadwal terus-menerus.
- Hanya pesanan `MENUNGGU_PEMBAYARAN` yang dapat dibayar atau dibatalkan, dan hanya `DIBATALKAN` /
  `KEDALUWARSA` yang dapat dihapus dari riwayat (soft-delete).
- Pembayaran hanya simulasi. Kode E-Ticket terbit setelah `LUNAS` dan hanya dapat dipakai check-in satu kali.

**Ulasan**
- Hanya untuk User yang memiliki pesanan `LUNAS` pada event tersebut, dan setelah event dimulai.
- Satu ulasan per User untuk setiap event, dengan rating 1–5 dan komentar 10–500 karakter.
- Ulasan hanya dapat diubah atau dihapus oleh penulisnya. Organizer hanya dapat membaca ulasan event miliknya.

**Umum**
- `PUT` cukup berisi field yang ingin diubah.
- Tanggal memakai ISO 8601. Tanpa zona waktu dianggap WIB; response selalu dalam UTC (`Z`).

## Chatbot

Chatbot **berbasis aturan** (tanpa layanan AI) dengan tampilan di `/chatbot`. Login memakai akun User.

```
Pertanyaan ──► rapikan teks ──► perbaiki salah ketik ──► kenali maksud, event, genre, kota, waktu ──► ambil data ──► jawaban
```

| Bisa ditanyakan | Contoh |
|---|---|
| Cari event | "ada konser rock di Jakarta?", "konser bulan depan" |
| Detail event | "kapan Jakarta Rock Night?", "siapa yang tampil?", "lokasinya di mana?" |
| Tiket | "harga tiket Jakarta Rock Night", "sisa kuota VIP" |
| Ulasan | "ulasan Surabaya Indie Fest" |
| Pesanan sendiri | "pesanan saya", atau tulis kode pesanan `GH-...` |
| Panduan | "cara pesan tiket", "cara bayar", "bisa refund?" |

- Jawaban diambil langsung dari database, sehingga harga dan sisa kuota selalu terbaru.
- Salah ketik satu huruf dan singkatan tetap dikenali, misalnya "hrga" dan "brp".
- Pertanyaan lanjutan memakai `id_event` dari jawaban sebelumnya.
- Pesanan dicari berdasarkan `id_user` pada token, sehingga pesanan User lain tidak dapat ditanyakan.
  Event `DRAFT` dan `DIBATALKAN` tidak pernah ditampilkan.
- Menambah kemampuan baru cukup dengan menambah aturan di `chatbot/intents.js` dan jawabannya di `chatbot/replies.js`.

### Kode Status HTTP

| Kode | Arti |
|---|---|
| 200 / 201 | Berhasil / data dibuat |
| 400 | Body JSON rusak |
| 401 | Token tidak ada, tidak valid, atau kedaluwarsa; login gagal |
| 403 | Role tidak memiliki akses |
| 404 | Data / endpoint tidak ditemukan |
| 409 | Konflik data (email/nama kategori ganda, perpindahan status tidak valid, masih ada pesanan, kuota tidak cukup, status pesanan tidak sesuai) |
| 422 | Validasi input gagal |
| 429 | Terlalu banyak percobaan login atau pesan chatbot |
| 500 / 503 | Kesalahan server / database tidak dapat diakses |

## Deployment (Vercel + Supabase)

1. Buat project di Supabase dan **matikan Data API** (backend ini mengakses database langsung,
   sehingga tabel tidak perlu terbuka lewat API bawaan Supabase). Lalu salin **connection string pooler (Transaction mode, port 6543)**.
2. Import repository ke Vercel.
3. Isi Environment Variables di Vercel: `POSTGRES_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
   `JWT_ACCESS_EXPIRES=60m`, `JWT_REFRESH_EXPIRES=7d`.
4. Deploy, lalu buka `https://<domain-vercel>/api-docs`.
5. Tabel dibuat otomatis pada request pertama. Untuk mengisi data demo ke Supabase,
   jalankan `npm run db:seed` dari lokal dengan `NODE_ENV=production` dan `POSTGRES_URL` Supabase.

---

## Progress Mingguan

### ✅ Minggu 1 — Fondasi Backend & Autentikasi

- [x] Inisialisasi project Express.js 5 + struktur folder Model–Controller–Routes–Middleware
- [x] Konfigurasi PostgreSQL lokal & produksi (Supabase via `POSTGRES_URL`)
- [x] 6 model Sequelize beserta relasi dan aturan `ON DELETE`: `users`, `events`, `lineups`,
      `ticket_categories`, `orders`, `reviews`
- [x] Validasi level model (rentang tanggal, rating 1–5, kuota, unik per event)
- [x] Error handler terpusat (400, 404, 409, 422, 500) + `AppError`
- [x] Autentikasi: register, login, refresh token (rotasi + hash), logout, profil
- [x] Middleware JWT, RBAC (`authorize`), rate limit login, validasi input
- [x] Swagger UI + OpenAPI untuk endpoint autentikasi
- [x] Script `db:sync` & seeder akun demo
- [x] Smoke test (7 test: dokumentasi, routing, validasi, JWT, RBAC)
- [x] Konfigurasi Vercel

### ✅ Minggu 2 — CRUDS Event, Lineup, Kategori Tiket

- [x] CRUDS Event (Organizer) + katalog, filter, pencarian, dan paginasi Event (User)
- [x] CRUDS Lineup + validasi rentang jadwal dan bentrok panggung
- [x] CRUDS Kategori Tiket + status penjualan otomatis
- [x] Pemeriksaan kepemilikan event pada setiap operasi Organizer
- [x] Transaksi dan penguncian baris saat mengubah event, lineup, dan kategori tiket
- [x] Dokumentasi Swagger fitur minggu 2
- [x] Seeder contoh event, lineup, dan kategori tiket
- [x] Smoke test bertambah menjadi 10 test
- [x] Deploy awal ke Vercel + Supabase (region Singapura)

### 🔄 Minggu 3 — Pesanan, Ulasan, Finalisasi

- [x] CRUDS Pesanan (transaksi & penguncian kuota), bayar simulasi, batal, kedaluwarsa
- [x] Daftar pesanan event, ringkasan penjualan, dan check-in E-Ticket oleh Organizer
- [x] Perbaikan validasi: nilai berupa array ditolak dengan 422
- [x] CRUDS Ulasan dan ringkasan rating event
- [x] Seeder event yang sudah berlangsung untuk mencoba ulasan
- [x] Chatbot berbasis aturan beserta tampilannya di `/chatbot` (fitur tambahan)
- [x] Smoke test bertambah menjadi 18 test
- [x] ERD dan use case diagram
- [ ] (Opsional) Upload poster event (Multer + cloud storage)
- [x] Finalisasi Swagger, deployment, dan README
