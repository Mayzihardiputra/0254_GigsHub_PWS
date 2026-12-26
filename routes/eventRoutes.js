const express = require('express');
const eventController = require('../controller/eventController');
const lineupController = require('../controller/lineupController');
const ticketCategoryController = require('../controller/ticketCategoryController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { createEventRules, updateEventRules, catalogRules } = require('../validators/eventValidator');
const { createLineupRules, searchLineupRules } = require('../validators/lineupValidator');
const {
  createTicketCategoryRules, searchTicketCategoryRules
} = require('../validators/ticketCategoryValidator');

const router = express.Router();

// Semua endpoint event membutuhkan login.
router.use(authenticate);

// Event
router.get('/', authorize('USER'), catalogRules, validate, eventController.getCatalog);
router.post('/', authorize('ORGANIZER'), createEventRules, validate, eventController.create);
router.get('/:id', idParam, validate, eventController.getDetail);
router.put('/:id', authorize('ORGANIZER'), idParam, updateEventRules, validate, eventController.update);
router.delete('/:id', authorize('ORGANIZER'), idParam, validate, eventController.remove);

// Lineup pada sebuah event
router.get('/:id/lineups', idParam, searchLineupRules, validate, lineupController.getByEvent);
router.post('/:id/lineups', authorize('ORGANIZER'), idParam, createLineupRules, validate, lineupController.create);

// Kategori tiket pada sebuah event
router.get('/:id/ticket-categories', idParam, searchTicketCategoryRules, validate, ticketCategoryController.getByEvent);
router.post('/:id/ticket-categories', authorize('ORGANIZER'), idParam, createTicketCategoryRules, validate, ticketCategoryController.create);

module.exports = router;
