const db = require('../models');
const { expireOverdue } = require('../utils/orderExpiry');
const { getRatingSummary } = require('../utils/rating');
const { isUpcoming } = require('./catalog');

const {
  TicketCategory, Order, Event, Review, User
} = db;

const MAX_CARDS = 5;
const ZONE = { timeZone: 'Asia/Jakarta' };
const rupiah = (value) => (value === 0 ? 'Gratis' : `Rp${value.toLocaleString('id-ID')}`);
const tanggal = (date) => date.toLocaleDateString('id-ID', {
  ...ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
});
const jam = (date) => date.toLocaleTimeString('id-ID', { ...ZONE, hour: '2-digit', minute: '2-digit' });
const waktu = (date) => `${tanggal(date)} pukul ${jam(date)} WIB`;

const SARAN_UMUM = ['Ada konser apa saja?', 'Pesanan saya', 'Cara pesan tiket'];
const STATUS_ORDER = {
  MENUNGGU_PEMBAYARAN: 'menunggu pembayaran',
  LUNAS: 'lunas',
  DIBATALKAN: 'dibatalkan',
  KEDALUWARSA: 'kedaluwarsa'
};

// Pertanyaan lanjutan tentang satu event, tanpa mengulang pertanyaan yang baru dijawab.
function saranEvent(event, kecuali) {
  const pilihan = isUpcoming(event)
    ? { harga: 'Harga tiket', lineup: 'Siapa yang tampil di', lokasi: 'Lokasi', jadwal: 'Kapan' }
    : { rating: 'Ulasan', lineup: 'Siapa yang tampil di', lokasi: 'Lokasi' };
  return Object.entries(pilihan)
    .filter(([intent]) => intent !== kecuali)
    .map(([, awalan]) => `${awalan} ${event.judul}`)
    .slice(0, 3);
}

// Data ringkas event untuk ditampilkan sebagai kartu, termasuk harga tiket terendah.
async function buildCards(events) {
  const categories = await TicketCategory.findAll({
    where: { id_event: events.map((event) => event.id_event), is_active: true }
  });

  return events.map((event) => {
    const harga = categories.filter((item) => item.id_event === event.id_event).map((item) => item.harga);
    return {
      id_event: event.id_event,
      judul: event.judul,
      genre: event.genre,
      kota: event.kota,
      nama_venue: event.nama_venue,
      tanggal_mulai: event.tanggal_mulai,
      harga_terendah: harga.length ? Math.min(...harga) : null
    };
  });
}

async function daftarEvent(events, judul) {
  const upcoming = events.filter(isUpcoming).reverse(); // tanggal terdekat lebih dulu
  if (upcoming.length === 0) {
    return { balasan: 'Belum ada event yang akan datang. Coba lagi nanti ya.', saran: ['Pesanan saya', 'Bantuan'] };
  }

  const shown = upcoming.slice(0, MAX_CARDS);
  const lebih = upcoming.length > MAX_CARDS ? `\nMenampilkan ${MAX_CARDS} dari ${upcoming.length} event terdekat.` : '';
  return {
    // Bila hasilnya hanya satu, pertanyaan lanjutan dianggap tentang event itu.
    ...(shown.length === 1 && { id_event: shown[0].id_event }),
    balasan: `${judul}${lebih}`,
    kartu: await buildCards(shown),
    saran: saranEvent(shown[0])
  };
}

/**
 * Mencari event berdasarkan genre, kota, dan/atau waktu.
 * `unknown` adalah kata yang tidak dikenali, misalnya kota yang belum memiliki event.
 */
async function cariEvent({
  events, genre, kota, period, unknown
}) {
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const keterangan = [genre && `genre ${genre}`, kota && `di ${kota}`, period && `untuk ${period.label}`]
    .filter(Boolean).join(' ');

  if (!keterangan && unknown.length === 0) return daftarEvent(events, 'Ini event yang akan datang:');

  const cocok = unknown.length > 0 && !keterangan ? [] : events.filter((event) => isUpcoming(event)
    && (!genre || same(event.genre, genre))
    && (!kota || same(event.kota, kota))
    && (!period || (event.tanggal_mulai < period.end && event.tanggal_selesai >= period.start)));

  if (cocok.length > 0) return daftarEvent(cocok, `Event ${keterangan}:`);
  return daftarEvent(events, `Belum ada event ${keterangan || `yang cocok dengan "${unknown.join(' ')}"`}. Event lain yang akan datang:`);
}

async function infoEvent({ event }) {
  const [kartu] = await buildCards([event]);
  const artis = event.lineups.map((lineup) => lineup.nama_artis);
  const baris = [
    event.deskripsi,
    `Jadwal: ${waktu(event.tanggal_mulai)}`,
    `Lokasi: ${event.nama_venue}, ${event.kota}`,
    artis.length > 0 && `Penampil: ${artis.join(', ')}`,
    isUpcoming(event) && kartu.harga_terendah !== null && `Tiket mulai ${rupiah(kartu.harga_terendah)}`,
    !isUpcoming(event) && 'Event ini sudah selesai.'
  ];
  return { balasan: `${event.judul}\n${baris.filter(Boolean).join('\n')}`, saran: saranEvent(event) };
}

