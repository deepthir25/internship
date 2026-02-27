const Medicine = require('../models/Medicine');
const Inventory = require('../models/Inventory');

// @desc    Get all medicines with stock info
// @route   GET /api/medicines
// @access  Private
exports.getMedicines = async (req, res) => {
  try {
    const { search, brand, status, page = 1, limit = 20 } = req.query;

    let query = { isDeleted: false };

    // Search functionality
    if (search) {
      query.$or = [
        { medicineName: { $regex: search, $options: 'i' } },
        { brandName: { $regex: search, $options: 'i' } },
        { barcode: { $regex: search, $options: 'i' } }
      ];
    }

    if (brand) {
      query.brandName = { $regex: brand, $options: 'i' };
    }

    if (status) {
      query.status = status;
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const medicines = await Medicine.find(query)
      .sort({ medicineName: 1 })
      .skip(skip)
      .limit(limitNum);

    const total = await Medicine.countDocuments(query);

    // Get stock info from Inventory for each medicine
    const medicineIds = medicines.map(m => m._id);
    const inventoryStats = await Inventory.aggregate([
      { $match: { medicine: { $in: medicineIds }, isDeleted: false } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' },
          earliestExpiry: { $min: '$expiryDate' },
          latestExpiry: { $max: '$expiryDate' }
        }
      }
    ]);

    // Create a map for quick lookup
    const inventoryMap = {};
    inventoryStats.forEach(stat => {
      inventoryMap[stat._id.toString()] = {
        quantity: stat.totalQuantity,
        earliestExpiry: stat.earliestExpiry,
        latestExpiry: stat.latestExpiry
      };
    });

    // Add stock info to medicines
    const medicinesWithStock = medicines.map(med => {
      const stock = inventoryMap[med._id.toString()] || { quantity: 0, earliestExpiry: null, latestExpiry: null };
      return {
        ...med.toObject(),
        quantity: stock.quantity,
        expiryDate: stock.earliestExpiry,
        latestExpiry: stock.latestExpiry
      };
    });

    res.status(200).json({
      success: true,
      count: medicinesWithStock.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: medicinesWithStock
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting medicines',
      error: error.message
    });
  }
};

// @desc    Get single medicine with stock
// @route   GET /api/medicines/:id
// @access  Private
exports.getMedicine = async (req, res) => {
  try {
    const medicine = await Medicine.findOne({
      _id: req.params.id,
      isDeleted: false
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      });
    }

    // Get stock from Inventory
    const inventoryStats = await Inventory.aggregate([
      { $match: { medicine: medicine._id, isDeleted: false } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' },
          batches: {
            $push: {
              batchNumber: '$batchNumber',
              expiryDate: '$expiryDate',
              quantity: '$quantity',
              status: '$status'
            }
          }
        }
      }
    ]);

    const stockInfo = inventoryStats[0] || { totalQuantity: 0, batches: [] };

    res.status(200).json({
      success: true,
      data: {
        ...medicine.toObject(),
        quantity: stockInfo.totalQuantity,
        batches: stockInfo.batches
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting medicine',
      error: error.message
    });
  }
};

