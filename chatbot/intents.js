/**
 * Aturan maksud pertanyaan (intent). Aturan diperiksa berurutan dari atas dan yang pertama
 * cocok dipakai, jadi aturan yang lebih khusus ditulis lebih dulu.
 * Teks yang diperiksa sudah melalui normalize() pada text.js.
 */
const CARA = '(cara|bagaimana|langkah|mau|ingin|pengen)';

const RULES = [
  ['batal', /\b(batal|batalkan|membatalkan|pembatalan|refund|cancel)\b|\b(pesanan|tiket|bisa)\b.*\bdibatalkan\b/],
  ['cara_bayar', /\b(cara|bagaimana|langkah|metode|batas|waktu)\b.*\b(bayar|membayar|pembayaran)\b/],
  ['cara_ulasan', new RegExp(`\\b(${CARA}|tulis|menulis|beri|memberi|kirim)\\b.*\\b(ulasan|review|rating)\\b`)],
  ['pesanan_saya', /\b(pesanan|tiket|eticket|order|pembelian) saya\b|\bstatus (pesanan|pembayaran|order|tiket)\b|\briwayat\b/],
  ['cara_pesan', new RegExp(`\\b${CARA}\\b.*\\b(pesan|memesan|pemesanan|beli|membeli|pembelian|order)\\b`)],
  ['eticket', /\b(eticket|checkin|qr)\b/],
  ['sapaan', /\b(siapa (kamu|anda|ini)|(kamu|anda) siapa)\b/],
  ['lineup', /\b(lineup|artis|band|penampil|pengisi|musisi|rundown|tampil|manggung|siapa|bintang tamu)\b/],
  ['rating', /\b(ulasan|review|rating|bintang|testimoni|komentar)\b/],
  ['harga', /\b(harga|tarif|biaya|kuota|sisa|dijual|penjualan|vip|presale|regular)\b/],
  ['lokasi', /\b(dimana|lokasi|venue|alamat|tempat)\b/],
  ['jadwal', /\b(kapan|jadwal|tanggal|jam|pukul|mulai)\b/],
  ['harga', /\b(tiket|berapa|habis)\b/],
  ['info', /\b(info|informasi|detail|tentang|deskripsi)\b/],
  ['cari_event', /\b(konser|event|acara|festival|gig|musik|rekomendasi|cari|tersedia|ada)\b/],
  ['bantuan', /\b(bantuan|bantu|help|menu|fitur|bisa apa)\b/],
  ['terima_kasih', /\b(makasih|terima kasih|thanks|thank you)\b/],
  ['sapaan', /\b(halo|hai|hi|hello|hei|hey|pagi|siang|sore|malam|assalamualaikum|permisi)\b/]
];

// Kata kunci yang boleh diperbaiki bila salah ketik.
const KEYWORDS = [
  'batal', 'batalkan', 'membatalkan', 'pembatalan', 'batas', 'metode', 'langkah', 'bagaimana', 'bayar',
  'membayar', 'pembayaran', 'tulis', 'menulis', 'ulasan', 'review', 'rating', 'pesanan', 'tiket', 'eticket',
  'pembelian', 'status', 'riwayat', 'pesan', 'memesan', 'pemesanan', 'membeli', 'checkin', 'lineup', 'artis',
  'penampil', 'musisi', 'rundown', 'tampil', 'siapa', 'bintang', 'harga', 'kuota', 'dijual', 'penjualan',
  'presale', 'regular', 'dimana', 'lokasi', 'venue', 'alamat', 'tempat', 'kapan', 'jadwal', 'tanggal', 'mulai',
  'berapa', 'habis', 'informasi', 'detail', 'tentang', 'konser', 'event', 'acara', 'festival', 'musik',
  'rekomendasi', 'tersedia', 'bantuan', 'makasih', 'minggu', 'bulan', 'besok', 'depan', 'genre'
];

// Kata umum yang tidak dianggap sebagai nama kota, genre, atau artis.
const STOPWORDS = new Set([
  ...KEYWORDS,
  ...('ada adakah apa apakah saja aja yang di ke dari pada untuk dengan dan atau ini itu nih dong deh sih kah ya '
    + 'saya kamu anda kita mau ingin pengen tolong mohon coba bisa boleh dapat lihat tampilkan carikan cari kasih '
    + 'tahu tau beri memberi kirim cara beli order sisa tarif biaya vip band siapa pengisi manggung tamu pukul jam '
    + 'info deskripsi gig bantu help menu fitur halo hai hi hello hei hey pagi siang sore malam assalamualaikum '
    + 'permisi terima thanks thank you kasih min kak bang mas mba mbak admin bot akan lagi lain semua seru bagus '
    + 'terdekat terbaru sekarang hari akhir pekan weekend kota daerah nonton menonton hadir datang berlangsung '
    + 'waktu qr refund cancel saat nanti dekat sini jenis apaan mana testimoni komentar').split(' ')
]);

function detectIntent(text) {
  const rule = RULES.find(([, pattern]) => pattern.test(text));
  return rule ? rule[0] : null;
}

module.exports = { detectIntent, KEYWORDS, STOPWORDS };
