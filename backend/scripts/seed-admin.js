/**
 * Seed script: Tạo tài khoản Admin mặc định để test
 * 
 * Chạy: node scripts/seed-admin.js
 * Hoặc: npx ts-node scripts/seed-admin.ts
 *
 * Thông tin đăng nhập:
 *   Phone:    0900000000
 *   Password: Admin@123456
 */

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/zalo_clone';

const ADMIN_PHONE    = '0900000000';
const ADMIN_PASSWORD = 'Admin@123456';
const ADMIN_USERNAME = 'admin';

const AccountSchema = new mongoose.Schema(
  {
    firstName:      String,
    lastName:       String,
    phone:          { type: String, unique: true, sparse: true },
    username:       { type: String, unique: true, sparse: true },
    password:       String,
    role:           { type: String, default: 'USER' },
    status:         { type: String, default: 'ACTIVE' },
    authProvider:   { type: String, default: 'LOCAL' },
    isBlocked:      { type: Boolean, default: false },
    isDeleted:      { type: Boolean, default: false },
    isActive:       { type: Boolean, default: true },
    mfaSetupCompleted: { type: Boolean, default: false },
    violationCount: { type: Number, default: 0 },
    violationHistory: { type: Array, default: [] },
    isRestricted:   { type: Boolean, default: false },
  },
  { timestamps: true },
);

async function seed() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('✅ Kết nối MongoDB thành công:', MONGO_URI);

    const Account = mongoose.model('Account', AccountSchema);

    // Kiểm tra đã tồn tại chưa
    const existing = await Account.findOne({ phone: ADMIN_PHONE });
    if (existing) {
      if (existing.role !== 'ADMIN') {
        await Account.findByIdAndUpdate(existing._id, { role: 'ADMIN', status: 'ACTIVE' });
        console.log('⚡ Đã nâng cấp tài khoản hiện có lên ADMIN:', ADMIN_PHONE);
      } else {
        console.log('ℹ️  Tài khoản Admin đã tồn tại:', ADMIN_PHONE);
      }
      printCredentials();
      return;
    }

    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);

    await Account.create({
      firstName: 'Admin',
      lastName:  'System',
      phone:     ADMIN_PHONE,
      username:  ADMIN_USERNAME,
      password:  hashedPassword,
      role:      'ADMIN',
      status:    'ACTIVE',
      authProvider: 'LOCAL',
      isActive:  true,
      isBlocked: false,
      isDeleted: false,
      mfaSetupCompleted: false,
    });

    console.log('🎉 Tạo Admin thành công!');
    printCredentials();
  } catch (err) {
    console.error('❌ Lỗi:', err.message);
  } finally {
    await mongoose.disconnect();
  }
}

function printCredentials() {
  console.log('\n========================================');
  console.log('  THÔNG TIN ĐĂNG NHẬP ADMIN DASHBOARD');
  console.log('========================================');
  console.log(`  URL:      http://localhost:3001`);
  console.log(`  Phone:    ${ADMIN_PHONE}`);
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  console.log('========================================\n');
}

seed();
