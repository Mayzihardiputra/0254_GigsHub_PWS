const { body } = require('express-validator');
const {
  MAX_INT, intField, queryText, queryEnum, paginationRules
} = require('./common');

const STATUS_ORDER = ['MENUNGGU_PEMBAYARAN', 'LUNAS', 'DIBATALKAN', 'KEDALUWARSA'];
const STATUS_CHECKIN = ['BELUM', 'SUDAH'];

// Batas maks_per_pesanan, periode jual, dan sisa kuota diperiksa di controller (FR-32, FR-33).
const createOrderRules = [
  intField('id_kategori_tiket', 'ID kategori tiket', { min: 1, max: MAX_INT }),
  intField('jumlah_tiket', 'Jumlah tiket', { min: 1, max: 10 })
];

const checkInRules = [
  body('kode_eticket')
    .isString().withMessage('Kode E-Ticket wajib diisi berupa teks.')
    .bail()
    .trim()
    .notEmpty().withMessage('Kode E-Ticket wajib diisi.')
    .isLength({ max: 40 }).withMessage('Kode E-Ticket maksimal 40 karakter.')
    .toUpperCase()
];

// GET /orders
const myOrderRules = [queryText('q'), queryEnum('status', STATUS_ORDER), ...paginationRules];

// GET /organizer/events/:id/orders
const eventOrderRules = [
  queryText('q'),
  queryEnum('status', STATUS_ORDER),
  queryEnum('checkin', STATUS_CHECKIN),
  ...paginationRules
];

module.exports = {
  createOrderRules, checkInRules, myOrderRules, eventOrderRules
};