// @desc    Search medicines (for billing autocomplete)
// @route   GET /api/medicines/search
// @access  Private
exports.searchMedicines = async (req, res) => {
  try {
    const { q, limit = 10 } = req.query;

    if (!q || q.length < 2) {
      return res.status(200).json({
        success: true,
        data: []
      });
    }

    // First find medicines that match the search
    const medicines = await Medicine.find({
      isDeleted: false,
      status: 'ACTIVE',
      $or: [
        { medicineName: { $regex: q, $options: 'i' } },
        { brandName: { $regex: q, $options: 'i' } },
        { barcode: { $regex: q, $options: 'i' } }
      ]
    })
      .select('medicineName brandName strength packSize sellingPrice barcode gstPercent')
      .sort({ medicineName: 1 })
      .limit(parseInt(limit) * 2); // Get more to filter by stock

    if (medicines.length === 0) {
      return res.status(200).json({
        success: true,
        data: []
      });
    }

    // Get stock info from Inventory
    const medicineIds = medicines.map(m => m._id);
    const inventoryStats = await Inventory.aggregate([
      {
        $match: {
          medicine: { $in: medicineIds },
          quantity: { $gt: 0 },
          expiryDate: { $gt: new Date() },
          status: 'ACTIVE',
          isDeleted: false
        }
      },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' },
          earliestExpiry: { $min: '$expiryDate' }
        }
      }
    ]);

    const inventoryMap = {};
    inventoryStats.forEach(stat => {
      inventoryMap[stat._id.toString()] = {
        quantity: stat.totalQuantity,
        expiryDate: stat.earliestExpiry
      };
    });

    // Filter medicines that have stock and add stock info
    const medicinesWithStock = medicines
      .map(med => {
        const stock = inventoryMap[med._id.toString()];
        return {
          ...med.toObject(),
          quantity: stock?.quantity || 0,
          expiryDate: stock?.expiryDate || null
        };
      })
      .filter(med => med.quantity > 0)
      .slice(0, parseInt(limit));

    res.status(200).json({
      success: true,
      data: medicinesWithStock
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error searching medicines',
      error: error.message
    });
  }
};

// @desc    Get medicine by barcode
// @route   GET /api/medicines/barcode/:barcode
// @access  Private
exports.getMedicineByBarcode = async (req, res) => {
  try {
    const medicine = await Medicine.findOne({
      barcode: req.params.barcode,
      isDeleted: false,
      status: 'ACTIVE'
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found with this barcode'
      });
    }

    // Get stock from Inventory
    const inventoryStats = await Inventory.aggregate([
      {
        $match: {
          medicine: medicine._id,
          quantity: { $gt: 0 },
          expiryDate: { $gt: new Date() },
          status: 'ACTIVE',
          isDeleted: false
        }
      },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' },
          earliestExpiry: { $min: '$expiryDate' }
        }
      }
    ]);

    const stockInfo = inventoryStats[0] || { totalQuantity: 0, earliestExpiry: null };

    // Check if expired
    if (stockInfo.earliestExpiry && stockInfo.earliestExpiry < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'This medicine has expired',
        data: {
          ...medicine.toObject(),
          quantity: stockInfo.totalQuantity,
          expiryDate: stockInfo.earliestExpiry
        }
      });
    }

    res.status(200).json({
      success: true,
      data: {
        ...medicine.toObject(),
        quantity: stockInfo.totalQuantity,
        expiryDate: stockInfo.earliestExpiry
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting medicine',
      error: error.message
    });
  }
};

// @desc    Add new medicine (Product Master - no stock)
// @route   POST /api/medicines
// @access  Private/Admin
exports.addMedicine = async (req, res) => {
  try {
    const {
      medicineName,
      brandName,
      strength,
      packSize,
      manufacturer,
      barcode,
      gstPercent,
      purchasePrice,
      sellingPrice,
      reorderLevel,
      status
    } = req.body;

    // Check for duplicate barcode
    if (barcode) {
      const existingBarcode = await Medicine.findOne({
        barcode,
        isDeleted: false
      });

      if (existingBarcode) {
        return res.status(400).json({
          success: false,
          message: 'Medicine with this barcode already exists'
        });
      }
    }

    // NOTE: quantity, batchNumber, expiryDate are NOT stored here
    // Stock is added via Purchase module -> Inventory
    const medicine = await Medicine.create({
      medicineName,
      brandName,
      strength,
      packSize,
      manufacturer,
      barcode,
      gstPercent,
      purchasePrice,
      sellingPrice,
      reorderLevel: reorderLevel || 10,
      status: status || 'ACTIVE'
    });

    res.status(201).json({
      success: true,
      data: medicine
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error adding medicine',
      error: error.message
    });
  }
};

