const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema({
  medicineName: {
    type: String,
    required: [true, 'Please provide medicine name'],
    trim: true,
    uppercase: true
  },
  brandName: {
    type: String,
    required: [true, 'Please provide brand name'],
    trim: true,
    uppercase: true
  },
  strength: {
    type: String,
    required: [true, 'Please provide strength'],
    trim: true
  },
  packSize: {
    type: String,
    required: [true, 'Please provide pack size'],
    trim: true
  },
  manufacturer: {
    type: String,
    required: [true, 'Please provide manufacturer name'],
    trim: true
  },
  barcode: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },
  gstPercent: {
    type: Number,
    required: [true, 'Please provide GST percentage'],
    min: 0,
    max: 28,
    default: 12
  },
  purchasePrice: {
    type: Number,
    required: [true, 'Please provide purchase price'],
    min: 0
  },
  sellingPrice: {
    type: Number,
    required: [true, 'Please provide selling price'],
    min: 0
  },
  reorderLevel: {
    type: Number,
    required: [true, 'Please provide reorder level'],
    min: 0,
    default: 10
  },
  // NOTE: Stock/quantity is managed via Inventory model, not here
  // This model stores only product definition (master data)
  status: {
    type: String,
    enum: ['ACTIVE', 'INACTIVE'],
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

// Index for search
medicineSchema.index({ medicineName: 'text', brandName: 'text', barcode: 'text' });

// Pre-save middleware to update timestamp
medicineSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

// Virtual for checking expiry
medicineSchema.virtual('isExpired').get(function () {
  return this.expiryDate < new Date();
});

// Virtual for checking low stock
medicineSchema.virtual('isLowStock').get(function () {
  return this.quantity <= this.reorderLevel;
});

// Virtual for days until expiry
medicineSchema.virtual('daysUntilExpiry').get(function () {
  const today = new Date();
  const expiry = new Date(this.expiryDate);
  const diffTime = expiry - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
});

// Ensure virtuals are included in JSON
medicineSchema.set('toJSON', { virtuals: true });
medicineSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Medicine', medicineSchema);
