const { hasPhrase } = require('./text');

const DAY = 24 * 60 * 60 * 1000;
const WIB_OFFSET = 7 * 60 * 60 * 1000;
const BULAN = [
  'januari', 'februari', 'maret', 'april', 'mei', 'juni',
  'juli', 'agustus', 'september', 'oktober', 'november', 'desember'
];

/**
 * Membaca keterangan waktu dalam pertanyaan, misalnya "bulan ini" atau "besok".
 * Perhitungan memakai tanggal WIB. Mengembalikan { label, start, end } atau null.
 */
function detectPeriod(text, now = new Date()) {
  const wib = new Date(now.getTime() + WIB_OFFSET);
  const [year, month, date] = [wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()];
  const at = (y, m, d) => new Date(Date.UTC(y, m, d) - WIB_OFFSET); // pukul 00.00 WIB
  const today = at(year, month, date);
  const days = (from, count) => ({
    start: new Date(today.getTime() + from * DAY),
    end: new Date(today.getTime() + (from + count) * DAY)
  });

  if (hasPhrase(text, 'hari ini') || hasPhrase(text, 'malam ini')) return { label: 'hari ini', ...days(0, 1) };
  if (hasPhrase(text, 'besok')) return { label: 'besok', ...days(1, 1) };
  if (hasPhrase(text, 'akhir pekan') || hasPhrase(text, 'weekend')) {
    const hari = wib.getUTCDay(); // 0 = Minggu, 6 = Sabtu
    return { label: 'akhir pekan ini', ...(hari === 0 ? days(0, 1) : days(6 - hari, 2)) };
  }
  if (hasPhrase(text, 'minggu depan')) return { label: 'minggu depan', ...days(7, 7) };
  if (hasPhrase(text, 'minggu ini')) return { label: '7 hari ke depan', ...days(0, 7) };
  if (hasPhrase(text, 'bulan depan')) return { label: 'bulan depan', start: at(year, month + 1, 1), end: at(year, month + 2, 1) };
  if (hasPhrase(text, 'bulan ini')) return { label: 'bulan ini', start: today, end: at(year, month + 1, 1) };

  const index = BULAN.findIndex((nama) => hasPhrase(text, nama));
  if (index === -1) return null;
  const nama = BULAN[index][0].toUpperCase() + BULAN[index].slice(1);
  const tahun = index < month ? year + 1 : year; // bulan yang sudah lewat berarti tahun depan
  return { label: `bulan ${nama}`, start: at(tahun, index, 1), end: at(tahun, index + 1, 1) };
}

module.exports = { detectPeriod, BULAN };
