const { matchedData } = require('express-validator');
const db = require('../models');
const AppError = require('../utils/AppError');
const { findOwnedEvent } = require('../utils/eventAccess');
const { getRatingSummary } = require('../utils/rating');
const { contains, buildPagination } = require('../utils/query');

const {
  Review, Event, Order, TicketCategory, User
} = db;

// Ulasan ditulis setelah event dimulai, jadi event SELESAI juga dapat dibuka User.
async function findReviewableEvent(id) {
  const event = await Event.findOne({
    where: { id_event: id, is_active: true, status: ['PUBLISHED', 'SELESAI'] }
  });
  if (!event) throw new AppError(404, 'Event tidak ditemukan.');
  return event;
}

// Ulasan hanya dapat diubah atau dihapus oleh penulisnya (FR-45, FR-46).
async function findMyReview(id, user) {
  const review = await Review.findByPk(id);
  if (!review) throw new AppError(404, 'Ulasan tidak ditemukan.');
  if (review.id_user !== user.id_user) {
    throw new AppError(403, 'Akses ditolak. Ulasan ini milik User lain.');
  }
  return review;
}

async function findReviewPage(where, params, include) {
  const {
    q, rating, page, limit
  } = params;
  const fullWhere = { ...where };
  if (q) fullWhere.komentar = contains(q);
  if (rating) fullWhere.rating = rating;

  const { rows, count } = await Review.findAndCountAll({
    where: fullWhere,
    include: [include],
    order: [['id_review', 'DESC']],
    limit,
    offset: (page - 1) * limit
  });
  return { data: rows, pagination: buildPagination(count, page, limit) };
}

/**
 * GET /api/events/:id/reviews dan GET /api/organizer/events/:id/reviews
 * Daftar ulasan terbaru beserta ringkasan rating (FR-44, FR-47).
 * Organizer hanya dapat membuka ulasan event miliknya.
 */
async function getByEvent(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const params = matchedData(req, { locations: ['query'] });

  if (req.user.role === 'ORGANIZER') await findOwnedEvent(id, req.user);
  else await findReviewableEvent(id);

  const [ringkasan, result] = await Promise.all([
    getRatingSummary(id),
    findReviewPage({ id_event: id }, params, { model: User, as: 'user', attributes: ['id_user', 'nama'] })
  ]);

  return res.status(200).json({ message: 'Daftar ulasan berhasil diambil.', ringkasan, ...result });
}

/**
 * GET /api/reviews/me
 * Semua ulasan yang ditulis User yang login (FR-44).
 */
async function getMine(req, res) {
  const params = matchedData(req, { locations: ['query'] });
  const result = await findReviewPage({ id_user: req.user.id_user }, params, {
    model: Event,
    as: 'event',
    attributes: ['id_event', 'judul', 'nama_venue', 'kota', 'tanggal_mulai', 'poster_url', 'status']
  });

  return res.status(200).json({ message: 'Daftar ulasan saya berhasil diambil.', ...result });
}

/**
 * POST /api/events/:id/reviews
 * Hanya untuk pemilik tiket LUNAS, setelah event dimulai, satu ulasan per event (FR-42, FR-43).
 */
async function create(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });
  const { id_user: idUser } = req.user;

  const event = await findReviewableEvent(id);

  const tiketLunas = await Order.count({
    where: { id_user: idUser, status_order: 'LUNAS' },
    include: [{ model: TicketCategory, as: 'ticket_category', where: { id_event: id }, required: true }]
  });
  if (tiketLunas === 0) {
    throw new AppError(403, 'Ulasan hanya dapat ditulis oleh pemilik tiket LUNAS untuk event ini.');
  }
  if (event.tanggal_mulai > new Date()) {
    throw new AppError(409, 'Ulasan baru dapat ditulis setelah event dimulai.');
  }

  // Indeks unik (id_user, id_event) tetap mencegah ulasan ganda bila request datang bersamaan.
  if (await Review.count({ where: { id_user: idUser, id_event: id } }) > 0) {
    throw new AppError(409, 'Anda sudah menulis ulasan untuk event ini.');
  }

  const review = await Review.create({ ...data, id_user: idUser, id_event: id });
  return res.status(201).json({ message: 'Ulasan berhasil ditambahkan.', data: review });
}

/**
 * PUT /api/reviews/:id
 * Mengubah rating dan/atau komentar pada ulasan milik sendiri (FR-45).
 */
async function update(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const data = matchedData(req, { locations: ['body'] });
  if (Object.keys(data).length === 0) throw new AppError(422, 'Tidak ada data yang diubah.');

  const review = await findMyReview(id, req.user);
  await review.update(data);
  return res.status(200).json({ message: 'Ulasan berhasil diperbarui.', data: review });
}

/**
 * DELETE /api/reviews/:id
 * Menghapus ulasan milik sendiri (FR-46).
 */
async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const review = await findMyReview(id, req.user);
  await review.destroy();
  return res.status(200).json({ message: 'Ulasan berhasil dihapus.' });
}

module.exports = {
  getByEvent, getMine, create, update, remove
};
