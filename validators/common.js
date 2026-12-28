const { body, param, query } = require('express-validator');
const { ISO_PATTERN, parseJakartaDate } = require('../utils/date');

const MAX_INT = 2147483647; // batas INTEGER PostgreSQL

const idParam = param('id')
  .isInt({ min: 1, max: MAX_INT }).withMessage('ID harus berupa angka positif.')
  .toInt();

// Array ditolak karena express-validator memeriksa isinya satu per satu, sehingga [3] lolos sebagai angka.
const single = (chain) => chain
  .custom((value) => !Array.isArray(value)).withMessage('Nilai tidak boleh berupa array.')
  .bail();

// Pada mode update (partial) field boleh tidak dikirim; nilainya tidak berubah.
const field = (name, partial) => single(partial ? body(name).optional() : body(name));

// Teks wajib.
const textField = (name, label, max, partial) => field(name, partial)
  .isString().withMessage(`${label} wajib diisi berupa teks.`)
  .bail()
  .trim()
  .notEmpty().withMessage(`${label} wajib diisi.`)
  .isLength({ max }).withMessage(`${label} maksimal ${max} karakter.`);

// Teks opsional; string kosong atau null berarti dikosongkan.
const optionalTextField = (name, label, max) => body(name)
  .optional()
  .customSanitizer((value) => (value === '' ? null : value))
  .if((value) => value !== null)
  .isString().withMessage(`${label} harus berupa teks.`)
  .bail()
  .trim()
  .isLength({ max }).withMessage(`${label} maksimal ${max} karakter.`);

// Tanggal ISO 8601, dikonversi menjadi Date (tanpa zona waktu = WIB).
const dateField = (name, label, partial) => field(name, partial)
  .isString().withMessage(`${label} wajib diisi.`)
  .bail()
  .matches(ISO_PATTERN).withMessage(`${label} harus berformat ISO 8601, contoh 2027-01-20T19:00:00+07:00.`)
  .bail()
  .isISO8601({ strict: true }).withMessage(`${label} bukan tanggal yang valid.`)
  .bail()
  .customSanitizer(parseJakartaDate)
  .custom((value) => !Number.isNaN(value.getTime())).withMessage(`${label} bukan tanggal yang valid.`);

const intField = (name, label, { min, max }, partial) => field(name, partial)
  .isInt({ min, max }).withMessage(`${label} harus berupa bilangan bulat ${min}-${max}.`)
  .toInt();

// Filter teks pada query string, misalnya ?q= atau ?kota=
const queryText = (name) => query(name)
  .optional()
  .isString().withMessage(`Parameter ${name} hanya boleh diisi satu kali.`)
  .bail()
  .trim()
  .isLength({ max: 150 }).withMessage(`Parameter ${name} maksimal 150 karakter.`);

const queryEnum = (name, values) => single(query(name).optional({ values: 'falsy' }))
  .isIn(values).withMessage(`Parameter ${name} harus salah satu dari: ${values.join(', ')}.`);

const queryInt = (name, { min, max }) => single(query(name).optional({ values: 'falsy' }))
  .isInt({ min, max }).withMessage(`Parameter ${name} harus berupa bilangan bulat ${min}-${max}.`)
  .toInt();

// Paginasi default 10 item per halaman (NFR-05).
const paginationRules = [
  single(query('page').default(1)).isInt({ min: 1, max: 100000 }).withMessage('page harus bilangan bulat minimal 1.').toInt(),
  single(query('limit').default(10)).isInt({ min: 1, max: 50 }).withMessage('limit harus bilangan bulat 1-50.').toInt()
];

module.exports = {
  MAX_INT,
  idParam,
  field,
  textField,
  optionalTextField,
  dateField,
  intField,
  queryText,
  queryEnum,
  queryInt,
  paginationRules
};
