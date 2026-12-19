const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ACCESS_EXPIRES = () => process.env.JWT_ACCESS_EXPIRES || '60m'; // NFR-12
const REFRESH_EXPIRES = () => process.env.JWT_REFRESH_EXPIRES || '7d'; // NFR-12

function requireSecret(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} belum diisi.`);
  return value;
}

// Access Token memuat id_user dan role (FR-05).
function signAccessToken(user) {
  return jwt.sign(
    { id_user: user.id_user, role: user.role, type: 'access' },
    requireSecret('JWT_ACCESS_SECRET'),
    { expiresIn: ACCESS_EXPIRES() }
  );
}

// Refresh Token memakai secret berbeda; jti acak membuat setiap token unik.
function signRefreshToken(user) {
  return jwt.sign(
    { id_user: user.id_user, type: 'refresh' },
    requireSecret('JWT_REFRESH_SECRET'),
    { expiresIn: REFRESH_EXPIRES(), jwtid: crypto.randomUUID() }
  );
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, requireSecret('JWT_ACCESS_SECRET'));
  if (payload.type !== 'access') throw new jwt.JsonWebTokenError('Jenis token salah.');
  return payload;
}

function verifyRefreshToken(token) {
  const payload = jwt.verify(token, requireSecret('JWT_REFRESH_SECRET'));
  if (payload.type !== 'refresh') throw new jwt.JsonWebTokenError('Jenis token salah.');
  return payload;
}

// Refresh Token disimpan di database dalam bentuk hash SHA-256, bukan teks asli.
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Membandingkan hash dengan waktu konstan untuk mencegah timing attack.
function isSameHash(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// Lama berlaku access token dalam detik, untuk informasi ke klien.
function accessTokenTtlSeconds(token) {
  const { exp, iat } = jwt.decode(token);
  return exp - iat;
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  isSameHash,
  accessTokenTtlSeconds
};
