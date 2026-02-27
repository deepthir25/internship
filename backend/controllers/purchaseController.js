const mongoose = require('mongoose');
const Purchase = require('../models/Purchase');
const Medicine = require('../models/Medicine');
const Inventory = require('../models/Inventory');
const Supplier = require('../models/Supplier');

// @desc    Get all purchases
// @route   GET /api/purchases
// @access  Private
exports.getPurchases = async (req, res) => {
  try {
    const { supplier, startDate, endDate, page = 1, limit = 20 } = req.query;

    let query = { isDeleted: false };

    if (supplier) {
      query.supplier = supplier;
    }

    if (startDate || endDate) {
      query.purchaseDate = {};
      if (startDate) {
        query.purchaseDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.purchaseDate.$lte = end;
      }
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierName gstNumber')
      .populate('createdBy', 'name')
      .sort({ purchaseDate: -1 })
      .skip(skip)
      .limit(limitNum);

    const total = await Purchase.countDocuments(query);

    res.status(200).json({
      success: true,
      count: purchases.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: purchases
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting purchases',
      error: error.message
    });
  }
};

// @desc    Get single purchase
// @route   GET /api/purchases/:id
// @access  Private
exports.getPurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findOne({
      _id: req.params.id,
      isDeleted: false
    })
      .populate('supplier')
      .populate('createdBy', 'name')
      .populate('items.medicine', 'medicineName brandName strength packSize');

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Purchase not found'
      });
    }

    res.status(200).json({
      success: true,
      data: purchase
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting purchase',
      error: error.message
    });
  }
};

// @desc    Add new purchase (creates Inventory entries for stock)
// @route   POST /api/purchases
// @access  Private
exports.addPurchase = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      supplier,
      purchaseDate,
      items,
      subtotal,
      totalGst,
      discountPercent,
      discountAmount,
      grandTotal,
      paymentMode,
      notes
    } = req.body;

    // Validate supplier
    const supplierDoc = await Supplier.findById(supplier);
    if (!supplierDoc) {
      await session.abortTransaction();
      return res.status(404).json({
        success: false,
        message: 'Supplier not found'
      });
    }

    // Generate invoice number
    const invoiceNumber = await Purchase.generateInvoiceNumber();

    // Process items and calculate totals
    let calculatedSubtotal = 0;
    let calculatedGst = 0;

    const processedItems = await Promise.all(
      items.map(async (item) => {
        const medicine = await Medicine.findById(item.medicine).session(session);
        if (!medicine) {
          throw new Error(`Medicine not found: ${item.medicine}`);
        }

        // Check for existing inventory batch with same medicine + batch + expiry
        let existingInventory = await Inventory.findOne({
          medicine: item.medicine,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          isDeleted: false
        }).session(session);

        if (existingInventory) {
          // Update existing inventory quantity
          existingInventory.quantity += item.quantity;
          if (item.freeQuantity) {
            existingInventory.freeQuantity += item.freeQuantity;
          }
          existingInventory.purchasePrice = item.purchasePrice;
          existingInventory.sellingPrice = item.sellingPrice;
          existingInventory.gstPercent = item.gstPercent || medicine.gstPercent;
          await existingInventory.save({ session });
        } else {
          // Create new Inventory entry (NOT Medicine)
          const newInventory = new Inventory({
            medicine: item.medicine,
            batchNumber: item.batchNumber,
            expiryDate: item.expiryDate,
            quantity: item.quantity,
            freeQuantity: item.freeQuantity || 0,
            purchasePrice: item.purchasePrice,
            sellingPrice: item.sellingPrice,
            gstPercent: item.gstPercent || medicine.gstPercent,
            status: 'ACTIVE'
          });
          await newInventory.save({ session });
        }

        const itemTotal = item.quantity * item.purchasePrice;
        const itemGst = itemTotal * ((item.gstPercent || 0) / 100);

        calculatedSubtotal += itemTotal;
        calculatedGst += itemGst;

        return {
          medicine: item.medicine,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          quantity: item.quantity,
          freeQuantity: item.freeQuantity || 0,
          purchasePrice: item.purchasePrice,
          sellingPrice: item.sellingPrice,
          gstPercent: item.gstPercent || medicine.gstPercent,
          gstAmount: itemGst,
          total: itemTotal + itemGst
        };
      })
    );

    // Apply discount
    const calculatedDiscountAmount = discountPercent 
      ? calculatedSubtotal * (discountPercent / 100) 
      : discountAmount || 0;

    const finalGrandTotal = calculatedSubtotal + calculatedGst - calculatedDiscountAmount;

    // Create purchase record
    const purchase = new Purchase({
      invoiceNumber,
      supplier,
      purchaseDate: purchaseDate || new Date(),
      items: processedItems,
      subtotal: calculatedSubtotal,
      totalGst: calculatedGst,
      discountPercent: discountPercent || 0,
      discountAmount: calculatedDiscountAmount,
      grandTotal: finalGrandTotal,
      paymentMode: paymentMode || 'CASH',
      notes,
      createdBy: req.user.id
    });

    await purchase.save({ session });

    await session.commitTransaction();
    session.endSession();

    // Populate and return
    const populatedPurchase = await Purchase.findById(purchase._id)
      .populate('supplier', 'supplierName gstNumber')
      .populate('createdBy', 'name')
      .populate('items.medicine', 'medicineName brandName strength packSize');

    res.status(201).json({
      success: true,
      data: populatedPurchase
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error adding purchase',
      error: error.message
    });
  }
};

// @desc    Get purchase report
// @route   GET /api/purchases/report
// @access  Private/Admin
exports.getPurchaseReport = async (req, res) => {
  try {
    const { startDate, endDate, supplier } = req.query;

    let query = { isDeleted: false };

    if (supplier) {
      query.supplier = supplier;
    }

    if (startDate || endDate) {
      query.purchaseDate = {};
      if (startDate) {
        query.purchaseDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.purchaseDate.$lte = end;
      }
    }

    const purchases = await Purchase.find(query)
      .populate('supplier', 'supplierName gstNumber')
      .populate('createdBy', 'name')
      .sort({ purchaseDate: -1 });

    const summary = purchases.reduce(
      (acc, purchase) => {
        acc.totalPurchases += purchase.grandTotal;
        acc.totalGst += purchase.totalGst;
        acc.totalItems += purchase.items.length;
        return acc;
      },
      { totalPurchases: 0, totalGst: 0, totalItems: 0 }
    );

    res.status(200).json({
      success: true,
      data: {
        purchases,
        summary
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error generating purchase report',
      error: error.message
    });
  }
};
