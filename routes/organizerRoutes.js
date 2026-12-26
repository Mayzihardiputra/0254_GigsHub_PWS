const express = require('express');
const eventController = require('../controller/eventController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { organizerEventRules } = require('../validators/eventValidator');

const router = express.Router();

router.use(authenticate, authorize('ORGANIZER'));

router.get('/events', organizerEventRules, validate, eventController.getMine);

module.exports = router;
