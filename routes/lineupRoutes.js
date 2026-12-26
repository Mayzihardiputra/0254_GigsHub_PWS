const express = require('express');
const lineupController = require('../controller/lineupController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { updateLineupRules } = require('../validators/lineupValidator');

const router = express.Router();

router.use(authenticate, authorize('ORGANIZER'));

router.put('/:id', idParam, updateLineupRules, validate, lineupController.update);
router.delete('/:id', idParam, validate, lineupController.remove);

module.exports = router;
