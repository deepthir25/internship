import React, { useState, useEffect } from 'react';
import { Search, Plus, Eye, Trash2, X, ChevronLeft, ChevronRight, Calendar, DollarSign, Package, ChevronDown, ChevronUp } from 'lucide-react';
import api from '../services/api';

export default function Purchases() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [expandedPurchase, setExpandedPurchase] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [notes, setNotes] = useState('');
  const [purchaseItems, setPurchaseItems] = useState([]);
  const [medicineSearch, setMedicineSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  useEffect(() => {
    fetchPurchases();
    fetchSuppliers();
    fetchMedicines();
  }, [currentPage, searchTerm]);

  useEffect(() => {
    if (medicineSearch.trim()) {
      const results = medicines.filter(med => 
        med.medicineName.toLowerCase().includes(medicineSearch.toLowerCase()) ||
        med.brandName.toLowerCase().includes(medicineSearch.toLowerCase())
      ).slice(0, 10);
      setSearchResults(results);
      setShowSearchResults(true);
    } else {
      setSearchResults([]);
      setShowSearchResults(false);
    }
  }, [medicineSearch, medicines]);

  const fetchPurchases = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/purchases?page=${currentPage}&limit=10&search=${searchTerm}`);
      setPurchases(response.data.data || []);
      setTotalPages(response.data.pagination?.pages || 1);
    } catch (error) {
      console.error('Error fetching purchases:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const response = await api.get('/suppliers');
      setSuppliers(response.data.data || []);
    } catch (error) {
      console.error('Error fetching suppliers:', error);
    }
  };

  const fetchMedicines = async () => {
    try {
      const response = await api.get('/medicines');
      setMedicines(response.data.data || []);
    } catch (error) {
      console.error('Error fetching medicines:', error);
    }
  };

  const addMedicineToPurchase = (medicine) => {
    const newItem = {
      medicineId: medicine._id,
      medicineName: medicine.medicineName,
      brandName: medicine.brandName,
      batchNumber: '',
      expiryDate: '',
      quantity: 1,
      freeQuantity: 0,
      purchasePrice: medicine.purchasePrice || 0,
      sellingPrice: medicine.sellingPrice || 0,
      gstPercent: medicine.gstPercent || 12,
      gstAmount: 0,
      total: 0
    };
    calculateItemTotals(newItem);
    setPurchaseItems([...purchaseItems, newItem]);
    setMedicineSearch('');
    setShowSearchResults(false);
  };

  const updateItemField = (index, field, value) => {
    const updatedItems = [...purchaseItems];
    updatedItems[index] = { ...updatedItems[index], [field]: value };
    if (['quantity', 'purchasePrice', 'gstPercent'].includes(field)) {
      calculateItemTotals(updatedItems[index]);
    }
    setPurchaseItems(updatedItems);
  };

  const calculateItemTotals = (item) => {
    const baseAmount = item.purchasePrice * item.quantity;
    item.gstAmount = (baseAmount * item.gstPercent) / 100;
    item.total = baseAmount + item.gstAmount;
    return item;
  };

  const removeItem = (index) => {
    setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
  };

  const calculateTotals = () => {
    const subtotal = purchaseItems.reduce((sum, item) => sum + (item.purchasePrice * item.quantity), 0);
    const totalGst = purchaseItems.reduce((sum, item) => sum + item.gstAmount, 0);
    const discountAmount = (subtotal * discountPercent) / 100;
    const grandTotal = subtotal + totalGst - discountAmount;
    return { subtotal, totalGst, discountAmount, grandTotal };
  };

  const handleSavePurchase = async () => {
    if (!selectedSupplier) {
      alert('Please select a supplier');
      return;
    }
    if (purchaseItems.length === 0) {
      alert('Please add at least one medicine');
      return;
    }
    for (let i = 0; i < purchaseItems.length; i++) {
      const item = purchaseItems[i];
      if (!item.batchNumber || !item.expiryDate || item.quantity <= 0) {
        alert(`Please fill in all required fields for item ${i + 1}`);
        return;
      }
    }

    try {
      setSaving(true);
      const totals = calculateTotals();
      const purchaseData = {
        supplier: selectedSupplier,
        purchaseDate: purchaseDate,
        items: purchaseItems.map(item => ({
          medicine: item.medicineId,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          quantity: parseInt(item.quantity),
          freeQuantity: parseInt(item.freeQuantity) || 0,
          purchasePrice: parseFloat(item.purchasePrice),
          sellingPrice: parseFloat(item.sellingPrice),
          gstPercent: parseFloat(item.gstPercent),
          gstAmount: item.gstAmount,
          total: item.total
        })),
        subtotal: totals.subtotal,
        totalGst: totals.totalGst,
        discountPercent: parseFloat(discountPercent),
        discountAmount: totals.discountAmount,
        grandTotal: totals.grandTotal,
        paymentMode: paymentMode,
        notes: notes
      };

      const response = await api.post('/purchases', purchaseData);
      if (response.data.success) {
        alert('Purchase created successfully!');
        setShowAddModal(false);
        resetForm();
        fetchPurchases();
      }
    } catch (error) {
      console.error('Error saving purchase:', error);
      alert('Error creating purchase. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setSelectedSupplier('');
    setPurchaseDate(new Date().toISOString().split('T')[0]);
    setPaymentMode('CASH');
    setDiscountPercent(0);
    setNotes('');
    setPurchaseItems([]);
    setMedicineSearch('');
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/purchases/${id}`);
      setDeleteConfirm(null);
      fetchPurchases();
    } catch (error) {
      console.error('Error deleting purchase:', error);
      alert('Error deleting purchase. Please try again.');
    }
  };

  const toggleExpand = (purchaseId) => {
    setExpandedPurchase(expandedPurchase === purchaseId ? null : purchaseId);
  };

  const getPaymentModeColor = (mode) => {
    switch (mode) {
      case 'CASH': return 'bg-green-100 text-green-800';
      case 'UPI': return 'bg-blue-100 text-blue-800';
      case 'CARD': return 'bg-purple-100 text-purple-800';
      case 'CREDIT': return 'bg-orange-100 text-orange-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const calculateTotalItems = (items) => {
    return items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
  };

  const totals = calculateTotals();

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Purchases</h1>
          <p className="text-gray-600 mt-1">Track and manage medicine purchases</p>
        </div>
        <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
          <Plus size={20} />
          New Purchase
        </button>
      </div>

      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search by invoice number or supplier..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Package className="text-blue-600" size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Purchases</p>
              <p className="text-2xl font-bold text-gray-900">{purchases.length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="text-green-600" size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-600">Total Amount</p>
              <p className="text-2xl font-bold text-gray-900">₹{purchases.reduce((sum, p) => sum + (p.grandTotal || 0), 0).toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-100 rounded-lg">
              <Package className="text-orange-600" size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-600">Credit Purchases</p>
              <p className="text-2xl font-bold text-gray-900">{purchases.filter(p => p.paymentMode === 'CREDIT').length}</p>
            </div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-100 rounded-lg">
              <Calendar className="text-purple-600" size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-600">This Month</p>
              <p className="text-2xl font-bold text-gray-900">
                {purchases.filter(p => {
                  const date = new Date(p.purchaseDate);
                  const now = new Date();
                  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
                }).length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading purchases...</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase"></th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Supplier</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Items</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Payment</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {purchases.map((purchase) => (
                    <React.Fragment key={purchase._id}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-4">
                          <button onClick={() => toggleExpand(purchase._id)} className="p-1 hover:bg-gray-200 rounded">
                            {expandedPurchase === purchase._id ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                          </button>
                        </td>
                        <td className="px-4 py-4 font-medium text-gray-900">{purchase.invoiceNumber}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{purchase.supplier?.supplierName}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{new Date(purchase.purchaseDate).toLocaleDateString()}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{calculateTotalItems(purchase.items)} items</td>
                        <td className="px-4 py-4 text-sm font-medium text-gray-900">₹{purchase.grandTotal?.toLocaleString()}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getPaymentModeColor(purchase.paymentMode)}`}>
                            {purchase.paymentMode}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <button onClick={() => toggleExpand(purchase._id)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg">
                              <Eye size={18} />
                            </button>
                            <button onClick={() => setDeleteConfirm(purchase)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg">
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedPurchase === purchase._id && (
                        <tr>
                          <td colSpan="8" className="px-4 py-4 bg-gray-50">
                            <div className="border rounded-lg overflow-hidden">
                              <table className="w-full">
                                <thead className="bg-gray-100">
                                  <tr>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Medicine</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Batch</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Expiry</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Qty</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Price</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">GST</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-600">Total</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 bg-white">
                                  {purchase.items?.map((item, index) => (
                                    <tr key={index}>
                                      <td className="px-4 py-2 text-sm text-gray-900">{item.medicine?.medicineName}</td>
                                      <td className="px-4 py-2 text-sm text-gray-500">{item.batchNumber}</td>
                                      <td className="px-4 py-2 text-sm text-gray-500">{new Date(item.expiryDate).toLocaleDateString()}</td>
                                      <td className="px-4 py-2 text-sm text-gray-900">{item.quantity}</td>
                                      <td className="px-4 py-2 text-sm text-gray-900">₹{item.purchasePrice?.toFixed(2)}</td>
                                      <td className="px-4 py-2 text-sm text-gray-500">{item.gstPercent}%</td>
                                      <td className="px-4 py-2 text-sm font-medium text-gray-900">₹{item.total?.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-500">Showing {purchases.length} results</div>
              <div className="flex items-center gap-2">
                <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-2 rounded-lg border border-gray-300 disabled:opacity-50">
                  <ChevronLeft size={20} />
                </button>
                <span className="text-sm text-gray-600">Page {currentPage} of {totalPages}</span>
                <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-2 rounded-lg border border-gray-300 disabled:opacity-50">
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add Purchase Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[95vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-900">New Purchase Order</h2>
              <button onClick={() => setShowAddModal(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X size={24} />
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label>
                  <select value={selectedSupplier} onChange={(e) => setSelectedSupplier(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" required>
                    <option value="">Select Supplier</option>
                    {suppliers.map(s => (<option key={s._id} value={s._id}>{s.supplierName}</option>))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Purchase Date *</label>
                  <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Mode *</label>
                  <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                    <option value="CREDIT">Credit</option>
                  </select>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Add Medicines</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                  <input type="text" placeholder="Search medicines..." value={medicineSearch} onChange={(e) => setMedicineSearch(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                  {showSearchResults && searchResults.length > 0 && (
                    <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-auto">
                      {searchResults.map((medicine) => (
                        <button key={medicine._id} onClick={() => addMedicineToPurchase(medicine)} className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-0">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="font-medium text-gray-900">{medicine.medicineName}</p>
                              <p className="text-sm text-gray-600">{medicine.brandName}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-medium text-blue-600">₹{medicine.purchasePrice}</p>
                              <p className="text-xs text-gray-500">GST: {medicine.gstPercent}%</p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {purchaseItems.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Medicine</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Batch</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">Expiry</th>
                        <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Qty</th>
                        <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Free</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Price</th>
                        <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">GST%</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">Total</th>
                        <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {purchaseItems.map((item, index) => (
                        <tr key={index}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-sm text-gray-900">{item.medicineName}</div>
                            <div className="text-xs text-gray-500">{item.brandName}</div>
                          </td>
                          <td className="px-3 py-2">
                            <input type="text" value={item.batchNumber} onChange={(e) => updateItemField(index, 'batchNumber', e.target.value)} className="w-24 px-2 py-1 text-sm border border-gray-300 rounded" placeholder="Batch #" />
                          </td>
                          <td className="px-3 py-2">
                            <input type="date" value={item.expiryDate} onChange={(e) => updateItemField(index, 'expiryDate', e.target.value)} className="w-32 px-2 py-1 text-sm border border-gray-300 rounded" />
                          </td>
                          <td className="px-3 py-2">
                            <input type="number" min="1" value={item.quantity} onChange={(e) => updateItemField(index, 'quantity', parseInt(e.target.value) || 1)} className="w-16 px-2 py-1 text-sm text-center border border-gray-300 rounded" />
                          </td>
                          <td className="px-3 py-2">
                            <input type="number" min="0" value={item.freeQuantity} onChange={(e) => updateItemField(index, 'freeQuantity', parseInt(e.target.value) || 0)} className="w-16 px-2 py-1 text-sm text-center border border-gray-300 rounded" />
                          </td>
                          <td className="px-3 py-2">
                            <input type="number" min="0" step="0.01" value={item.purchasePrice} onChange={(e) => updateItemField(index, 'purchasePrice', parseFloat(e.target.value) || 0)} className="w-20 px-2 py-1 text-sm text-right border border-gray-300 rounded" />
                          </td>
                          <td className="px-3 py-2">
                            <input type="number" min="0" max="28" value={item.gstPercent} onChange={(e) => updateItemField(index, 'gstPercent', parseFloat(e.target.value) || 0)} className="w-16 px-2 py-1 text-sm text-center border border-gray-300 rounded" />
                          </td>
                          <td className="px-3 py-2 text-right font-medium text-sm">₹{item.total.toFixed(2)}</td>
                          <td className="px-3 py-2 text-center">
                            <button onClick={() => removeItem(index)} className="p-1 text-red-600 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Discount (%)</label>
                  <input type="number" min="0" max="100" value={discountPercent} onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any additional notes..." className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <div className="bg-gray-900 text-white p-4 rounded-lg">
                <h3 className="text-lg font-semibold mb-3">Purchase Summary</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div><p className="text-gray-400">Subtotal</p><p className="text-xl font-bold">₹{totals.subtotal.toFixed(2)}</p></div>
                  <div><p className="text-gray-400">Total GST</p><p className="text-xl font-bold">₹{totals.totalGst.toFixed(2)}</p></div>
                  <div><p className="text-gray-400">Discount</p><p className="text-xl font-bold text-green-400">-₹{totals.discountAmount.toFixed(2)}</p></div>
                  <div><p className="text-gray-400">Grand Total</p><p className="text-xl font-bold text-green-400">₹{totals.grandTotal.toFixed(2)}</p></div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">Cancel</button>
                <button onClick={handleSavePurchase} disabled={saving || purchaseItems.length === 0} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Purchase'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-red-100 rounded-full">
                <Trash2 className="text-red-600" size={24} />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Confirm Delete</h3>
            </div>
            <p className="text-gray-600 mb-6">Are you sure you want to delete purchase <strong>{deleteConfirm.invoiceNumber}</strong>?</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteConfirm._id)} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
