import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Package, 
  ShoppingCart, 
  Calendar,
  Download,
  Filter,
  BarChart3,
  PieChart
} from 'lucide-react';
import api from '../services/api';

export default function Reports() {
  const [activeTab, setActiveTab] = useState('sales');
  const [dateRange, setDateRange] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  
  const [salesData, setSalesData] = useState({
    totalSales: 0,
    totalBills: 0,
    totalGst: 0,
    averageBillValue: 0,
    salesByPaymentMode: {}
  });
  
  const [inventoryData, setInventoryData] = useState({
    totalMedicines: 0,
    lowStockCount: 0,
    expiringCount: 0,
    expiredCount: 0,
    totalValue: 0,
    stockValue: 0
  });
  
  const [purchaseData, setPurchaseData] = useState({
    totalPurchases: 0,
    totalAmount: 0,
    totalGst: 0,
    pendingPayments: 0
  });

  useEffect(() => {
    // Set default dates
    const today = new Date();
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());
    setEndDate(today.toISOString().split('T')[0]);
    setStartDate(lastMonth.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    fetchReportData();
  }, [activeTab, dateRange, startDate, endDate]);

  const fetchReportData = async () => {
    try {
      setLoading(true);
      
      // Fetch bills for sales data
      const billsRes = await api.get('/bills');
      const bills = billsRes.data.data || [];
      
      // Fetch medicines for inventory data
      const medicinesRes = await api.get('/medicines');
      const medicines = medicinesRes.data.data || [];
      
      // Fetch purchases
      const purchasesRes = await api.get('/purchases');
      const purchases = purchasesRes.data.data || [];
      
      // Calculate date range
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      let filterStartDate = new Date(startDate);
      let filterEndDate = new Date(endDate);
      filterEndDate.setHours(23, 59, 59, 999);
      
      if (dateRange === 'today') {
        filterStartDate = today;
        filterEndDate = new Date(today);
        filterEndDate.setHours(23, 59, 59, 999);
      } else if (dateRange === 'week') {
        filterStartDate = new Date(today);
        filterStartDate.setDate(today.getDate() - 7);
      } else if (dateRange === 'month') {
        filterStartDate = new Date(today.getFullYear(), today.getMonth(), 1);
      }
      
      // Filter bills by date
      const filteredBills = bills.filter(bill => {
        const billDate = new Date(bill.billDate);
        return billDate >= filterStartDate && billDate <= filterEndDate;
      });
      
      // Calculate sales data
      const totalSales = filteredBills.reduce((sum, bill) => sum + (bill.grandTotal || 0), 0);
      const totalGst = filteredBills.reduce((sum, bill) => sum + (bill.totalGst || 0), 0);
      
      const salesByPaymentMode = filteredBills.reduce((acc, bill) => {
        const mode = bill.paymentMode || 'CASH';
        acc[mode] = (acc[mode] || 0) + (bill.grandTotal || 0);
        return acc;
      }, {});
      
      setSalesData({
        totalSales,
        totalBills: filteredBills.length,
        totalGst,
        averageBillValue: filteredBills.length > 0 ? totalSales / filteredBills.length : 0,
        salesByPaymentMode
      });
      
      // Calculate inventory data
      const now = new Date();
      const lowStock = medicines.filter(m => m.quantity <= m.reorderLevel);
      const expiring = medicines.filter(m => {
        const expiryDate = new Date(m.expiryDate);
        const daysUntilExpiry = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry <= 30 && daysUntilExpiry > 0;
      });
      const expired = medicines.filter(m => {
        const expiryDate = new Date(m.expiryDate);
        return expiryDate < now;
      });
      
      const stockValue = medicines.reduce((sum, m) => sum + (m.purchasePrice * m.quantity), 0);
      
      setInventoryData({
        totalMedicines: medicines.length,
        lowStockCount: lowStock.length,
        expiringCount: expiring.length,
        expiredCount: expired.length,
        totalValue: stockValue,
        stockValue
      });
      
      // Calculate purchase data
      const filteredPurchases = purchases.filter(purchase => {
        const purchaseDate = new Date(purchase.purchaseDate);
        return purchaseDate >= filterStartDate && purchaseDate <= filterEndDate;
      });
      
      const totalPurchaseAmount = filteredPurchases.reduce((sum, p) => sum + (p.grandTotal || 0), 0);
      const totalPurchaseGst = filteredPurchases.reduce((sum, p) => sum + (p.totalGst || 0), 0);
      const pendingPayments = filteredPurchases
        .filter(p => p.paymentMode === 'CREDIT')
        .reduce((sum, p) => sum + (p.grandTotal || 0), 0);
      
      setPurchaseData({
        totalPurchases: filteredPurchases.length,
        totalAmount: totalPurchaseAmount,
        totalGst: totalPurchaseGst,
        pendingPayments
      });
      
    } catch (error) {
      console.error('Error fetching report data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const exportReport = () => {
    alert('Export functionality would generate a PDF/Excel report here');
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
          <p className="text-gray-600 mt-1">View detailed reports and insights</p>
        </div>
        <button
          onClick={exportReport}
          className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
        >
          <Download size={20} />
          Export Report
        </button>
      </div>

      {/* Date Range Filter */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter size={20} className="text-gray-500" />
            <span className="font-medium text-gray-700">Date Range:</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setDateRange('today')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                dateRange === 'today' 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setDateRange('week')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                dateRange === 'week' 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Last 7 Days
            </button>
            <button
              onClick={() => setDateRange('month')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                dateRange === 'month' 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              This Month
            </button>
            <button
              onClick={() => setDateRange('custom')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                dateRange === 'custom' 
                  ? 'bg-blue-600 text-white' 
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Custom
            </button>
          </div>
          
          {dateRange === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-gray-500">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('sales')}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
            activeTab === 'sales' 
              ? 'border-blue-600 text-blue-600' 
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Sales Report
        </button>
        <button
          onClick={() => setActiveTab('inventory')}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
            activeTab === 'inventory' 
              ? 'border-blue-600 text-blue-600' 
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Inventory Report
        </button>
        <button
          onClick={() => setActiveTab('purchases')}
          className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${
            activeTab === 'purchases' 
              ? 'border-blue-600 text-blue-600' 
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Purchase Report
        </button>
      </div>

      {/* Sales Report */}
      {activeTab === 'sales' && (
        <div className="space-y-6">
          {/* Sales Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Sales</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(salesData.totalSales)}</p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <DollarSign className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Bills</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{salesData.totalBills}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <ShoppingCart className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total GST</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(salesData.totalGst)}</p>
                </div>
                <div className="p-3 bg-purple-100 rounded-lg">
                  <BarChart3 className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Avg Bill Value</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(salesData.averageBillValue)}</p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <TrendingUp className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Sales by Payment Mode */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Sales by Payment Mode</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {Object.entries(salesData.salesByPaymentMode).map(([mode, amount]) => (
                <div key={mode} className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm font-medium text-gray-600">{mode}</p>
                  <p className="text-xl font-bold text-gray-900 mt-1">{formatCurrency(amount)}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {((amount / salesData.totalSales) * 100).toFixed(1)}% of total
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Inventory Report */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          {/* Inventory Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Medicines</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{inventoryData.totalMedicines}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <Package className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Low Stock Items</p>
                  <p className="text-2xl font-bold text-red-600 mt-1">{inventoryData.lowStockCount}</p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <TrendingDown className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Expiring Soon</p>
                  <p className="text-2xl font-bold text-orange-600 mt-1">{inventoryData.expiringCount}</p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <Calendar className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Stock Value</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(inventoryData.stockValue)}</p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <DollarSign className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Inventory Alerts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-red-50 p-6 rounded-xl border border-red-200">
              <h3 className="text-lg font-bold text-red-800 mb-2">Low Stock Alert</h3>
              <p className="text-red-600">
                {inventoryData.lowStockCount} medicines are below their reorder level and need to be restocked.
              </p>
            </div>
            
            <div className="bg-orange-50 p-6 rounded-xl border border-orange-200">
              <h3 className="text-lg font-bold text-orange-800 mb-2">Expiring Soon</h3>
              <p className="text-orange-600">
                {inventoryData.expiringCount} medicines will expire within the next 30 days.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Report */}
      {activeTab === 'purchases' && (
        <div className="space-y-6">
          {/* Purchase Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Purchases</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{purchaseData.totalPurchases}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <ShoppingCart className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Amount</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(purchaseData.totalAmount)}</p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <DollarSign className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total GST</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(purchaseData.totalGst)}</p>
                </div>
                <div className="p-3 bg-purple-100 rounded-lg">
                  <BarChart3 className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </div>
            
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Pending Payments</p>
                  <p className="text-2xl font-bold text-orange-600 mt-1">{formatCurrency(purchaseData.pendingPayments)}</p>
                </div>
                <div className="p-3 bg-orange-100 rounded-lg">
                  <TrendingUp className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Summary */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Purchase Summary</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-4 bg-gray-50 rounded-lg">
                <span className="font-medium text-gray-700">Total Purchase Value</span>
                <span className="text-xl font-bold text-gray-900">{formatCurrency(purchaseData.totalAmount)}</span>
              </div>
              <div className="flex justify-between items-center p-4 bg-gray-50 rounded-lg">
                <span className="font-medium text-gray-700">GST Component</span>
                <span className="text-xl font-bold text-gray-900">{formatCurrency(purchaseData.totalGst)}</span>
              </div>
              <div className="flex justify-between items-center p-4 bg-orange-50 rounded-lg border border-orange-200">
                <span className="font-medium text-orange-700">Credit Payments Pending</span>
                <span className="text-xl font-bold text-orange-700">{formatCurrency(purchaseData.pendingPayments)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