// @desc    Update medicine (Product Master only)
// @route   PUT /api/medicines/:id
// @access  Private/Admin
exports.updateMedicine = async (req, res) => {
  try {
    const {
      medicineName,
      brandName,
      strength,
      packSize,
      manufacturer,
      barcode,
      gstPercent,
      purchasePrice,
      sellingPrice,
      reorderLevel,
      status
    } = req.body;

    let medicine = await Medicine.findOne({
      _id: req.params.id,
      isDeleted: false
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      });
    }

    // Check for duplicate barcode (excluding current medicine)
    if (barcode && barcode !== medicine.barcode) {
      const existingBarcode = await Medicine.findOne({
        barcode,
        isDeleted: false,
        _id: { $ne: req.params.id }
      });

      if (existingBarcode) {
        return res.status(400).json({
          success: false,
          message: 'Medicine with this barcode already exists'
        });
      }
    }

    // Update only product definition fields (NOT quantity, batchNumber, expiryDate)
    medicine.medicineName = medicineName || medicine.medicineName;
    medicine.brandName = brandName || medicine.brandName;
    medicine.strength = strength || medicine.strength;
    medicine.packSize = packSize || medicine.packSize;
    medicine.manufacturer = manufacturer || medicine.manufacturer;
    medicine.barcode = barcode || medicine.barcode;
    medicine.gstPercent = gstPercent || medicine.gstPercent;
    medicine.purchasePrice = purchasePrice || medicine.purchasePrice;
    medicine.sellingPrice = sellingPrice || medicine.sellingPrice;
    medicine.reorderLevel = reorderLevel || medicine.reorderLevel;
    medicine.status = status || medicine.status;

    await medicine.save();

    // Get current stock from Inventory
    const inventoryStats = await Inventory.aggregate([
      { $match: { medicine: medicine._id, isDeleted: false } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' }
        }
      }
    ]);

    const stockInfo = inventoryStats[0] || { totalQuantity: 0 };

    res.status(200).json({
      success: true,
      data: {
        ...medicine.toObject(),
        quantity: stockInfo.totalQuantity
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error updating medicine',
      error: error.message
    });
  }
};

// @desc    Delete medicine (soft delete)
// @route   DELETE /api/medicines/:id
// @access  Private/Admin
exports.deleteMedicine = async (req, res) => {
  try {
    const medicine = await Medicine.findOne({
      _id: req.params.id,
      isDeleted: false
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: 'Medicine not found'
      });
    }

    // Check if medicine has stock in Inventory
    const inventoryStats = await Inventory.aggregate([
      { $match: { medicine: medicine._id, isDeleted: false } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' }
        }
      }
    ]);

    const totalStock = inventoryStats[0]?.totalQuantity || 0;

    if (totalStock > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete medicine with existing stock. Please reduce stock first.'
      });
    }

    medicine.isDeleted = true;
    medicine.barcode = `deleted_${Date.now()}_${medicine.barcode || ''}`;
    await medicine.save();

    res.status(200).json({
      success: true,
      message: 'Medicine deleted successfully'
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error deleting medicine',
      error: error.message
    });
  }
};

// @desc    Get low stock medicines
// @route   GET /api/medicines/alerts/low-stock
// @access  Private
exports.getLowStockMedicines = async (req, res) => {
  try {
    // Aggregate to get total stock per medicine
    const inventoryStats = await Inventory.aggregate([
      { $match: { isDeleted: false, status: 'ACTIVE' } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' }
        }
      }
    ]);

    // Create map of medicine ID to quantity
    const stockMap = {};
    inventoryStats.forEach(stat => {
      stockMap[stat._id.toString()] = stat.totalQuantity;
    });

    // Get all active medicines
    const medicines = await Medicine.find({
      isDeleted: false,
      status: 'ACTIVE'
    });

    // Filter medicines where stock <= reorderLevel
    const lowStockMedicines = medicines
      .filter(med => {
        const quantity = stockMap[med._id.toString()] || 0;
        return quantity <= med.reorderLevel;
      })
      .map(med => ({
        ...med.toObject(),
        quantity: stockMap[med._id.toString()] || 0
      }))
      .sort((a, b) => a.quantity - b.quantity);

    res.status(200).json({
      success: true,
      count: lowStockMedicines.length,
      data: lowStockMedicines
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting low stock medicines',
      error: error.message
    });
  }
};

