import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Plus, 
  Trash2, 
  Save, 
  Printer, 
  X,
  User,
  Phone,
  ShoppingCart,
  CreditCard,
  Banknote,
  Smartphone
} from 'lucide-react';
import api from '../services/api';

export default function Billing() {
  const [medicines, setMedicines] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  
  const [customerDetails, setCustomerDetails] = useState({
    name: '',
    phone: ''
  });
  
  const [billItems, setBillItems] = useState([]);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [amountPaid, setAmountPaid] = useState(0);
  const [discountPercent, setDiscountPercent] = useState(0);
  
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Fetch all medicines on mount
  useEffect(() => {
    fetchMedicines();
  }, []);

  const fetchMedicines = async () => {
    try {
      const response = await api.get('/medicines');
      setMedicines(response.data.data || []);
    } catch (error) {
      console.error('Error fetching medicines:', error);
    }
  };

  // Search medicines
  useEffect(() => {
    if (searchTerm.trim()) {
      const results = medicines.filter(med => 
        med.medicineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        med.brandName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        med.barcode?.includes(searchTerm)
      ).slice(0, 10);
      setSearchResults(results);
      setShowSearchResults(true);
    } else {
      setSearchResults([]);
      setShowSearchResults(false);
    }
  }, [searchTerm, medicines]);

  const addToBill = (medicine) => {
    // Check if already in bill
    const existingItem = billItems.find(item => item.medicine._id === medicine._id);
    if (existingItem) {
      updateQuantity(existingItem.medicine._id, existingItem.quantity + 1);
    } else {
      const newItem = {
        medicine: medicine,
        medicineName: medicine.medicineName,
        brandName: medicine.brandName,
        batchNumber: medicine.batchNumber || 'N/A',
        expiryDate: medicine.expiryDate,
        quantity: 1,
        looseQuantity: 0,
        packQuantity: 1,
        unitQuantity: 1,
        rate: medicine.sellingPrice,
        gstPercent: medicine.gstPercent,
        gstAmount: (medicine.sellingPrice * medicine.gstPercent) / 100,
        discountPercent: 0,
        discountAmount: 0,
        total: medicine.sellingPrice + (medicine.sellingPrice * medicine.gstPercent) / 100
      };
      setBillItems([...billItems, newItem]);
    }
    setSearchTerm('');
    setShowSearchResults(false);
  };

  const updateQuantity = (medicineId, newQuantity) => {
    if (newQuantity < 1) return;
    
    setBillItems(billItems.map(item => {
      if (item.medicine._id === medicineId) {
        const baseAmount = item.rate * newQuantity;
        const gstAmount = (baseAmount * item.gstPercent) / 100;
        const discountAmount = (baseAmount * item.discountPercent) / 100;
        const total = baseAmount + gstAmount - discountAmount;
        
        return {
          ...item,
          quantity: newQuantity,
          packQuantity: newQuantity,
          unitQuantity: newQuantity,
          gstAmount,
          discountAmount,
          total
        };
      }
      return item;
    }));
  };

  const updateDiscount = (medicineId, newDiscount) => {
    setBillItems(billItems.map(item => {
      if (item.medicine._id === medicineId) {
        const baseAmount = item.rate * item.quantity;
        const gstAmount = (baseAmount * item.gstPercent) / 100;
        const discountAmount = (baseAmount * newDiscount) / 100;
        const total = baseAmount + gstAmount - discountAmount;
        
        return {
          ...item,
          discountPercent: newDiscount,
          discountAmount,
          total
        };
      }
      return item;
    }));
  };

  const removeItem = (medicineId) => {
    setBillItems(billItems.filter(item => item.medicine._id !== medicineId));
  };

  const calculateTotals = () => {
    const subtotal = billItems.reduce((sum, item) => sum + (item.rate * item.quantity), 0);
    const totalGst = billItems.reduce((sum, item) => sum + item.gstAmount, 0);
    const totalDiscount = billItems.reduce((sum, item) => sum + item.discountAmount, 0);
    const discountAmount = (subtotal * discountPercent) / 100;
    const grandTotal = subtotal + totalGst - totalDiscount - discountAmount;
    
    return {
      subtotal,
      totalGst,
      totalDiscount,
      discountAmount,
      grandTotal
    };
  };

  const handleSaveBill = async () => {
    if (billItems.length === 0) {
      alert('Please add items to the bill');
      return;
    }

    try {
      setSaving(true);
      const totals = calculateTotals();
      
      const billData = {
        customerName: customerDetails.name || 'Walk-in Customer',
        customerPhone: customerDetails.phone,
        items: billItems.map(item => ({
          medicine: item.medicine._id,
          medicineName: item.medicineName,
          brandName: item.brandName,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          quantity: item.quantity,
          looseQuantity: item.looseQuantity,
          packQuantity: item.packQuantity,
          unitQuantity: item.unitQuantity,
          rate: item.rate,
          gstPercent: item.gstPercent,
          gstAmount: item.gstAmount,
          discountPercent: item.discountPercent,
          discountAmount: item.discountAmount,
          total: item.total
        })),
        subtotal: totals.subtotal,
        totalGst: totals.totalGst,
        discountPercent: discountPercent,
        discountAmount: totals.discountAmount,
        grandTotal: totals.grandTotal,
        paymentMode: paymentMode,
        amountPaid: parseFloat(amountPaid) || totals.grandTotal,
        balance: (parseFloat(amountPaid) || totals.grandTotal) - totals.grandTotal
      };

      const response = await api.post('/bills', billData);
      
      if (response.data.success) {
        alert('Bill created successfully!');
        // Reset form
        setBillItems([]);
        setCustomerDetails({ name: '', phone: '' });
        setPaymentMode('CASH');
        setAmountPaid(0);
        setDiscountPercent(0);
      }
    } catch (error) {
      console.error('Error saving bill:', error);
      alert('Error creating bill. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const totals = calculateTotals();

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Create Bill</h1>
          <p className="text-gray-600 mt-1">Generate new invoice for customer</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleSaveBill}
            disabled={saving || billItems.length === 0}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save size={20} />
            {saving ? 'Saving...' : 'Save Bill'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Medicine Search & Items */}
        <div className="lg:col-span-2 space-y-6">
          {/* Medicine Search */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
            <label className="block text-sm font-medium text-gray-700 mb-2">Search Medicine</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                placeholder="Search by name, brand, or barcode..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              
              {/* Search Results Dropdown */}
              {showSearchResults && searchResults.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                  {searchResults.map((medicine) => (
                    <button
                      key={medicine._id}
                      onClick={() => addToBill(medicine)}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-0"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-medium text-gray-900">{medicine.medicineName}</p>
                          <p className="text-sm text-gray-600">{medicine.brandName} - {medicine.strength}</p>
                          <p className="text-xs text-gray-500">Stock: {medicine.quantity} units</p>
                        </div>
                        <div className="text-right">
                          <p className="font-medium text-blue-600">₹{medicine.sellingPrice}</p>
                          <p className="text-xs text-gray-500">GST: {medicine.gstPercent}%</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bill Items Table */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <ShoppingCart size={20} />
                Bill Items ({billItems.length})
              </h2>
            </div>
            
            {billItems.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <ShoppingCart size={48} className="mx-auto mb-4 text-gray-300" />
                <p>No items added yet. Search and add medicines to the bill.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Medicine</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Qty</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Rate</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">GST</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Disc%</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {billItems.map((item) => (
                      <tr key={item.medicine._id}>
                        <td className="px-4 py-3">
                          <div>
                            <p className="font-medium text-gray-900">{item.medicineName}</p>
                            <p className="text-sm text-gray-600">{item.brandName}</p>
                            <p className="text-xs text-gray-500">Batch: {item.batchNumber}</p>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => updateQuantity(item.medicine._id, item.quantity - 1)}
                              className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="w-12 text-center font-medium">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.medicine._id, item.quantity + 1)}
                              className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">₹{item.rate}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-600">
                          {item.gstPercent}%<br/>
                          <span className="text-xs">₹{item.gstAmount.toFixed(2)}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={item.discountPercent}
                            onChange={(e) => updateDiscount(item.medicine._id, parseFloat(e.target.value) || 0)}
                            className="w-16 px-2 py-1 text-right border border-gray-300 rounded text-sm"
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-gray-900">₹{item.total.toFixed(2)}</td>
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => removeItem(item.medicine._id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Customer & Payment */}
        <div className="space-y-6">
          {/* Customer Details */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <User size={20} />
              Customer Details
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Customer Name</label>
                <input
                  type="text"
                  placeholder="Enter customer name"
                  value={customerDetails.name}
                  onChange={(e) => setCustomerDetails({...customerDetails, name: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                  <input
                    type="tel"
                    placeholder="Enter phone number"
                    value={customerDetails.phone}
                    onChange={(e) => setCustomerDetails({...customerDetails, phone: e.target.value})}
                    className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Payment Details */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <CreditCard size={20} />
              Payment Details
            </h2>
            
            {/* Payment Mode */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Payment Mode</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => setPaymentMode('CASH')}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors ${
                    paymentMode === 'CASH' 
                      ? 'border-blue-500 bg-blue-50 text-blue-700' 
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <Banknote size={24} />
                  <span className="text-xs font-medium">Cash</span>
                </button>
                <button
                  onClick={() => setPaymentMode('UPI')}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors ${
                    paymentMode === 'UPI' 
                      ? 'border-blue-500 bg-blue-50 text-blue-700' 
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <Smartphone size={24} />
                  <span className="text-xs font-medium">UPI</span>
                </button>
                <button
                  onClick={() => setPaymentMode('CARD')}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors ${
                    paymentMode === 'CARD' 
                      ? 'border-blue-500 bg-blue-50 text-blue-700' 
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <CreditCard size={24} />
                  <span className="text-xs font-medium">Card</span>
                </button>
              </div>
            </div>

            {/* Amount Paid */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount Paid</label>
              <input
                type="number"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Bill Discount */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Bill Discount (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>

          {/* Bill Summary */}
          <div className="bg-gray-900 text-white p-4 rounded-lg shadow-lg">
            <h2 className="text-lg font-semibold mb-4">Bill Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Subtotal:</span>
                <span>{formatCurrency(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Total GST:</span>
                <span>{formatCurrency(totals.totalGst)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Item Discount:</span>
                <span className="text-green-400">-{formatCurrency(totals.totalDiscount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Bill Discount:</span>
                <span className="text-green-400">-{formatCurrency(totals.discountAmount)}</span>
              </div>
              <div className="border-t border-gray-700 pt-2 mt-2">
                <div className="flex justify-between text-lg font-bold">
                  <span>Grand Total:</span>
                  <span className="text-green-400">{formatCurrency(totals.grandTotal)}</span>
                </div>
              </div>
              <div className="flex justify-between pt-2">
                <span className="text-gray-400">Amount Paid:</span>
                <span>{formatCurrency(parseFloat(amountPaid) || totals.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Balance:</span>
                <span className={((parseFloat(amountPaid) || totals.grandTotal) - totals.grandTotal) >= 0 ? 'text-green-400' : 'text-red-400'}>
                  {formatCurrency((parseFloat(amountPaid) || totals.grandTotal) - totals.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
