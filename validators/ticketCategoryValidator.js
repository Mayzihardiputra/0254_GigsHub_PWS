const {
  field, textField, optionalTextField, dateField, intField, queryText, queryEnum
} = require('./common');

const STATUS_PENJUALAN = ['BELUM_DIJUAL', 'DIJUAL', 'HABIS', 'DITUTUP'];

// Aturan isi kategori tiket (FR-25, FR-26). Periode jual dan nama ganda diperiksa di controller.
const ticketCategoryFields = (partial) => [
  textField('nama_kategori', 'Nama kategori', 50, partial),
  field('harga', partial)
    .isDecimal({ decimal_digits: '0,2' }).withMessage('Harga harus berupa angka, maksimal 2 desimal.')
    .bail()
    // Batas atas menjaga total 10 tiket tetap muat pada kolom DECIMAL(12,2).
    .isFloat({ min: 0, max: 999999999.99 }).withMessage('Harga harus antara 0 dan 999999999.99.')
    .toFloat(),
  intField('kuota', 'Kuota', { min: 1, max: 1000000 }, partial),
  intField('maks_per_pesanan', 'Maksimal tiket per pesanan', { min: 1, max: 10 }, true),
  dateField('mulai_jual', 'Mulai jual', partial),
  dateField('akhir_jual', 'Akhir jual', partial),
  optionalTextField('deskripsi', 'Deskripsi', 2000),
  field('is_active', true)
    .isBoolean().withMessage('is_active harus true atau false.')
    .toBoolean()
];

module.exports = {
  createTicketCategoryRules: ticketCategoryFields(false),
  updateTicketCategoryRules: ticketCategoryFields(true),
  searchTicketCategoryRules: [queryText('q'), queryEnum('status', STATUS_PENJUALAN)]
};
