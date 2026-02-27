const express = require('express');
const router = express.Router();
const {
  register,
  login,
  verifyLoginOTP,
  resendLoginOTP,
  forgotPassword,
  resetPassword,
  getMe,
  updateDetails,
  updatePassword,
  getUsers,
  toggleUserStatus,
  deleteUser,
  updateUser
} = require('../controllers/authController');
const { protect, adminOnly } = require('../middleware/auth');

// Public routes
router.post('/register', protect, adminOnly, register);
router.post('/login', login);
router.post('/verify-login-otp', verifyLoginOTP);
router.post('/resend-login-otp', resendLoginOTP);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Protected routes
router.get('/me', protect, getMe);
router.put('/updatedetails', protect, updateDetails);
router.put('/updatepassword', protect, updatePassword);

// Admin only routes
router.get('/users', protect, adminOnly, getUsers);
router.put('/users/:id/toggle-status', protect, adminOnly, toggleUserStatus);
router.delete('/users/:id', protect, adminOnly, deleteUser);
router.put('/users/:id', protect, adminOnly, updateUser);

module.exports = router;
