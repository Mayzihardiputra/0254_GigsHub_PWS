const { body } = require('express-validator');

// Aturan validasi Register (FR-01, FR-02).
const registerRules = [
  body('nama')
    .trim()
    .notEmpty().withMessage('Nama wajib diisi.')
    .isLength({ max: 100 }).withMessage('Nama maksimal 100 karakter.'),
  body('email')
    .trim()
    .notEmpty().withMessage('Email wajib diisi.')
    .isEmail().withMessage('Format email tidak valid.')
    .isLength({ max: 150 }).withMessage('Email maksimal 150 karakter.')
    .toLowerCase(),
  body('no_telepon')
    .optional({ values: 'falsy' })
    .trim()
    .matches(/^(\+62|0)8[0-9]{7,12}$/).withMessage('Nomor telepon tidak valid (contoh: 081234567890).'),
  body('password')
    .isString().withMessage('Password wajib diisi berupa teks.')
    .bail()
    .notEmpty().withMessage('Password wajib diisi.')
    .isLength({ min: 8 }).withMessage('Password minimal 8 karakter.')
    .isLength({ max: 72 }).withMessage('Password maksimal 72 karakter.'),
  body('konfirmasi_password')
    .notEmpty().withMessage('Konfirmasi password wajib diisi.')
    .custom((value, { req }) => value === req.body.password)
    .withMessage('Konfirmasi password tidak cocok.'),
  body('role')
    .optional()
    .isIn(['USER', 'ORGANIZER']).withMessage('Role harus USER atau ORGANIZER.')
];

// Aturan validasi Login (FR-04).
const loginRules = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email wajib diisi.')
    .isEmail().withMessage('Format email tidak valid.')
    .toLowerCase(),
  body('password')
    .isString().withMessage('Password wajib diisi berupa teks.')
    .bail()
    .notEmpty().withMessage('Password wajib diisi.')
];

const refreshRules = [
  body('refresh_token')
    .notEmpty().withMessage('refresh_token wajib diisi.')
    .isJWT().withMessage('Format refresh_token tidak valid.')
];

module.exports = { registerRules, loginRules, refreshRules };
