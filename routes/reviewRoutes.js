const express = require('express');
const reviewController = require('../controller/reviewController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { updateReviewRules, searchReviewRules } = require('../validators/reviewValidator');

const router = express.Router();

router.use(authenticate, authorize('USER'));

router.get('/me', searchReviewRules, validate, reviewController.getMine);
router.put('/:id', idParam, updateReviewRules, validate, reviewController.update);
router.delete('/:id', idParam, validate, reviewController.remove);

module.exports = router;
