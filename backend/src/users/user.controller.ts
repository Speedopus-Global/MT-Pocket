import {
  BadRequestException, Body, Controller, Get, InternalServerErrorException,
  Param, Put, Req, UseGuards, Logger,
} from '@nestjs/common';
import type { Request } from 'express';
import { UsersService, normalizePhoneE164 } from './user.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { CloudinaryService } from 'src/cloudinary/cloudinary.service';

// NOTE: profile viewing (GET /:id/public) is intentionally behind
// JwtAccessGuard, not OptionalJwtAccessGuard. Loan-request browsing stays
// public per the roadmap ("no login required to browse"), but *viewing a
// specific user's profile* and every safety action (offer/block/report)
// require an account — enforced here, not just hidden in the frontend UI,
// since hiding a button doesn't stop someone from calling the API directly.
@Controller('users')
export class UserController {
  private readonly logger = new Logger(UserController.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  // ── GET /users/profile ───────────────────────────────────────────────────
  @UseGuards(JwtAccessGuard)
  @Get('profile')
  async getProfile(@Req() req: Request) {
    const userId = (req.user as any).sub;
    // findPublicProfileById, NOT findById — this response goes straight to
    // the browser, and findById() returns password/OTP hashes unfiltered.
    return this.usersService.findPublicProfileById(userId);
  }

  // ── GET /users/:id/public — someone else's profile, login required ───────
  @UseGuards(JwtAccessGuard)
  @Get(':id/public')
  async getPublicProfile(@Param('id') id: string, @Req() req: Request) {
    const viewerId = (req.user as any).sub;
    return this.usersService.findPublicById(id, viewerId);
  }

  // ── PUT /users/profile ───────────────────────────────────────────────────
  @UseGuards(JwtAccessGuard)
  @Put('profile')
  async updateProfile(@Req() req: Request, @Body() dto: UpdateProfileDto) {
    const userId = (req.user as any).sub;
    const updateData: Record<string, any> = {};

    if (dto.fullName !== undefined) {
      if (!dto.fullName.trim()) {
        throw new BadRequestException('Full name cannot be empty');
      }
      updateData.fullName = dto.fullName.trim();
    }
    if (dto.address !== undefined) updateData.address = dto.address;
    if (dto.city !== undefined) updateData.city = dto.city || null;
    if (dto.state !== undefined) updateData.state = dto.state || null;

    const existingUser =
      dto.email !== undefined || dto.phone !== undefined
        ? await this.usersService.findById(userId)
        : null;

    // ── EMAIL: only touch if the value is actually changing ──────────────
    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (existingUser && normalizedEmail !== (existingUser.email || '').toLowerCase()) {
        const duplicateEmail = await this.usersService.findByEmail(normalizedEmail);
        if (duplicateEmail && duplicateEmail._id.toString() !== userId) {
          throw new BadRequestException('This email address is already associated with another account');
        }
        updateData.email = normalizedEmail;
        updateData.emailVerified = false;
        updateData.emailOtpHash = null;
        updateData.emailOtpExpiresAt = null;
        updateData.emailOtpAttempts = 0;
      }
    }

    // ── PHONE: compare normalized E.164 so "9155578993" === "+919155578993"
    if (dto.phone !== undefined) {
      const normalizedIncoming = normalizePhoneE164(dto.phone);
      const normalizedExisting = normalizePhoneE164(existingUser?.phone);
      if (existingUser && normalizedIncoming !== normalizedExisting) {
        const duplicatePhone = await this.usersService.findByPhone(normalizedIncoming);
        if (duplicatePhone && duplicatePhone._id.toString() !== userId) {
          throw new BadRequestException('This phone number is already associated with another account');
        }
        updateData.phone = normalizedIncoming;
        updateData.phoneVerified = false;
        updateData.phoneOtpHash = null;
        updateData.phoneOtpExpiresAt = null;
        updateData.phoneOtpAttempts = 0;
      }
    }

    // ── LOCATION: only set when both coords are present ──────────────────
    if (dto.latitude !== undefined && dto.longitude !== undefined) {
      updateData.location = {
        type: 'Point',
        coordinates: [dto.longitude, dto.latitude], // GeoJSON: [lng, lat]
      };
    }

    // ── AVATAR: upload to Cloudinary, fall back to base64 only in dev ────
    if (dto.avatar !== undefined) {
      try {
        const result = await this.cloudinaryService.uploadAvatar(dto.avatar);
        updateData.avatarUrl = result.secure_url;
        this.logger.log(`Avatar uploaded successfully for user ${userId}`);
      } catch (e) {
        this.logger.error('Avatar upload failed', e);
        if (process.env.NODE_ENV === 'production') {
          throw new InternalServerErrorException('Failed to upload profile photo. Please try again.');
        }
        updateData.avatarUrl = dto.avatar;
      }
    }

    return this.usersService.updatePublicProfileById(userId, updateData);
  }
}