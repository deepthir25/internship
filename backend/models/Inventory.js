const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true
  },
  batchNumber: {
    type: String,
    required: true
  },
  expiryDate: {
    type: Date,
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 0,
    default: 0
  },
  freeQuantity: {
    type: Number,
    default: 0,
    min: 0
  },
  purchasePrice: {
    type: Number,
    required: true,
    min: 0
  },
  sellingPrice: {
    type: Number,
    required: true,
    min: 0
  },
  gstPercent: {
    type: Number,
    required: true,
    min: 0
  },
  purchase: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Purchase'
  },
  status: {
    type: String,
    enum: ['ACTIVE', 'EXHAUSTED', 'EXPIRED'],
    default: 'ACTIVE'
  },
  isDeleted: {
    type: Boolean,
    default: false,
    select: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Compound index for efficient queries
inventorySchema.index({ medicine: 1, batchNumber: 1, expiryDate: 1 });
inventorySchema.index({ status: 1, expiryDate: 1 });

// Pre-save middleware
inventorySchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  
  // Auto-update status based on quantity and expiry
  if (this.quantity <= 0) {
    this.status = 'EXHAUSTED';
  } else if (this.expiryDate < new Date()) {
    this.status = 'EXPIRED';
  } else {
    this.status = 'ACTIVE';
  }
  
  next();
});

// Virtual for checking expiry
inventorySchema.virtual('isExpired').get(function () {
  return this.expiryDate < new Date();
});

// Virtual for checking low stock
inventorySchema.virtual('isLowStock').get(function () {
  return this.quantity <= 10; // Default low stock threshold
});

// Virtual for days until expiry
inventorySchema.virtual('daysUntilExpiry').get(function () {
  const today = new Date();
  const expiry = new Date(this.expiryDate);
  const diffTime = expiry - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
});

// Static method to get FIFO stock for a medicine
inventorySchema.statics.getFIFOStock = async function (medicineId, quantityNeeded) {
  const availableStock = await this.find({
    medicine: medicineId,
    quantity: { $gt: 0 },
    expiryDate: { $gt: new Date() },
    status: 'ACTIVE',
    isDeleted: false
  }).sort({ expiryDate: 1 }); // FIFO - earliest expiry first

  return availableStock;
};

// Static method to get total stock for a medicine
inventorySchema.statics.getTotalStock = async function (medicineId) {
  const result = await this.aggregate([
    {
      $match: {
        medicine: new mongoose.Types.ObjectId(medicineId),
        status: 'ACTIVE',
        isDeleted: false
      }
    },
    {
      $group: {
        _id: '$medicine',
        totalQuantity: { $sum: '$quantity' }
      }
    }
  ]);

  return result.length > 0 ? result[0].totalQuantity : 0;
};

// Ensure virtuals are included in JSON
inventorySchema.set('toJSON', { virtuals: true });
inventorySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Inventory', inventorySchema);
