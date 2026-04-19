import { BadRequestException, UnauthorizedException, Injectable } from '@nestjs/common';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { Account, AccountDocument, AccountSchema } from '../account/entities/account.entity';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';

import * as bcrypt from 'bcrypt';
import { Relationship } from '../relationship/entities/relationship.entity';
import { FindAllResponse } from '../account/dto/filter-account-dto';

@Injectable()
export class AccountService {
  constructor(
    @InjectModel(Account.name) private accountModel: Model<AccountDocument>,
    @InjectModel(Relationship.name) private relationshipModel: Model<Relationship>
  ) {}

  private isSelfBlockActive(selfBlockedAt?: Date | null, selfBlockExpireAt?: Date | null): boolean {
    return !!(selfBlockedAt && selfBlockExpireAt && new Date() < new Date(selfBlockExpireAt));
  }

  private buildLockedProfile(account: any, isAccountLocked: boolean) {
    return {
      _id: account._id,
      firstName: account.firstName,
      lastName: account.lastName,
      username: account.username,
      avatar: account.avatar,
      isProfileLocked: true,
      lockReason: isAccountLocked ? 'ACCOUNT_LOCKED' : 'PROFILE_LOCKED',
    };
  }

  private computeVerifiedFlag(account: any): boolean {
    return !!(
      account?.mfaSetupCompleted ||
      account?.mfaEmailVerified ||
      account?.mfaTotpEnabled ||
      account?.mfaRsaEnabled
    );
  }

  async saveFcmToken(userId: string, token: string) {
    await this.accountModel.updateOne(
      { _id: userId },
      { $addToSet: { fcmTokens: token } } // tránh trùng
    );
    return { success: true };
  }

  async create(createAccountDto: CreateAccountDto) {
    // Check unique phone
    if (createAccountDto.phone) {
      const phoneExist = await this.accountModel
        .findOne({ phone: createAccountDto.phone })
        .select('_id')
        .lean();
      if (phoneExist) {
        throw new BadRequestException('Số điện thoại này đã được sử dụng');
      }
    }

    // Auto-generate username from firstName + lastName if not provided
    if (!createAccountDto.username) {
      const slug = this.generateUsernameSlug(createAccountDto.firstName, createAccountDto.lastName);
      // Ensure unique by appending random digits if needed
      let username = slug;
      let exists = await this.accountModel.findOne({ username }).select('_id').lean();
      let counter = 1;
      while (exists) {
        username = slug + counter;
        counter++;
        exists = await this.accountModel.findOne({ username }).select('_id').lean();
      }
      createAccountDto.username = username;
    }

    let hashedPassword: string = '';
    if (createAccountDto.password) {
      hashedPassword = await bcrypt.hash(createAccountDto.password, 10);
    }

    createAccountDto.password = hashedPassword;

    const account = new this.accountModel(createAccountDto);
    return account.save();
  }

