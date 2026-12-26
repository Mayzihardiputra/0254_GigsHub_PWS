const {
  field, textField, optionalTextField, dateField, queryText, queryEnum, paginationRules
} = require('./common');

const EVENT_STATUS = ['DRAFT', 'PUBLISHED', 'SELESAI', 'DIBATALKAN'];

// Aturan isi event (FR-11, FR-12). Urutan tanggal diperiksa di controller.
const eventFields = (partial) => [
  textField('judul', 'Judul', 150, partial),
  textField('deskripsi', 'Deskripsi', 5000, partial),
  textField('genre', 'Genre', 50, partial),
  textField('nama_venue', 'Nama venue', 150, partial),
  textField('kota', 'Kota', 100, partial),
  textField('alamat_venue', 'Alamat venue', 255, partial),
  dateField('tanggal_mulai', 'Tanggal mulai', partial),
  dateField('tanggal_selesai', 'Tanggal selesai', partial),
  optionalTextField('poster_url', 'URL poster', 255)
    .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('URL poster harus berupa alamat http/https yang valid.')
];

const createEventRules = [
  ...eventFields(false),
  field('status', true)
    .isIn(['DRAFT', 'PUBLISHED']).withMessage('Status event baru harus DRAFT atau PUBLISHED.')
];

const updateEventRules = [
  ...eventFields(true),
  field('status', true)
    .isIn(EVENT_STATUS).withMessage(`Status harus salah satu dari: ${EVENT_STATUS.join(', ')}.`)
];

// GET /events
const catalogRules = [queryText('q'), queryText('genre'), queryText('kota'), ...paginationRules];

// GET /organizer/events
const organizerEventRules = [queryText('q'), queryEnum('status', EVENT_STATUS), ...paginationRules];

module.exports = { createEventRules, updateEventRules, catalogRules, organizerEventRules };
