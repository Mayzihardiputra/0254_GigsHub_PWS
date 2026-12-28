const express = require('express');
const eventController = require('../controller/eventController');
const orderController = require('../controller/orderController');
const reviewController = require('../controller/reviewController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { organizerEventRules } = require('../validators/eventValidator');
const { eventOrderRules, checkInRules } = require('../validators/orderValidator');
const { searchReviewRules } = require('../validators/reviewValidator');

const router = express.Router();

router.use(authenticate, authorize('ORGANIZER'));

router.get('/events', organizerEventRules, validate, eventController.getMine);

// Pesanan pada event milik Organizer
router.get('/events/:id/orders', idParam, eventOrderRules, validate, orderController.getByEvent);
router.patch('/orders/check-in', checkInRules, validate, orderController.checkIn);

// Ulasan pada event milik Organizer
router.get('/events/:id/reviews', idParam, searchReviewRules, validate, reviewController.getByEvent);

module.exports = router;