async function harga({ event }) {
  if (!isUpcoming(event)) {
    return { balasan: `Penjualan tiket ${event.judul} sudah berakhir karena event-nya sudah selesai.`, saran: saranEvent(event) };
  }

  await expireOverdue({ category: { id_event: event.id_event } }); // agar sisa kuota akurat
  const categories = await TicketCategory.findAll({
    where: { id_event: event.id_event, is_active: true },
    order: [['harga', 'ASC']]
  });
  if (categories.length === 0) {
    return { balasan: `Tiket ${event.judul} belum tersedia.`, saran: saranEvent(event, 'harga') };
  }

  const keterangan = {
    DIJUAL: (item) => `sisa ${item.sisa_kuota}, maksimal ${item.maks_per_pesanan} per pesanan`,
    HABIS: () => 'habis',
    BELUM_DIJUAL: (item) => `mulai dijual ${waktu(item.mulai_jual)}`,
    DITUTUP: () => 'penjualan ditutup'
  };
  const daftar = categories.map((item) => (
    `• ${item.nama_kategori}: ${rupiah(item.harga)} (${keterangan[item.status_penjualan](item)})`
  ));
  return {
    balasan: `Tiket ${event.judul}:\n${daftar.join('\n')}`,
    saran: ['Cara pesan tiket', ...saranEvent(event, 'harga').slice(0, 2)]
  };
}

function lineup({ event }) {
  if (event.lineups.length === 0) {
    return { balasan: `Lineup ${event.judul} belum diumumkan.`, saran: saranEvent(event, 'lineup') };
  }
  const daftar = event.lineups.map((item) => (
    `• ${jam(item.waktu_mulai)}–${jam(item.waktu_selesai)} ${item.nama_artis} (${item.panggung})`
  ));
  return { balasan: `Lineup ${event.judul}, waktu WIB:\n${daftar.join('\n')}`, saran: saranEvent(event, 'lineup') };
}

function artis({ event, lineup: item }) {
  const kata = isUpcoming(event) ? 'akan tampil' : 'sudah tampil';
  return {
    balasan: `${item.nama_artis} ${kata} di ${event.judul}, ${item.panggung}, pada ${waktu(item.waktu_mulai)}.`,
    saran: saranEvent(event)
  };
}

function lokasi({ event }) {
  return {
    balasan: `${event.judul} ${isUpcoming(event) ? 'diadakan' : 'telah diadakan'} di ${event.nama_venue}, ${event.kota}.\nAlamat: ${event.alamat_venue}`,
    saran: saranEvent(event, 'lokasi')
  };
}

function jadwal({ event }) {
  return {
    balasan: `${event.judul} ${isUpcoming(event) ? 'dimulai' : 'sudah berlangsung pada'} ${waktu(event.tanggal_mulai)} dan ${isUpcoming(event) ? 'selesai' : 'berakhir'} pukul ${jam(event.tanggal_selesai)} WIB.`,
    saran: saranEvent(event, 'jadwal')
  };
}

async function rating({ event }) {
  const [ringkasan, terbaru] = await Promise.all([
    getRatingSummary(event.id_event),
    Review.findAll({
      where: { id_event: event.id_event },
      include: [{ model: User, as: 'user', attributes: ['nama'] }],
      order: [['id_review', 'DESC']],
      limit: 2
    })
  ]);

  if (ringkasan.jumlah_ulasan === 0) {
    return { balasan: `Belum ada ulasan untuk ${event.judul}.`, saran: ['Cara menulis ulasan', ...saranEvent(event, 'rating').slice(0, 2)] };
  }
  const daftar = terbaru.map((item) => `• ${item.user.nama} (${item.rating}/5): "${item.komentar}"`);
  return {
    balasan: `Rating ${event.judul}: ${ringkasan.rata_rata_rating.toLocaleString('id-ID')} dari 5 (${ringkasan.jumlah_ulasan} ulasan).\nUlasan terbaru:\n${daftar.join('\n')}`,
    saran: ['Cara menulis ulasan', ...saranEvent(event, 'rating').slice(0, 2)]
  };
}

/**
 * Pesanan milik User yang bertanya. id_user selalu berasal dari token, bukan dari isi pesan,
 * sehingga pesanan orang lain tidak dapat ditanyakan.
 */
