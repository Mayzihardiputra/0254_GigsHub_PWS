// Membuat akun demo (SRS 2.6) serta contoh event, lineup, kategori tiket, pesanan, dan ulasan.
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const db = require('../models');
const { buildOrderCode, generateTicketCode } = require('../utils/orderCode');

const DEMO_PASSWORD = 'Password123';

const demoUsers = [
  { nama: 'GigsHub Organizer', email: 'organizer@gigshub.id', no_telepon: '081200000001', role: 'ORGANIZER' },
  { nama: 'Budi Santoso', email: 'user@gigshub.id', no_telepon: '081234567890', role: 'USER' },
  { nama: 'Sari Lestari', email: 'sari@gigshub.id', no_telepon: '081298765432', role: 'USER' }
];

// Tanggal dihitung dari hari ini agar tiket demo selalu dalam periode jual.
// Contoh: wib(30, '19:00') = 30 hari lagi pukul 19.00 WIB.
function wib(days, time) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  return new Date(`${date}T${time}:00+07:00`);
}

const demoEvents = [
  {
    event: {
      judul: 'Jakarta Rock Night',
      deskripsi: 'Konser rock tahunan dengan band lokal terbaik.',
      genre: 'Rock',
      nama_venue: 'Istora Senayan',
      kota: 'Jakarta',
      alamat_venue: 'Jl. Pintu Satu Senayan, Jakarta Pusat',
      tanggal_mulai: wib(30, '18:00'),
      tanggal_selesai: wib(30, '23:00'),
      status: 'PUBLISHED'
    },
    lineups: [
      { nama_artis: 'Batu Karang', genre: 'Rock', panggung: 'Main Stage', waktu_mulai: wib(30, '19:00'), waktu_selesai: wib(30, '20:00'), urutan_tampil: 1 },
      { nama_artis: 'Lintang Merah', genre: 'Metal', panggung: 'Main Stage', waktu_mulai: wib(30, '21:00'), waktu_selesai: wib(30, '22:00'), urutan_tampil: 2 }
    ],
    categories: [
      { nama_kategori: 'Regular', harga: 250000, kuota: 500, maks_per_pesanan: 5, mulai_jual: wib(-1, '10:00'), akhir_jual: wib(29, '23:59') },
      { nama_kategori: 'VIP', harga: 750000, kuota: 100, maks_per_pesanan: 4, mulai_jual: wib(-1, '10:00'), akhir_jual: wib(29, '23:59'), deskripsi: 'Area depan panggung dan merchandise.' }
    ]
  },
  {
    event: {
      judul: 'Bandung Jazz Evening',
      deskripsi: 'Malam musik jazz bersama musisi lokal.',
      genre: 'Jazz',
      nama_venue: 'Sabuga ITB',
      kota: 'Bandung',
      alamat_venue: 'Jl. Tamansari No. 73, Bandung',
      tanggal_mulai: wib(60, '19:00'),
      tanggal_selesai: wib(60, '22:00'),
      status: 'DRAFT'
    },
    lineups: [],
    categories: []
  },
  {
    // Event yang sudah berlangsung, untuk mencoba fitur ulasan.
    // Budi punya tiket tetapi belum menulis ulasan, Sari sudah.
    event: {
      judul: 'Surabaya Indie Fest',
      deskripsi: 'Festival band indie Jawa Timur.',
      genre: 'Indie',
      nama_venue: 'Jatim Expo',
      kota: 'Surabaya',
      alamat_venue: 'Jl. Ahmad Yani No. 99, Surabaya',
      tanggal_mulai: wib(-7, '16:00'),
      tanggal_selesai: wib(-7, '22:00'),
      status: 'SELESAI'
    },
    lineups: [
      { nama_artis: 'Kota Hujan', genre: 'Indie', panggung: 'Main Stage', waktu_mulai: wib(-7, '17:00'), waktu_selesai: wib(-7, '18:00'), urutan_tampil: 1 }
    ],
    categories: [
      { nama_kategori: 'Regular', harga: 150000, kuota: 300, terjual: 3, maks_per_pesanan: 5, mulai_jual: wib(-30, '10:00'), akhir_jual: wib(-8, '23:59') }
    ],
    orders: [
      { email: 'user@gigshub.id', jumlah: 2 },
      { email: 'sari@gigshub.id', jumlah: 1, review: { rating: 5, komentar: 'Penampilannya keren, sound system jernih, dan antrean masuk cepat.' } }
    ]
  }
];

// Pesanan demo yang sudah LUNAS dan check-in, beserta ulasannya.
async function seedOrders(orders, event, category, transaction) {
  const dipesan = wib(-10, '13:00');
  for (const { email, jumlah, review } of orders) {
    const { id_user: idUser } = await db.User.findOne({ where: { email }, transaction });
    const order = await db.Order.create({
      kode_order: `SEED-${generateTicketCode()}`,
      id_user: idUser,
      id_kategori_tiket: category.id_kategori_tiket,
      jumlah_tiket: jumlah,
      harga_satuan: category.harga,
      total_harga: category.harga * jumlah,
      status_order: 'LUNAS',
      batas_pembayaran: new Date(dipesan.getTime() + 30 * 60 * 1000),
      tanggal_bayar: dipesan,
      kode_eticket: generateTicketCode(),
      status_checkin: 'SUDAH',
      waktu_checkin: event.tanggal_mulai
    }, { transaction });
    await order.update({ kode_order: buildOrderCode(order.id_order, dipesan) }, { transaction });
    if (review) await db.Review.create({ ...review, id_user: idUser, id_event: event.id_event }, { transaction });
  }
}

async function seedUsers() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const data of demoUsers) {
    const [user, created] = await db.User.findOrCreate({
      where: { email: data.email },
      defaults: { ...data, password_hash: passwordHash }
    });
    console.log(`${created ? 'Dibuat' : 'Sudah ada'}: ${user.email} (${user.role})`);
  }
}

async function seedEvents() {
  const organizer = await db.User.findOne({ where: { email: 'organizer@gigshub.id' } });

  for (const {
    event: data, lineups, categories, orders = []
  } of demoEvents) {
    const where = { judul: data.judul, id_organizer: organizer.id_user };
    if (await db.Event.count({ where }) > 0) {
      console.log(`Sudah ada: event ${data.judul}`);
      continue;
    }

    await db.sequelize.transaction(async (transaction) => {
      const event = await db.Event.create({ ...data, id_organizer: organizer.id_user }, { transaction });
      const withEvent = (item) => ({ ...item, id_event: event.id_event });
      await db.Lineup.bulkCreate(lineups.map(withEvent), { transaction, validate: true });
      const [category] = await db.TicketCategory.bulkCreate(categories.map(withEvent), { transaction, validate: true });
      await seedOrders(orders, event, category, transaction);
    });
    console.log(`Dibuat: event ${data.judul} (${data.status})`);
  }
}

(async () => {
  try {
    await db.sequelize.sync();
    await seedUsers();
    await seedEvents();
    console.log(`Password akun demo: ${DEMO_PASSWORD}`);
  } catch (error) {
    console.error('Seeding gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
})();
