const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Medicine = require('../models/Medicine');
const Inventory = require('../models/Inventory');

// @desc    Get all bills
// @route   GET /api/bills
// @access  Private
exports.getBills = async (req, res) => {
  try {
    const { startDate, endDate, paymentMode, createdBy, page = 1, limit = 20 } = req.query;

    let query = { isDeleted: false };

    // Staff can only see their own bills
    if (req.user.role === 'staff') {
      query.createdBy = req.user.id;
    } else if (createdBy) {
      query.createdBy = createdBy;
    }

    if (startDate || endDate) {
      query.billDate = {};
      if (startDate) {
        query.billDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.billDate.$lte = end;
      }
    }

    if (paymentMode) {
      query.paymentMode = paymentMode;
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const bills = await Bill.find(query)
      .populate('createdBy', 'name')
      .sort({ billDate: -1 })
      .skip(skip)
      .limit(limitNum);

    const total = await Bill.countDocuments(query);

    res.status(200).json({
      success: true,
      count: bills.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: bills
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting bills',
      error: error.message
    });
  }
};

// @desc    Get single bill
// @route   GET /api/bills/:id
// @access  Private
exports.getBill = async (req, res) => {
  try {
    const bill = await Bill.findOne({
      _id: req.params.id,
      isDeleted: false
    })
      .populate('createdBy', 'name')
      .populate('items.medicine', 'medicineName brandName');

    if (!bill) {
      return res.status(404).json({
        success: false,
        message: 'Bill not found'
      });
    }

    // Check if staff can access
    if (req.user.role === 'staff' && bill.createdBy._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this bill'
      });
    }

    res.status(200).json({
      success: true,
      data: bill
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting bill',
      error: error.message
    });
  }
};

