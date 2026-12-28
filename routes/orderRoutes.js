const express = require('express');
const orderController = require('../controller/orderController');
const authenticate = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { createOrderRules, myOrderRules } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticate, authorize('USER'));

router.get('/', myOrderRules, validate, orderController.getMine);
router.post('/', createOrderRules, validate, orderController.create);
router.get('/:id', idParam, validate, orderController.getDetail);
router.patch('/:id/pay', idParam, validate, orderController.pay);
router.patch('/:id/cancel', idParam, validate, orderController.cancel);
router.delete('/:id', idParam, validate, orderController.remove);

module.exports = router;
