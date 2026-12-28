const {
  normalize, toWords, fixTypos, hasPhrase
} = require('./text');
const { detectIntent, KEYWORDS, STOPWORDS } = require('./intents');
const { detectPeriod, BULAN } = require('./period');
const {
  loadEvents, findMentionedEvent, findMentionedArtist, findMentionedValue, buildVocabulary
} = require('./catalog');
const replies = require('./replies');

const ORDER_CODE = /\bGH-\d{8}-\d{4,}\b/i;

// Menghapus nama event/artis agar katanya tidak ikut dianggap kata kunci.
const without = (text, phrase) => ` ${text} `.replace(` ${phrase} `, ' ').trim();

/**
 * Memahami satu pertanyaan tanpa menyusun jawabannya: maksud, event, artis, dan filternya.
 * Tidak mengakses database, sehingga aturannya dapat diuji langsung.
 */
function understand(message, events) {
  const vocabulary = new Set([...KEYWORDS, ...STOPWORDS, ...BULAN, ...buildVocabulary(events)]);
  const text = fixTypos(normalize(message), vocabulary);

  const mentioned = findMentionedEvent(text, events);
  const artist = mentioned ? null : findMentionedArtist(text, events);
  const genre = findMentionedValue(text, events, 'genre');
  const kota = findMentionedValue(text, events, 'kota');
  const period = detectPeriod(text);

  let rest = text;
  if (mentioned && mentioned.full) rest = without(text, normalize(mentioned.event.judul));
  if (artist) rest = without(text, normalize(artist.lineup.nama_artis));

  const known = [genre, kota].filter(Boolean).map(normalize).join(' ');
  const unknown = toWords(rest).filter((word) => (
    word.length > 2 && !STOPWORDS.has(word) && !hasPhrase(known, word) && !BULAN.includes(word) && !/^\d+$/.test(word)
  ));

  return {
    intent: detectIntent(rest), event: mentioned && mentioned.event, full: Boolean(mentioned && mentioned.full), artist, genre, kota, period, unknown
  };
}

/**
 * Menjawab pertanyaan User. `idEvent` adalah event yang sedang dibahas (dari jawaban sebelumnya),
 * sehingga pertanyaan lanjutan seperti "lokasinya di mana?" tetap dapat dijawab.
 */
async function answer({ message, idEvent, user }) {
  const kode = message.match(ORDER_CODE);
  if (kode) return { intent: 'pesanan_saya', ...await replies.pesananSaya({ user, kode: kode[0].toUpperCase() }) };

  const events = await loadEvents();
  const info = understand(message, events);
  const filtered = Boolean(info.genre || info.kota || info.period);
  const { intent } = info;

  if (intent === 'pesanan_saya') return { intent, ...await replies.pesananSaya({ user }) };
  if (replies.JAWABAN_TETAP[intent]) return { intent, ...replies.JAWABAN_TETAP[intent] };

  const aboutEvent = async (name, event) => ({
    intent: name, id_event: event.id_event, ...await replies.JAWABAN_EVENT[name]({ event })
  });
  const search = async () => ({ intent: 'cari_event', ...await replies.cariEvent({ events, ...info }) });

  if (info.artist) {
    const { event } = info.artist;
    // "harga tiket <artis>" berarti event tempat artis itu tampil.
    if (['harga', 'lokasi', 'rating'].includes(intent)) return aboutEvent(intent, event);
    return { intent: 'artis', id_event: event.id_event, ...replies.artis(info.artist) };
  }

  // Judul lengkap selalu berarti event itu; judul sebagian kalah oleh "ada konser rock di Jakarta?".
  if (info.event && (info.full || intent !== 'cari_event')) {
    return aboutEvent(replies.JAWABAN_EVENT[intent] ? intent : 'info', info.event);
  }

  if (replies.JAWABAN_EVENT[intent]) {
    if (filtered) return search();
    const current = events.find((event) => event.id_event === idEvent);
    if (current) return aboutEvent(intent, current);
    if (['jadwal', 'info'].includes(intent)) return search();
    return { intent, ...replies.tanyaEvent({ events, intent }) };
  }

  if (intent === 'cari_event' || filtered) return search();
  return { intent: 'tidak_paham', ...replies.TIDAK_PAHAM };
}

module.exports = { answer, understand };
