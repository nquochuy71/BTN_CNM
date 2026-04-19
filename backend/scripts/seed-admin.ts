/**
 * Seed script: Tạo admin default - chạy qua Mongoose từ NestJS context
 * Run: npx ts-node -r tsconfig-paths/register scripts/seed-admin.ts
 * 
 * Hoặc dùng mongosh nếu có direct access:
 * mongosh "mongodb+srv://..." --eval "..."
 */

import * as mongoose from 'mongoose';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../.env') });

const MONGO_URI = process.env.MONGODB_URI!;

const AccountSchema = new mongoose.Schema(
  {
    firstName:         String,
    lastName:          String,
    phone:             { type: String, unique: true, sparse: true },
    username:          { type: String, unique: true, sparse: true },
    password:          String,
    role:              { type: String, default: 'USER' },
    status:            { type: String, default: 'ACTIVE' },
    authProvider:      { type: String, default: 'LOCAL' },
    isBlocked:         { type: Boolean, default: false },
    isDeleted:         { type: Boolean, default: false },
    isActive:          { type: Boolean, default: true },
    mfaSetupCompleted: { type: Boolean, default: false },
    violationCount:    { type: Number,  default: 0 },
    violationHistory:  { type: Array,   default: [] },
    isRestricted:      { type: Boolean, default: false },
  },
  { timestamps: true },
);

const ADMIN_PHONE    = '0900000000';
const ADMIN_PASSWORD = 'Admin@123456';
const ADMIN_USERNAME = 'admin';

async function seed() {
  if (!MONGO_URI) {
    console.error('❌ MONGODB_URI không được cấu hình trong .env');
    process.exit(1);
  }

  console.log('🔌 Đang kết nối MongoDB Atlas...');
  await mongoose.connect(MONGO_URI);
  console.log('✅ Kết nối thành công!');

  const Account = mongoose.model('Account', AccountSchema);

  const existing = await Account.findOne({ phone: ADMIN_PHONE });

  if (existing) {
    if (existing.role !== 'ADMIN') {
      await Account.findByIdAndUpdate(existing._id, {
        role: 'ADMIN',
        status: 'ACTIVE',
        isBlocked: false,
        isDeleted: false,
      });
      console.log('⚡ Đã nâng cấp tài khoản hiện có lên ADMIN!');
    } else {
      console.log('ℹ️  Tài khoản Admin đã tồn tại, không cần tạo mới.');
    }
  } else {
    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await Account.create({
      firstName:         'Admin',
      lastName:          'System',
      phone:             ADMIN_PHONE,
      username:          ADMIN_USERNAME,
      password:          hashedPassword,
      role:              'ADMIN',
      status:            'ACTIVE',
      authProvider:      'LOCAL',
      isActive:          true,
      isBlocked:         false,
      isDeleted:         false,
      mfaSetupCompleted: false,
    });
    console.log('🎉 Tạo tài khoản Admin mới thành công!');
  }

  printCredentials();
  await mongoose.disconnect();
}

function printCredentials() {
  console.log('\n╔══════════════════════════════════════════╗');
  console.log('║    THÔNG TIN ĐĂNG NHẬP ADMIN DASHBOARD   ║');
  console.log('╠══════════════════════════════════════════╣');
  console.log(`║  URL:      http://localhost:3001          ║`);
  console.log(`║  Phone:    ${ADMIN_PHONE}                  ║`);
  console.log(`║  Password: ${ADMIN_PASSWORD}          ║`);
  console.log('╚══════════════════════════════════════════╝\n');
}

seed().catch((err) => {
  console.error('❌ Lỗi seed:', err.message);
  process.exit(1);
});
