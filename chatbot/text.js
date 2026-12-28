// Pembersihan teks pertanyaan agar mudah dicocokkan dengan aturan chatbot.

const SINGKATAN = {
  gmn: 'bagaimana', gimana: 'bagaimana', bgmn: 'bagaimana', brp: 'berapa', brapa: 'berapa',
  dmn: 'dimana', dmna: 'dimana', kpn: 'kapan', tix: 'tiket', ticket: 'tiket', tickets: 'tiket',
  sy: 'saya', aku: 'saya', gue: 'saya', gw: 'saya', gua: 'saya', yg: 'yang', dgn: 'dengan',
  utk: 'untuk', tgl: 'tanggal', skrg: 'sekarang', thx: 'makasih', trims: 'makasih', info2: 'info'
};

/**
 * Huruf kecil, tanpa tanda baca, singkatan dipanjangkan, dan akhiran -nya / -ku dirapikan.
 * Contoh: "Brp harga tiketnya?" menjadi "berapa harga tiket".
 */
function normalize(text) {
  return text
    .toLowerCase()
    .replace(/\b(\w+)-\1\b/g, '$1') // acara-acara -> acara
    .replace(/(\w)-(\w)/g, '$1$2') // e-ticket -> eticket, check-in -> checkin
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\be (ticket|tiket)\b/g, 'eticket')
    .replace(/\bcheck in\b/g, 'checkin')
    .replace(/\bline up\b/g, 'lineup')
    .replace(/\bdi mana\b/g, 'dimana')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => SINGKATAN[word] || word)
    .map((word) => word.replace(/^(\w{4,})nya$/, '$1'))
    .join(' ')
    .replace(/\b(tiket|eticket|pesanan|ulasan)ku\b/g, '$1 saya');
}

const toWords = (text) => text.split(' ').filter(Boolean);

// Apakah `phrase` muncul sebagai kata utuh di dalam `text` (keduanya sudah dinormalisasi).
const hasPhrase = (text, phrase) => phrase !== '' && ` ${text} `.includes(` ${phrase} `);

/**
 * TRUE bila dua kata hanya berbeda satu huruf (kurang, lebih, salah, atau dua huruf tertukar).
 * Contoh: "konsr" dan "konser", "harag" dan "harga".
 */
function isTypo(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;

  const sisaA = a.slice(i);
  const sisaB = b.slice(i);
  return sisaA.slice(1) === sisaB // a kelebihan satu huruf
    || sisaA === sisaB.slice(1) // a kekurangan satu huruf
    || sisaA.slice(1) === sisaB.slice(1) // satu huruf salah
    || (sisaA[0] === sisaB[1] && sisaA[1] === sisaB[0] && sisaA.slice(2) === sisaB.slice(2)); // tertukar
}

/**
 * Memperbaiki salah ketik satu huruf berdasarkan daftar kata yang dikenal.
 * Kata pendek dilewati karena terlalu mudah salah tebak.
 */
function fixTypos(text, vocabulary) {
  return toWords(text).map((word) => {
    if (word.length < 4 || vocabulary.has(word)) return word;
    for (const known of vocabulary) {
      if (known.length >= 5 && isTypo(word, known)) return known;
    }
    return word;
  }).join(' ');
}

module.exports = {
  normalize, toWords, hasPhrase, isTypo, fixTypos
};
