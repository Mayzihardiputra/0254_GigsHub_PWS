const { verifyAccessToken } = require('../utils/token');

/**
 * Memastikan request membawa header "Authorization: Bearer <access_token>" yang valid.
 * Payload token (id_user, role) disimpan pada req.user.
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: 'Authorization token tidak ditemukan.' });
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Format token tidak valid. Gunakan: Bearer <token>.' });
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id_user: payload.id_user, role: payload.role };
    return next();
  } catch (error) {
    const message = error.name === 'TokenExpiredError'
      ? 'Access token telah kedaluwarsa. Silakan perbarui melalui /api/auth/refresh.'
      : 'Token tidak valid.';
    return res.status(401).json({ message });
  }
}

module.exports = authenticate;
