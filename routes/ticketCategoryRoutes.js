const express = require('express');
const ticketCategoryController = require('../controller/ticketCategoryController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { updateTicketCategoryRules } = require('../validators/ticketCategoryValidator');

const router = express.Router();

router.use(authenticate, authorize('ORGANIZER'));

router.put('/:id', idParam, updateTicketCategoryRules, validate, ticketCategoryController.update);
router.delete('/:id', idParam, validate, ticketCategoryController.remove);

module.exports = router;
