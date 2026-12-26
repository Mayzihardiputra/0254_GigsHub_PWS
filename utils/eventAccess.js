const db = require('../models');
const AppError = require('./AppError');

/**
 * Mengambil event aktif milik Organizer yang sedang login (NFR-14).
 * 404 bila event tidak ada / sudah dihapus, 403 bila milik Organizer lain.
 * `options` dapat berisi transaction dan lock.
 */
async function findOwnedEvent(idEvent, user, options = {}) {
  const event = await db.Event.findOne({
    where: { id_event: idEvent, is_active: true },
    ...options
  });

  if (!event) throw new AppError(404, 'Event tidak ditemukan.');
  if (event.id_organizer !== user.id_user) {
    throw new AppError(403, 'Akses ditolak. Event ini milik Organizer lain.');
  }
  return event;
}

/**
 * Mengambil event yang boleh dibaca (FR-13):
 * Organizer hanya event miliknya (semua status), User hanya event PUBLISHED.
 */
async function findReadableEvent(idEvent, user) {
  if (user.role === 'ORGANIZER') return findOwnedEvent(idEvent, user);

  const event = await db.Event.findOne({
    where: { id_event: idEvent, is_active: true, status: 'PUBLISHED' }
  });
  if (!event) throw new AppError(404, 'Event tidak ditemukan.');
  return event;
}

module.exports = { findOwnedEvent, findReadableEvent };