// @desc    Get expiring medicines (within 30 days)
// @route   GET /api/medicines/alerts/expiring
// @access  Private
exports.getExpiringMedicines = async (req, res) => {
  try {
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

    // Get inventory items expiring within 30 days
    const expiringInventory = await Inventory.find({
      isDeleted: false,
      status: 'ACTIVE',
      expiryDate: { $lte: thirtyDaysFromNow, $gt: new Date() },
      quantity: { $gt: 0 }
    })
    .populate('medicine', 'medicineName brandName strength packSize reorderLevel')
    .sort({ expiryDate: 1 });

    res.status(200).json({
      success: true,
      count: expiringInventory.length,
      data: expiringInventory
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting expiring medicines',
      error: error.message
    });
  }
};

// @desc    Get inventory report
// @route   GET /api/medicines/report/inventory
// @access  Private/Admin
exports.getInventoryReport = async (req, res) => {
  try {
    const medicines = await Medicine.find({ isDeleted: false })
      .sort({ medicineName: 1 });

    // Get all inventory data
    const inventoryStats = await Inventory.aggregate([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: '$medicine',
          totalQuantity: { $sum: '$quantity' },
          totalValue: { $sum: { $multiply: ['$quantity', '$purchasePrice'] } },
          earliestExpiry: { $min: '$expiryDate' },
          latestExpiry: { $max: '$expiryDate' },
          batchCount: { $sum: 1 }
        }
      }
    ]);

    const inventoryMap = {};
    inventoryStats.forEach(stat => {
      inventoryMap[stat._id.toString()] = {
        quantity: stat.totalQuantity,
        totalValue: stat.totalValue || 0,
        earliestExpiry: stat.earliestExpiry,
        latestExpiry: stat.latestExpiry,
        batchCount: stat.batchCount
      };
    });

    // Calculate totals
    let totalStockValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;
    let expiredCount = 0;
    let expiringCount = 0;

    const medicinesWithStock = medicines.map(med => {
      const inv = inventoryMap[med._id.toString()] || { quantity: 0, totalValue: 0, earliestExpiry: null, latestExpiry: null, batchCount: 0 };
      const stockValue = inv.quantity * med.purchasePrice;
      const retailValue = inv.quantity * med.sellingPrice;
      
      totalStockValue += stockValue;
      totalRetailValue += retailValue;
      
      if (inv.quantity > 0 && inv.quantity <= med.reorderLevel) lowStockCount++;
      if (inv.earliestExpiry && inv.earliestExpiry < new Date()) expiredCount++;
      
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      if (inv.earliestExpiry && inv.earliestExpiry <= thirtyDaysFromNow && inv.earliestExpiry > new Date()) expiringCount++;

      return {
        ...med.toObject(),
        quantity: inv.quantity,
        stockValue,
        retailValue,
        expiryDate: inv.earliestExpiry,
        latestExpiry: inv.latestExpiry,
        batchCount: inv.batchCount
      };
    });

    res.status(200).json({
      success: true,
      data: {
        medicines: medicinesWithStock,
        summary: {
          totalMedicines: medicines.length,
          totalStockValue,
          totalRetailValue,
          lowStockCount,
          expiredCount,
          expiringCount
        }
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error generating inventory report',
      error: error.message
    });
  }
};

// @desc    Get medicine brands (for filter)
// @route   GET /api/medicines/brands
// @access  Private
exports.getBrands = async (req, res) => {
  try {
    const brands = await Medicine.distinct('brandName', { isDeleted: false });

    res.status(200).json({
      success: true,
      data: brands
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: 'Error getting brands',
      error: error.message
    });
  }
};
