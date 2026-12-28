const {
  intField, textField, queryText, queryInt, paginationRules
} = require('./common');

const RATING = { min: 1, max: 5 };

// Rating 1-5 dan komentar 10-500 karakter (FR-43).
const reviewFields = (partial) => [
  intField('rating', 'Rating', RATING, partial),
  textField('komentar', 'Komentar', 500, partial)
    .isLength({ min: 10 }).withMessage('Komentar minimal 10 karakter.')
];

module.exports = {
  createReviewRules: reviewFields(false),
  updateReviewRules: reviewFields(true),
  searchReviewRules: [queryText('q'), queryInt('rating', RATING), ...paginationRules]
};
