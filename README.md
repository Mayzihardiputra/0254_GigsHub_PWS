# GigsHub API — Final Project Pengembangan Web Service

REST API backend untuk **GigsHub**, aplikasi pendamping acara musik dan konser
(event & concert companion). Backend ini dibangun ulang dengan **Node.js, Express.js,
Sequelize, dan PostgreSQL** berdasarkan gambaran kebutuhan pada SRS GigsHub (mata kuliah PAM).

| | |
|---|---|
| **Nama** | Mayzi Try Hardi Putra |
| **Repository** | `0254_GigsHub_PWS` |
| **Deployment** | _(diisi setelah deploy Vercel)_ |
| **Swagger UI** | `/api-docs` |
| **ERD** | _(link Google Docs)_ |
| **Use Case Diagram** | _(link Google Docs)_ |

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
├── config/          # konfigurasi koneksi database (development & production)
├── controller/      # logika tiap fitur (request → response)
├── docs/            # openapi.json + route Swagger UI
├── middleware/      # autentikasi JWT, RBAC, validasi, rate limit, error handler
├── models/          # model Sequelize + relasi antar tabel
├── routes/          # definisi endpoint per modul
├── scripts/         # sinkronisasi tabel & seeder akun demo
├── tests/           # smoke test (node:test)
├── utils/           # AppError & utilitas token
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
5. Isi akun demo: `npm run db:seed`
6. Jalankan server: `npm run dev` (atau `npm start`)
7. Buka Swagger UI: http://localhost:3000/api-docs
8. Jalankan test: `npm test`

### Akun Demo

| Role | Email | Password |
|---|---|---|
| ORGANIZER | organizer@gigshub.id | Password123 |
| USER | user@gigshub.id | Password123 |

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
| GET/POST/PUT/DELETE | `/api/events...` | Organizer / User | CRUDS Event | ⏳ Minggu 2 |
| GET/POST/PUT/DELETE | `/api/.../lineups` | Organizer / User | CRUDS Lineup | ⏳ Minggu 2 |
| GET/POST/PUT/DELETE | `/api/.../ticket-categories` | Organizer / User | CRUDS Kategori Tiket | ⏳ Minggu 2 |
| GET/POST/PATCH/DELETE | `/api/orders...` | User / Organizer | CRUDS Pesanan, bayar, batal, check-in | ⏳ Minggu 3 |
| GET/POST/PUT/DELETE | `/api/.../reviews` | User / Organizer | CRUDS Ulasan | ⏳ Minggu 3 |

### Kode Status HTTP

| Kode | Arti |
|---|---|
| 200 / 201 | Berhasil / data dibuat |
| 400 | Body JSON rusak |
| 401 | Token tidak ada, tidak valid, atau kedaluwarsa; login gagal |
| 403 | Role tidak memiliki akses |
| 404 | Data / endpoint tidak ditemukan |
| 409 | Konflik data (email sudah terdaftar, dll.) |
| 422 | Validasi input gagal |
| 429 | Terlalu banyak percobaan login |
| 500 / 503 | Kesalahan server / database tidak dapat diakses |

## Deployment (Vercel + Supabase)

1. Buat project di Supabase, salin **connection string pooler (Transaction mode, port 6543)**.
2. Import repository ke Vercel.
3. Isi Environment Variables di Vercel: `POSTGRES_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
   `JWT_ACCESS_EXPIRES=60m`, `JWT_REFRESH_EXPIRES=7d`.
4. Deploy, lalu buka `https://<domain-vercel>/api-docs`.
5. Tabel dibuat otomatis pada request pertama. Untuk mengisi akun demo ke Supabase,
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

### ⏳ Minggu 2 — CRUDS Event, Lineup, Kategori Tiket

- [ ] CRUDS Event (Organizer) + katalog & pencarian Event (User)
- [ ] CRUDS Lineup + validasi jadwal bentrok
- [ ] CRUDS Kategori Tiket + status penjualan
- [ ] Dokumentasi Swagger fitur minggu 2
- [ ] Deploy awal ke Vercel + Supabase

### ⏳ Minggu 3 — Pesanan, Ulasan, Finalisasi

- [ ] CRUDS Pesanan (transaksi & penguncian kuota), bayar simulasi, batal, kedaluwarsa
- [ ] Check-in E-Ticket oleh Organizer
- [ ] CRUDS Ulasan
- [ ] (Opsional) Upload poster event (Multer + cloud storage)
- [ ] Finalisasi Swagger, deployment, dan README
