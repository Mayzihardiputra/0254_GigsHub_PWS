// Membuat akun demo (SRS 2.6) serta contoh event, lineup, dan kategori tiket.
// Jalankan: npm run db:seed  (aman dijalankan berulang kali)
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const db = require('../models');

const DEMO_PASSWORD = 'Password123';

const demoUsers = [
  { nama: 'GigsHub Organizer', email: 'organizer@gigshub.id', no_telepon: '081200000001', role: 'ORGANIZER' },
  { nama: 'Budi Santoso', email: 'user@gigshub.id', no_telepon: '081234567890', role: 'USER' }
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
  }
];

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

  for (const { event: data, lineups, categories } of demoEvents) {
    const where = { judul: data.judul, id_organizer: organizer.id_user };
    if (await db.Event.count({ where }) > 0) {
      console.log(`Sudah ada: event ${data.judul}`);
      continue;
    }

    await db.sequelize.transaction(async (transaction) => {
      const { id_event } = await db.Event.create({ ...data, id_organizer: organizer.id_user }, { transaction });
      const withEvent = (item) => ({ ...item, id_event });
      await db.Lineup.bulkCreate(lineups.map(withEvent), { transaction, validate: true });
      await db.TicketCategory.bulkCreate(categories.map(withEvent), { transaction, validate: true });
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