  private generateUsernameSlug(firstName: string, lastName: string): string {
    const combined = `${lastName} ${firstName}`.toLowerCase().trim();
    // Remove diacritics (Vietnamese characters)
    const noDiacritics = combined
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
    // Replace spaces and special chars with underscore
    return noDiacritics
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  // Get all accounts to test add friends
  async findAll(user, currentPage: number = 1, search?: string, size?: number): Promise<any> {
    const limit = size || 20;
    const skip = limit * (currentPage - 1);

    const me = new Types.ObjectId(user._id);
    // 1. Lấy tất cả relationship liên quan đến mình
    const relationships = await this.relationshipModel
      .find(
        {
          $or: [
            {
              $and: [
                { userId: me },
                { $or: [{ status: 'ACCEPTED' }, { status: 'PENDING' }, { status: 'BLOCKED' }] },
              ],
            },
            {
              $and: [
                { friendId: me },
                { $or: [{ status: 'ACCEPTED' }, { status: 'PENDING' }, { status: 'BLOCKED' }] },
              ],
            },
          ],
        },
        { userId: 1, friendId: 1 } // chỉ lấy field cần
      )
      .lean();

    // 2. Loại bỏ những userId, friendId đã có trong mối quan hệ với mình
    const excludedUserIds = new Set<string>();

    excludedUserIds.add(me.toString()); // loại chính mình

    relationships.forEach((r) => {
      if (r.userId.toString() === me.toString()) {
        excludedUserIds.add(r.friendId.toString());
      } else {
        excludedUserIds.add(r.userId.toString());
      }
    });

    const excludedIdsArray = Array.from(excludedUserIds).map((id) => new Types.ObjectId(id));

    // Build query filter
    const filter: Record<string, unknown> = {
      _id: { $nin: excludedIdsArray },
      isDeleted: false,
      isActive: true,
    };

    // Add search filter (search by phone, name, username)
    if (search && search.trim()) {
      const keyword = search.trim();
      const searchRegex = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { phone: keyword },
        { firstName: searchRegex },
        { lastName: searchRegex },
        { username: searchRegex },
      ];
    }

    const [items, totalItems] = await Promise.all([
      this.accountModel
        .find(filter)
        .select('_id firstName lastName username avatar phone')
        .skip(skip)
        .limit(limit)
        .lean(),

      this.accountModel.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return {
      items: items.map((item) => ({
        _id: item._id,
        id: item._id,
        firstName: item.firstName,
        lastName: item.lastName,
        username: (item as any).username,
        avatar: item.avatar,
        phone: (item as any).phone,
        name: (item.firstName || '') + ' ' + (item.lastName || ''),
      })),
      totalItems,
      totalPages,
      currentPage,
    };
  }

  async searchByKeyword(keyword: string, limit: number = 20): Promise<any[]> {
    const searchRegex = new RegExp(keyword, 'i');
    const items = await this.accountModel
      .find({
        $or: [
          { firstName: searchRegex },
          { lastName: searchRegex },
          { username: searchRegex },
          { email: searchRegex },
          { phone: keyword },
        ],
        isDeleted: false,
        isActive: true,
      })
      .select('_id firstName lastName username avatar isActive phone')
      .limit(limit)
      .lean();

    return items;
  }

  async findOne(id: string, requesterId?: string) {
    const account = await this.accountModel
      .findById(id)
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires')
      .lean();

    if (!account) {
      return null;
    }

    const isOwner = requesterId && account._id.toString() === requesterId;
    const isSelfBlocked = this.isSelfBlockActive(
      (account as any).selfBlockedAt,
      (account as any).selfBlockExpireAt
    );

    if (!isOwner && ((account as any).selfProfileBlocked || isSelfBlocked)) {
      return this.buildLockedProfile(account, isSelfBlocked);
    }

    const { selfProfileBlocked, selfBlockedAt, selfBlockExpireAt, ...profileData } = account as any;
    return {
      ...profileData,
      isVerified: this.computeVerifiedFlag(account),
    };
  }

  async findByUsername(username: string) {
    return await this.accountModel
      .findOne({ username: username })
      .select('-accessToken -resetPasswordToken -resetPasswordExpires')
      .lean();
  }

  async findByPhone(phone: string) {
    return await this.accountModel
      .findOne({ phone: phone })
      .select('-accessToken -resetPasswordToken -resetPasswordExpires')
      .lean();
  }

  async findByEmail(email: string) {
    return await this.accountModel
      .findOne({ email: email })
      .select('-accessToken -resetPasswordToken -resetPasswordExpires')
      .lean();
  }

  async updatePasswordByUserId(userId: string, newPassword: string) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    return await this.accountModel.findByIdAndUpdate(
      userId,
      {
        password: hashedPassword,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      },
      { new: true }
    );
  }

  // ==================== MFA Setup Methods ====================

  async incrementSkipCount(userId: string) {
    return await this.accountModel.findByIdAndUpdate(
      userId,
      { $inc: { skipVerifyCount: 1 } },
      { new: true }
    );
  }

  async setMfaEmailVerified(userId: string, email: string) {
    return await this.accountModel.findByIdAndUpdate(
      userId,
      { email, mfaEmailVerified: true },
      { new: true }
    );
  }

  async setTotpSecret(userId: string, secret: string) {
    return await this.accountModel.findByIdAndUpdate(userId, { totpSecret: secret }, { new: true });
  }

  async enableTotp(userId: string) {
    return await this.accountModel.findByIdAndUpdate(
      userId,
      { mfaTotpEnabled: true },
      { new: true }
    );
  }

  async setRsaPublicKey(userId: string, publicKey: string) {
    return await this.accountModel.findByIdAndUpdate(
      userId,
      { rsaPublicKey: publicKey, mfaRsaEnabled: true },
      { new: true }
    );
  }

  async checkAndSetMfaCompleted(userId: string) {
    const account = await this.accountModel.findById(userId);
    if (account && account.mfaEmailVerified && account.mfaTotpEnabled && account.mfaRsaEnabled) {
      account.mfaSetupCompleted = true;
      await account.save();
    }
    return account;
  }

  async getMfaStatus(userId: string) {
    const account = await this.accountModel
      .findById(userId)
      .select(
        'skipVerifyCount mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted email'
      );
    return account;
  }

  // Get profile by ID (for viewing other users)
  async getProfile(id: string) {
    const account = await this.accountModel
      .findById(id)
      .select(
        'firstName lastName email phone avatar background gender birthday username status lastActive addresses bio createdAt mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted'
      );
    if (!account) {
      throw new UnauthorizedException('Không tìm thấy người dùng hoặc tài khoản đã bị vô hiệu hóa');
    }
    const data = account.toObject();
    return {
      ...data,
      isVerified: this.computeVerifiedFlag(data),
    };
  }

  // Get profile by username
  async getProfileByUsername(username: string, requesterId?: string) {
    const account = await this.accountModel
      .findOne({ username })
      .select(
        'firstName lastName email phone avatar background gender birthday username status lastActive addresses bio createdAt selfProfileBlocked selfBlockedAt selfBlockExpireAt mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted'
      );
    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    // If the profile is self-blocked and requester is not the owner
    const isOwner = requesterId && account._id.toString() === requesterId;
    const isSelfBlocked = this.isSelfBlockActive(account.selfBlockedAt, account.selfBlockExpireAt);

    if (!isOwner && (account.selfProfileBlocked || isSelfBlocked)) {
      return this.buildLockedProfile(account, isSelfBlocked);
    }

    // Remove internal fields from response
    const { selfProfileBlocked, selfBlockedAt, selfBlockExpireAt, ...profileData } =
      account.toObject();
    return {
      ...profileData,
      isVerified: this.computeVerifiedFlag(account),
    };
  }

  // Toggle profile block (hide profile from others)
  async toggleProfileBlock(userId: string, block: boolean) {
    const account = await this.accountModel
      .findByIdAndUpdate(userId, { selfProfileBlocked: block }, { new: true })
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return {
      message: block ? 'Trang cá nhân đã được ẩn' : 'Trang cá nhân đã được hiển thị',
      selfProfileBlocked: block,
    };
  }

  // Update profile
  async updateProfile(id: string, updateData: UpdateAccountDto) {
    // Prevent updating sensitive fields
    const allowedFields = [
      'firstName',
      'lastName',
      'email',
      'avatar',
      'background',
      'gender',
      'birthday',
      'addresses',
      'bio',
    ];

    const filteredData: any = {};
    for (const key of allowedFields) {
      if (updateData[key] !== undefined) {
        filteredData[key] = updateData[key];
      }
    }

    const account = await this.accountModel
      .findByIdAndUpdate(id, { $set: filteredData }, { new: true })
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return account;
  }

  // Toggle activity status visibility
  async toggleActivityStatus(userId: string, show: boolean) {
    const account = await this.accountModel
      .findByIdAndUpdate(userId, { showActivityStatus: show }, { new: true })
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return account;
  }

  // Get user settings
  async getSettings(userId: string) {
    const account = await this.accountModel
      .findById(userId)
      .select('showActivityStatus isActive selfBlockedAt selfBlockExpireAt selfProfileBlocked');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return {
      showActivityStatus: account.showActivityStatus ?? true,
      isActive: account.isActive ?? true,
      isSelfBlocked:
        account.selfBlockedAt &&
        account.selfBlockExpireAt &&
        new Date() < account.selfBlockExpireAt,
      selfBlockExpireAt: account.selfBlockExpireAt,
      selfProfileBlocked: account.selfProfileBlocked ?? false,
    };
  }

  // Self-block account for 30 days
  async selfBlockAccount(userId: string) {
    const now = new Date();
    const expireDate = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const account = await this.accountModel
      .findByIdAndUpdate(
        userId,
        {
          selfBlockedAt: now,
          selfBlockExpireAt: expireDate,
          isActive: false,
        },
        { new: true }
      )
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return {
      message: 'Tài khoản đã được tạm khóa trong 30 ngày',
      selfBlockedAt: now,
      selfBlockExpireAt: expireDate,
    };
  }

  // Unblock self (cancel self-block early)
  async unblockSelfAccount(userId: string) {
    const account = await this.accountModel
      .findByIdAndUpdate(
        userId,
        {
          selfBlockedAt: null,
          selfBlockExpireAt: null,
          isActive: true,
        },
        { new: true }
      )
      .select('-password -accessToken -resetPasswordToken -resetPasswordExpires');

    if (!account) {
      throw new BadRequestException('Không tìm thấy người dùng');
    }

    return {
      message: 'Tài khoản đã được mở khóa',
    };
  }
}
