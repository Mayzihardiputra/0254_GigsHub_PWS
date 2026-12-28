const crypto = require('crypto');

// Kode pesanan GH-YYYYMMDD-XXXX: tanggal pesan (WIB) dan ID pesanan, sehingga selalu unik.
function buildOrderCode(idOrder, date = new Date()) {
  const tanggal = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }).replaceAll('-', '');
  return `GH-${tanggal}-${String(idOrder).padStart(4, '0')}`;
}

// Kode E-Ticket acak agar tidak dapat ditebak dari pesanan lain, contoh: ETK-7F3A9C21B04D.
function generateTicketCode() {
  return `ETK-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

module.exports = { buildOrderCode, generateTicketCode };
