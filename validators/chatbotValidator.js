const { MAX_INT, intField, textField } = require('./common');

const chatRules = [
  textField('pesan', 'Pesan', 300),
  intField('id_event', 'ID event', { min: 1, max: MAX_INT }, true)
];

module.exports = { chatRules };