// @desc    Create new bill
// @route   POST /api/bills
// @access  Private
exports.createBill = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      customerName,
      customerPhone,
      items,
      discountPercent,
      discountAmount,
      paymentMode,
      amountPaid
    } = req.body;

    // Generate invoice number
    const invoiceNumber = await Bill.generateInvoiceNumber();

    // Process items and validate stock from Inventory
    let calculatedSubtotal = 0;
    let calculatedGst = 0;
    const processedItems = [];

    for (const item of items) {
      // Get medicine details from Medicine model
      const medicine = await Medicine.findById(item.medicine).session(session);

      if (!medicine) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({
          success: false,
          message: `Medicine not found: ${item.medicine}`
        });
      }

      // Get available stock from Inventory using FIFO
      let quantityNeeded = item.unitQuantity;
      const availableInventory = await Inventory.find({
        medicine: item.medicine,
        quantity: { $gt: 0 },
        expiryDate: { $gt: new Date() },
        status: 'ACTIVE',
        isDeleted: false
      }).sort({ expiryDate: 1 }).session(session);

      if (!availableInventory || availableInventory.length === 0) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `No stock available for ${medicine.medicineName} (${medicine.brandName})`
        });
      }

      // Check total available quantity
      const totalAvailable = availableInventory.reduce((sum, inv) => sum + inv.quantity, 0);
      if (totalAvailable < quantityNeeded) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${medicine.medicineName} (${medicine.brandName}). Available: ${totalAvailable}, Required: ${quantityNeeded}`
        });
      }

      // Calculate item totals using medicine's selling price
      const rate = item.rate || medicine.sellingPrice;
      const quantityTotal = item.unitQuantity * rate;
      const itemGst = quantityTotal * ((item.gstPercent || medicine.gstPercent) / 100);
      const itemDiscount = quantityTotal * ((item.discountPercent || 0) / 100);

      calculatedSubtotal += quantityTotal;
      calculatedGst += itemGst;

      // Deduct stock from inventory using FIFO
      let remainingQuantity = quantityNeeded;
      let batchInfo = null;

      for (const inventory of availableInventory) {
        if (remainingQuantity <= 0) break;

        const deductFromThis = Math.min(inventory.quantity, remainingQuantity);
        inventory.quantity -= deductFromThis;
        remainingQuantity -= deductFromThis;

        // Update inventory status based on quantity
        if (inventory.quantity <= 0) {
          inventory.status = 'EXHAUSTED';
        }

        await inventory.save({ session });

        // Capture batch info from first batch used
        if (!batchInfo) {
          batchInfo = {
            batchNumber: inventory.batchNumber,
            expiryDate: inventory.expiryDate
          };
        }
      }

      processedItems.push({
        medicine: medicine._id,
        medicineName: medicine.medicineName,
        brandName: medicine.brandName,
        batchNumber: batchInfo?.batchNumber || 'N/A',
        expiryDate: batchInfo?.expiryDate || new Date(),
        quantity: item.quantity || 1,
        looseQuantity: item.looseQuantity || 0,
        packQuantity: item.packQuantity || 0,
        unitQuantity: item.unitQuantity,
        rate: rate,
        gstPercent: item.gstPercent || medicine.gstPercent,
        gstAmount: itemGst,
        discountPercent: item.discountPercent || 0,
        discountAmount: itemDiscount,
        total: quantityTotal + itemGst - itemDiscount
      });
    }

    // Apply discount
    const calculatedDiscountAmount = discountPercent
      ? calculatedSubtotal * (discountPercent / 100)
      : discountAmount || 0;

    const grandTotal = calculatedSubtotal + calculatedGst - calculatedDiscountAmount;
    const balance = amountPaid ? amountPaid - grandTotal : 0;

    // Create bill
    const bill = new Bill({
      invoiceNumber,
      customerName,
      customerPhone,
      items: processedItems,
      subtotal: calculatedSubtotal,
      totalGst: calculatedGst,
      discountPercent: discountPercent || 0,
      discountAmount: calculatedDiscountAmount,
      grandTotal,
      paymentMode: paymentMode || 'CASH',
      amountPaid: amountPaid || grandTotal,
      balance,
      createdBy: req.user.id
    });

    await bill.save({ session });

    await session.commitTransaction();
    session.endSession();

    // Populate and return
    const populatedBill = await Bill.findById(bill._id)
      .populate('createdBy', 'name')
      .populate('items.medicine', 'medicineName brandName');

    res.status(201).json({
      success: true,
      data: populatedBill
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error creating bill',
      error: error.message
    });
  }
};

// @desc    Get daily sales summary
// @route   GET /api/bills/sales/daily
// @access  Private
exports.getDailySales = async (req, res) => {
  try {
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();

    const sales = await Bill.getDailySales(targetDate);

    res.status(200).json({
      success: true,
      data: sales
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting daily sales',
      error: error.message
    });
  }
};

// @desc    Get sales report
// @route   GET /api/bills/report/sales
// @access  Private
exports.getSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, createdBy } = req.query;

    let query = { isDeleted: false };

    // Staff can only see their own sales
    if (req.user.role === 'staff') {
      query.createdBy = req.user.id;
    } else if (createdBy) {
      query.createdBy = createdBy;
    }

    if (startDate || endDate) {
      query.billDate = {};
      if (startDate) {
        query.billDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.billDate.$lte = end;
      }
    }

    const bills = await Bill.find(query)
      .populate('createdBy', 'name')
      .sort({ billDate: -1 });

    // Group by date for chart
    const salesByDate = {};
    const paymentModeDistribution = { CASH: 0, UPI: 0, CARD: 0 };

    bills.forEach(bill => {
      const dateKey = bill.billDate.toISOString().split('T')[0];
      if (!salesByDate[dateKey]) {
        salesByDate[dateKey] = { total: 0, gst: 0, bills: 0 };
      }
      salesByDate[dateKey].total += bill.grandTotal;
      salesByDate[dateKey].gst += bill.totalGst;
      salesByDate[dateKey].bills += 1;
      paymentModeDistribution[bill.paymentMode] = (paymentModeDistribution[bill.paymentMode] || 0) + bill.grandTotal;
    });

    const summary = bills.reduce(
      (acc, bill) => {
        acc.totalSales += bill.grandTotal;
        acc.totalGst += bill.totalGst;
        acc.totalDiscount += bill.discountAmount;
        acc.totalBills += 1;
        return acc;
      },
      { totalSales: 0, totalGst: 0, totalDiscount: 0, totalBills: 0 }
    );

    res.status(200).json({
      success: true,
      data: {
        bills,
        salesByDate,
        paymentModeDistribution,
        summary
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error generating sales report',
      error: error.message
    });
  }
};

// @desc    Get monthly sales
// @route   GET /api/bills/sales/monthly
// @access  Private
exports.getMonthlySales = async (req, res) => {
  try {
    const { year, month } = req.query;
    const currentYear = parseInt(year) || new Date().getFullYear();
    const currentMonth = parseInt(month) || new Date().getMonth() + 1;

    const startDate = new Date(currentYear, currentMonth - 1, 1);
    const endDate = new Date(currentYear, currentMonth, 0, 23, 59, 59);

    let query = {
      isDeleted: false,
      billDate: { $gte: startDate, $lte: endDate }
    };

    if (req.user.role === 'staff') {
      query.createdBy = req.user.id;
    }

    const bills = await Bill.find(query);

    const summary = bills.reduce(
      (acc, bill) => {
        acc.totalSales += bill.grandTotal;
        acc.totalGst += bill.totalGst;
        acc.totalBills += 1;
        return acc;
      },
      { totalSales: 0, totalGst: 0, totalBills: 0 }
    );

    res.status(200).json({
      success: true,
      data: {
        ...summary,
        year: currentYear,
        month: currentMonth
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting monthly sales',
      error: error.message
    });
  }
};

// @desc    Get top selling medicines
// @route   GET /api/bills/top-medicines
// @access  Private
exports.getTopMedicines = async (req, res) => {
  try {
    const { startDate, endDate, limit = 10 } = req.query;

    let query = { isDeleted: false };

    if (startDate || endDate) {
      query.billDate = {};
      if (startDate) {
        query.billDate.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.billDate.$lte = end;
      }
    }

    const bills = await Bill.find(query);

    // Aggregate top medicines
    const medicineStats = {};
    bills.forEach(bill => {
      bill.items.forEach(item => {
        const key = item.medicine.toString();
        if (!medicineStats[key]) {
          medicineStats[key] = {
            medicineName: item.medicineName,
            brandName: item.brandName,
            totalQuantity: 0,
            totalAmount: 0
          };
        }
        medicineStats[key].totalQuantity += item.unitQuantity;
        medicineStats[key].totalAmount += item.total;
      });
    });

    const topMedicines = Object.entries(medicineStats)
      .map(([key, value]) => ({ ...value, _id: key }))
      .sort((a, b) => b.totalQuantity - a.totalQuantity)
      .slice(0, parseInt(limit));

    res.status(200).json({
      success: true,
      data: topMedicines
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting top medicines',
      error: error.message
    });
  }
};

// @desc    Get dashboard stats
// @route   GET /api/bills/dashboard
// @access  Private
exports.getDashboardStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Today's sales
    const todayQuery = {
      isDeleted: false,
      billDate: { $gte: today, $lt: tomorrow }
    };

    if (req.user.role === 'staff') {
      todayQuery.createdBy = req.user.id;
    }

    const todaySales = await Bill.aggregate([
      { $match: todayQuery },
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$grandTotal' },
          totalGst: { $sum: '$totalGst' },
          totalBills: { $sum: 1 }
        }
      }
    ]);

    // Monthly sales
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyQuery = {
      isDeleted: false,
      billDate: { $gte: startOfMonth }
    };

    if (req.user.role === 'staff') {
      monthlyQuery.createdBy = req.user.id;
    }

    const monthlySales = await Bill.aggregate([
      { $match: monthlyQuery },
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$grandTotal' },
          totalGst: { $sum: '$totalGst' },
          totalBills: { $sum: 1 }
        }
      }
    ]);

    // Payment mode distribution for today
    const paymentModeData = await Bill.aggregate([
      { $match: todayQuery },
      {
        $group: {
          _id: '$paymentMode',
          total: { $sum: '$grandTotal' }
        }
      }
    ]);

    // Last 7 days sales
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dayStart = new Date(date);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);

      const dayQuery = {
        isDeleted: false,
        billDate: { $gte: dayStart, $lte: dayEnd }
      };

      if (req.user.role === 'staff') {
        dayQuery.createdBy = req.user.id;
      }

      const daySales = await Bill.aggregate([
        { $match: dayQuery },
        {
          $group: {
            _id: null,
            total: { $sum: '$grandTotal' }
          }
        }
      ]);

      last7Days.push({
        date: date.toISOString().split('T')[0],
        day: date.toLocaleDateString('en-US', { weekday: 'short' }),
        sales: daySales[0]?.total || 0
      });
    }

    res.status(200).json({
      success: true,
      data: {
        today: todaySales[0] || { totalSales: 0, totalGst: 0, totalBills: 0 },
        monthly: monthlySales[0] || { totalSales: 0, totalGst: 0, totalBills: 0 },
        paymentModeData,
        last7Days
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting dashboard stats',
      error: error.message
    });
  }
};
