const bcrypt = require('bcrypt');
const db = require('../models');
const AppError = require('../utils/AppError');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  isSameHash,
  accessTokenTtlSeconds
} = require('../utils/token');

const { User } = db;
const SALT_ROUNDS = 10;

// Membuat pasangan token baru dan menyimpan hash refresh token ke database.
async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await User.update(
    { refresh_token_hash: hashToken(refreshToken) },
    { where: { id_user: user.id_user } }
  );

  return {
    token_type: 'Bearer',
    access_token: accessToken,
    expires_in: accessTokenTtlSeconds(accessToken),
    refresh_token: refreshToken
  };
}

/**
 * POST /api/auth/register
 * Registrasi akun dengan pilihan peran USER atau ORGANIZER (FR-01 s.d. FR-03).
 */
async function register(req, res) {
  const { nama, email, no_telepon, password, role } = req.body;

  const existing = await User.findOne({ where: { email } });
  if (existing) {
    throw new AppError(409, 'Email sudah terdaftar.');
  }

  const user = await User.create({
    nama,
    email,
    no_telepon: no_telepon || null,
    password_hash: await bcrypt.hash(password, SALT_ROUNDS),
    role: role || 'USER'
  });

  return res.status(201).json({
    message: 'Registrasi berhasil. Silakan login.',
    data: user
  });
}

/**
 * POST /api/auth/login
 * Verifikasi kredensial lalu menerbitkan Access Token dan Refresh Token (FR-05, FR-06).
 */
async function login(req, res) {
  const { email, password } = req.body;

  const user = await User.scope('withSecrets').findOne({ where: { email } });

  // Pesan dibuat sama agar tidak membocorkan apakah email terdaftar.
  const valid = user && await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new AppError(401, 'Email atau password salah.');
  }

  const tokens = await issueTokens(user);

  return res.status(200).json({
    message: 'Login berhasil.',
    data: { ...tokens, user }
  });
}

/**
 * POST /api/auth/refresh
 * Menukar refresh token yang valid dengan pasangan token baru (rotasi, NFR-12).
 */
async function refresh(req, res) {
  const { refresh_token: refreshToken } = req.body;

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    throw new AppError(401, 'Refresh token tidak valid atau telah kedaluwarsa. Silakan login ulang.');
  }

  const user = await User.scope('withSecrets').findByPk(payload.id_user);

  // Token harus sama dengan token aktif terakhir; token lama/yang sudah logout ditolak.
  if (!user || !isSameHash(user.refresh_token_hash, hashToken(refreshToken))) {
    throw new AppError(401, 'Refresh token sudah tidak berlaku. Silakan login ulang.');
  }

  const tokens = await issueTokens(user);

  return res.status(200).json({
    message: 'Token berhasil diperbarui.',
    data: tokens
  });
}

/**
 * POST /api/auth/logout
 * Merevokasi refresh token milik user yang sedang login (FR-09).
 */
async function logout(req, res) {
  await User.update(
    { refresh_token_hash: null },
    { where: { id_user: req.user.id_user } }
  );

  return res.status(200).json({ message: 'Logout berhasil.' });
}

/**
 * GET /api/auth/me
 * Profil user yang sedang login.
 */
async function me(req, res) {
  const user = await User.findByPk(req.user.id_user);
  if (!user) {
    throw new AppError(404, 'User tidak ditemukan.');
  }

  return res.status(200).json({
    message: 'Profil user berhasil diambil.',
    data: user
  });
}

module.exports = { register, login, refresh, logout, me };