async function pesananSaya({ user, kode }) {
  await expireOverdue({ order: { id_user: user.id_user } });
  const where = { id_user: user.id_user, is_hidden: false };
  if (kode) where.kode_order = kode;

  const orders = await Order.findAll({
    where,
    include: [{
      model: TicketCategory, as: 'ticket_category', attributes: ['nama_kategori'], include: [{ model: Event, as: 'event', attributes: ['judul'] }]
    }],
    order: [['id_order', 'DESC']],
    limit: 3
  });

  if (orders.length === 0) {
    return {
      balasan: kode ? `Pesanan ${kode} tidak ditemukan di akun Anda.` : 'Anda belum memiliki pesanan.',
      saran: ['Ada konser apa saja?', 'Cara pesan tiket']
    };
  }

  const daftar = orders.map((order) => {
    const { nama_kategori: kategori, event } = order.ticket_category;
    const tambahan = {
      MENUNGGU_PEMBAYARAN: `\n  Bayar sebelum pukul ${jam(order.batas_pembayaran)} WIB`,
      LUNAS: `\n  Kode E-Ticket: ${order.kode_eticket}`
    }[order.status_order] || '';
    return `• ${event.judul}, ${order.jumlah_tiket} tiket ${kategori}\n  ${order.kode_order}, ${rupiah(order.total_harga)}, ${STATUS_ORDER[order.status_order]}${tambahan}`;
  });
  return {
    balasan: `${kode ? 'Ini pesanan yang Anda cari' : 'Pesanan terbaru Anda'}:\n${daftar.join('\n')}`,
    saran: ['Cara bayar', 'Cara membatalkan pesanan', 'Cara check-in']
  };
}

// Jawaban tetap yang tidak membutuhkan data dari database.
const JAWABAN_TETAP = {
  sapaan: {
    balasan: 'Halo! Saya asisten GigsHub. Saya bisa membantu mencari konser, mengecek harga tiket, dan melihat pesanan Anda.',
    saran: SARAN_UMUM
  },
  bantuan: {
    balasan: 'Anda bisa bertanya tentang:\n• Konser menurut genre, kota, atau waktu\n• Jadwal, lokasi, lineup, harga tiket, dan ulasan event\n• Status pesanan Anda\n• Cara memesan, membayar, membatalkan, check-in, dan menulis ulasan',
    saran: SARAN_UMUM
  },
  terima_kasih: { balasan: 'Sama-sama! Selamat menikmati konsernya.', saran: SARAN_UMUM },
  cara_pesan: {
    balasan: 'Cara memesan tiket:\n1. Pilih event, lalu pilih kategori tiket.\n2. Tentukan jumlah tiket dan konfirmasi pesanan.\n3. Bayar dalam 30 menit. Setelah lunas, kode E-Ticket langsung terbit.',
    saran: ['Ada konser apa saja?', 'Cara bayar', 'Pesanan saya']
  },
  cara_bayar: {
    balasan: 'Buka detail pesanan, lalu tekan Bayar. Pembayaran di aplikasi ini berupa simulasi, jadi tidak ada uang yang dipotong. Batasnya 30 menit setelah memesan; lewat dari itu pesanan menjadi kedaluwarsa.',
    saran: ['Pesanan saya', 'Cara membatalkan pesanan']
  },
  batal: {
    balasan: 'Pesanan yang belum dibayar bisa dibatalkan dari detail pesanan. Pesanan yang sudah lunas tidak bisa dibatalkan atau di-refund.',
    saran: ['Pesanan saya', 'Cara bayar']
  },
  eticket: {
    balasan: 'Kode E-Ticket terbit setelah pesanan lunas. Tunjukkan kode itu ke petugas di pintu masuk untuk check-in. Satu E-Ticket hanya bisa dipakai satu kali.',
    saran: ['Pesanan saya', 'Cara pesan tiket']
  },
  cara_ulasan: {
    balasan: 'Ulasan bisa ditulis setelah event dimulai, khusus untuk pemilik tiket lunas. Beri rating 1–5 dan komentar 10–500 karakter. Setiap event hanya bisa diulas satu kali.',
    saran: ['Pesanan saya', 'Ada konser apa saja?']
  }
};

const TIDAK_PAHAM = {
  balasan: 'Maaf, saya belum paham pertanyaan itu. Coba gunakan kata lain, atau pilih salah satu di bawah.',
  saran: [...SARAN_UMUM, 'Bantuan']
};

// Jawaban yang membutuhkan satu event tertentu.
const JAWABAN_EVENT = {
  harga, lineup, lokasi, jadwal, rating, info: infoEvent
};

// Dipakai ketika User belum menyebut event yang dimaksud.
function tanyaEvent({ events, intent }) {
  const pilihan = events.filter((event) => (intent === 'rating' ? !isUpcoming(event) : isUpcoming(event)));
  const awalan = {
    harga: 'Harga tiket', lineup: 'Siapa yang tampil di', lokasi: 'Lokasi', rating: 'Ulasan'
  }[intent];
  const urut = intent === 'rating' ? pilihan : [...pilihan].reverse();
  if (urut.length === 0) return { balasan: 'Belum ada event yang bisa saya tampilkan untuk pertanyaan itu.', saran: SARAN_UMUM };
  return {
    balasan: 'Event yang mana? Pilih di bawah atau tulis nama event-nya.',
    saran: urut.slice(0, 4).map((event) => `${awalan} ${event.judul}`)
  };
}

module.exports = {
  JAWABAN_TETAP, JAWABAN_EVENT, TIDAK_PAHAM, cariEvent, artis, pesananSaya, tanyaEvent
};
