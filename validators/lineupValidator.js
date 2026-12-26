const {
  textField, optionalTextField, dateField, intField, queryText
} = require('./common');

// Aturan isi lineup (FR-19). Rentang jadwal dan bentrok diperiksa di controller (FR-20).
const lineupFields = (partial) => [
  textField('nama_artis', 'Nama artis', 100, partial),
  textField('genre', 'Genre', 50, partial),
  textField('panggung', 'Panggung', 50, partial),
  dateField('waktu_mulai', 'Waktu mulai', partial),
  dateField('waktu_selesai', 'Waktu selesai', partial),
  intField('urutan_tampil', 'Urutan tampil', { min: 1, max: 1000 }, partial),
  optionalTextField('deskripsi', 'Deskripsi', 2000)
];

module.exports = {
  createLineupRules: lineupFields(false),
  updateLineupRules: lineupFields(true),
  searchLineupRules: [queryText('q'), queryText('panggung')]
};
