const { validationResult } = require('express-validator');

/**
 * Menjalankan hasil aturan express-validator.
 * Bila ada field yang tidak valid, request dihentikan dengan HTTP 422.
 */
function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  return res.status(422).json({
    message: 'Validasi input gagal.',
    errors: result.array({ onlyFirstError: true }).map((e) => ({
      field: e.path,
      message: e.msg
    }))
  });
}

module.exports = validate;
