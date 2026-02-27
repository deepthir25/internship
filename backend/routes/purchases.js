const express = require('express');
const router = express.Router();
const {
  getPurchases,
  getPurchase,
  addPurchase,
  getPurchaseReport
} = require('../controllers/purchaseController');
const { protect, adminOnly } = require('../middleware/auth');

router.route('/')
  .get(protect, getPurchases)
  .post(protect, addPurchase);

router.route('/report')
  .get(protect, adminOnly, getPurchaseReport);

router.route('/:id')
  .get(protect, getPurchase);

module.exports = router;
