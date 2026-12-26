const ISO_PATTERN = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const HAS_ZONE = /(Z|[+-]\d{2}:\d{2})$/;

/**
 * Mengubah teks ISO 8601 menjadi Date.
 * Tanggal tanpa zona waktu dianggap WIB (Asia/Jakarta, +07:00) agar hasilnya sama
 * di laptop maupun di server Vercel yang memakai UTC.
 */
function parseJakartaDate(value) {
  let text = value.replace(' ', 'T');
  if (!text.includes('T')) text += 'T00:00:00';
  if (!HAS_ZONE.test(text)) text += '+07:00';
  return new Date(text);
}

module.exports = { ISO_PATTERN, parseJakartaDate };
