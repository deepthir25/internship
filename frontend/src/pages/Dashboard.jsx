import React, { useState, useEffect } from 'react';
import { 
  Package, 
  AlertTriangle, 
  TrendingUp, 
  DollarSign, 
  Users, 
  ShoppingCart,
  Calendar,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import api from '../services/api';

export default function Dashboard() {
  const [stats, setStats] = useState({
    totalMedicines: 0,
    lowStockCount: 0,
    expiringCount: 0,
    expiredCount: 0,
    todaySales: 0,
    todayBills: 0,
    totalSuppliers: 0,
    totalAssets: 0
  });
  const [recentBills, setRecentBills] = useState([]);
  const [lowStockMedicines, setLowStockMedicines] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch medicines
      const medicinesRes = await api.get('/medicines');
      const medicines = medicinesRes.data.data || [];
      
      // Fetch bills
      const billsRes = await api.get('/bills');
      const bills = billsRes.data.data || [];
      
      // Fetch suppliers
      const suppliersRes = await api.get('/suppliers');
      const suppliers = suppliersRes.data.data || [];
      
      // Fetch assets
      const assetsRes = await api.get('/assets');
      const assets = assetsRes.data.data || [];

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // Calculate today's sales
      const todayBills = bills.filter(bill => {
        const billDate = new Date(bill.billDate);
        return billDate >= today;
      });
      
      const todaySales = todayBills.reduce((sum, bill) => sum + (bill.grandTotal || 0), 0);

      // Find low stock and expiring medicines
      const lowStock = medicines.filter(m => m.quantity <= m.reorderLevel);
      const expiring = medicines.filter(m => {
        const expiryDate = new Date(m.expiryDate);
        const daysUntilExpiry = Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24));
        return daysUntilExpiry <= 30 && daysUntilExpiry > 0;
      });
      const expired = medicines.filter(m => {
        const expiryDate = new Date(m.expiryDate);
        return expiryDate < today;
      });

      setStats({
        totalMedicines: medicines.length,
        lowStockCount: lowStock.length,
        expiringCount: expiring.length,
        expiredCount: expired.length,
        todaySales,
        todayBills: todayBills.length,
        totalSuppliers: suppliers.length,
        totalAssets: assets.length
      });

      setLowStockMedicines(lowStock.slice(0, 5));
      setRecentBills(bills.slice(0, 5));
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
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
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600 mt-1">Welcome back! Here's what's happening in your store.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Total Medicines */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Medicines</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{stats.totalMedicines}</p>
            </div>
            <div className="p-3 bg-blue-100 rounded-lg">
              <Package className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            <span className="text-gray-500">In inventory</span>
          </div>
        </div>

        {/* Today's Sales */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Today's Sales</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{formatCurrency(stats.todaySales)}</p>
            </div>
            <div className="p-3 bg-green-100 rounded-lg">
              <DollarSign className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            <span className="text-green-600 flex items-center gap-1">
              <ArrowUp size={16} />
              {stats.todayBills} bills
            </span>
            <span className="text-gray-500 ml-2">today</span>
          </div>
        </div>

        {/* Low Stock Alert */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Low Stock Alert</p>
              <p className="text-2xl font-bold text-red-600 mt-1">{stats.lowStockCount}</p>
            </div>
            <div className="p-3 bg-red-100 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-red-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            <span className="text-red-600">Need reordering</span>
          </div>
        </div>

        {/* Expiring Soon */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Expiring Soon</p>
              <p className="text-2xl font-bold text-orange-600 mt-1">{stats.expiringCount}</p>
            </div>
            <div className="p-3 bg-orange-100 rounded-lg">
              <Calendar className="w-6 h-6 text-orange-600" />
            </div>
          </div>
          <div className="mt-4 flex items-center text-sm">
            <span className="text-orange-600">Within 30 days</span>
          </div>
        </div>
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-purple-100 rounded-lg">
              <Users className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-600">Total Suppliers</p>
              <p className="text-xl font-bold text-gray-900">{stats.totalSuppliers}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-100 rounded-lg">
              <ShoppingCart className="w-6 h-6 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-600">Total Assets</p>
              <p className="text-xl font-bold text-gray-900">{stats.totalAssets}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-100 rounded-lg">
              <TrendingUp className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-600">Expired Medicines</p>
              <p className="text-xl font-bold text-red-600">{stats.expiredCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Bills */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-900">Recent Bills</h2>
            <p className="text-sm text-gray-600 mt-1">Latest transactions</p>
          </div>
          <div className="p-6">
            {recentBills.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No recent bills</p>
            ) : (
              <div className="space-y-4">
                {recentBills.map((bill) => (
                  <div key={bill._id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-medium text-gray-900">{bill.invoiceNumber}</p>
                      <p className="text-sm text-gray-600">{bill.customerName || 'Walk-in Customer'}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(bill.billDate).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-gray-900">{formatCurrency(bill.grandTotal)}</p>
                      <span className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded-full ${
                        bill.paymentMode === 'CASH' ? 'bg-green-100 text-green-800' :
                        bill.paymentMode === 'UPI' ? 'bg-blue-100 text-blue-800' :
                        'bg-purple-100 text-purple-800'
                      }`}>
                        {bill.paymentMode}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Low Stock Medicines */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-900">Low Stock Alert</h2>
            <p className="text-sm text-gray-600 mt-1">Medicines that need reordering</p>
          </div>
          <div className="p-6">
            {lowStockMedicines.length === 0 ? (
              <p className="text-gray-500 text-center py-4">No low stock medicines</p>
            ) : (
              <div className="space-y-4">
                {lowStockMedicines.map((medicine) => (
                  <div key={medicine._id} className="flex items-center justify-between p-4 bg-red-50 rounded-lg border border-red-100">
                    <div>
                      <p className="font-medium text-gray-900">{medicine.medicineName}</p>
                      <p className="text-sm text-gray-600">{medicine.brandName}</p>
                      <p className="text-xs text-gray-500">Reorder Level: {medicine.reorderLevel}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold ${medicine.quantity === 0 ? 'text-red-600' : 'text-orange-600'}`}>
                        {medicine.quantity} units
                      </p>
                      <p className="text-xs text-red-600">
                        {medicine.quantity === 0 ? 'Out of Stock' : 'Low Stock'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
