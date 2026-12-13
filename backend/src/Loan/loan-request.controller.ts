import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoanRequestsService } from './loan-requests.service';
import { CreateLoanRequestDto, SearchLoanRequestsDto, SendOfferDto } from './dto/loan-request.dto';
import { JwtAccessGuard } from '../auth/guards/jwt-access.guard';
import { FullyVerifiedGuard } from '../auth/guards/fully-verified.guard';
import { OptionalJwtAccessGuard } from '../auth/guards/optional-jwt-access.guard';

@Controller('loan-requests')
export class LoanRequestsController {
  constructor(private readonly loanService: LoanRequestsService) {}

  // ── Public: search / browse ──────────────────────────────────────────────
  // Still no login required — OptionalJwtAccessGuard just populates req.user
  // when a valid token IS present, so we can exclude blocked users from the
  // results server-side instead of relying on the frontend to hide them.
  @UseGuards(OptionalJwtAccessGuard)
  @Get('search')
  search(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query() query: SearchLoanRequestsDto,
  ) {
    const requesterId = (req?.user as any)?.sub;
    const hasAuthHeader = Boolean(req?.headers?.authorization);
    const hasRefreshCookie = Boolean((req as any)?.cookies?.mtp_refresh);
    const isPrivateRequest = Boolean(requesterId || hasAuthHeader || hasRefreshCookie);

    if (isPrivateRequest) {
      res?.setHeader?.('Cache-Control', 'private, no-store');
      return this.loanService.search(query, requesterId, { bypassCache: true });
    }

    res?.setHeader?.('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
    return this.loanService.search(query, undefined);
  }

  // ── Borrower: manage own requests ────────────────────────────────────────
  // NOTE: these "mine/..." routes must stay ABOVE the ':id' route below —
  // Nest matches routes in declaration order, and while 'mine/list' and
  // 'mine/offers-sent' are two-segment paths that don't collide with a
  // single-segment ':id' param, keeping all static routes above dynamic
  // ones is the safer habit so this never bites you as routes grow.
  @UseGuards(JwtAccessGuard)
  @Get('mine/list')
  myRequests(@Req() req: Request) {
    return this.loanService.getMyRequests((req.user as any).sub);
  }

  // ── Lender: my sent offers ───────────────────────────────────────────────
  @UseGuards(JwtAccessGuard)
  @Get('mine/offers-sent')
  myOffersSent(@Req() req: Request) {
    return this.loanService.getMyOffers((req.user as any).sub);
  }

  @UseGuards(OptionalJwtAccessGuard)
  @Get(':id')
  getOne(@Req() req: Request, @Param('id') id: string) {
    const requesterId = (req.user as any)?.sub;
    return this.loanService.getById(id, requesterId);
  }

  // FullyVerifiedGuard: both channels verified before creating a loan request
  @UseGuards(JwtAccessGuard, FullyVerifiedGuard)
  @Post()
  create(@Req() req: Request, @Body() dto: CreateLoanRequestDto) {
    const borrowerId = (req.user as any).sub;
    const userRole = (req.user as any).role;
    return this.loanService.create(borrowerId, dto, userRole);
  }

  @UseGuards(JwtAccessGuard)
  @Put(':id')
  update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: CreateLoanRequestDto,
  ) {
    const borrowerId = (req.user as any).sub;
    const userRole = (req.user as any).role;
    return this.loanService.update(id, borrowerId, dto, userRole);
  }

  @UseGuards(JwtAccessGuard)
  @Patch(':id/close')
  close(@Req() req: Request, @Param('id') id: string) {
    return this.loanService.changeStatus(id, (req.user as any).sub, 'closed');
  }

  @UseGuards(JwtAccessGuard)
  @Patch(':id/cancel')
  cancel(@Req() req: Request, @Param('id') id: string) {
    return this.loanService.changeStatus(id, (req.user as any).sub, 'cancelled');
  }

  // ── Borrower: accept an offer on one of their own requests ───────────────
  // FullyVerifiedGuard: both channels verified before accepting an offer
  @UseGuards(JwtAccessGuard, FullyVerifiedGuard)
  @Patch(':id/offers/:offerId/accept')
  acceptOffer(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('offerId') offerId: string,
  ) {
    const borrowerId = (req.user as any).sub;
    return this.loanService.acceptOffer(id, borrowerId, offerId);
  }

  // ── Borrower: reject an offer on one of their own requests ───────────────
  @UseGuards(JwtAccessGuard)
  @Patch(':id/offers/:offerId/reject')
  rejectOffer(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('offerId') offerId: string,
  ) {
    const borrowerId = (req.user as any).sub;
    return this.loanService.rejectOffer(id, borrowerId, offerId);
  }

  // ── Lender: withdraw offer ───────────────────────────────────────────────
  @UseGuards(JwtAccessGuard)
  @Patch(':id/offers/:offerId/withdraw')
  withdrawOffer(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('offerId') offerId: string,
  ) {
    const lenderId = (req.user as any).sub;
    return this.loanService.withdrawOffer(id, lenderId, offerId);
  }

  // ── Lender: send offer ───────────────────────────────────────────────────
  // FullyVerifiedGuard: both channels verified before sending an offer
  @UseGuards(JwtAccessGuard, FullyVerifiedGuard)
  @Post('offer')
  sendOffer(@Req() req: Request, @Body() dto: SendOfferDto) {
    const lenderId = (req.user as any).sub;
    const userRole = (req.user as any).role;
    return this.loanService.sendOffer(lenderId, dto, userRole);
  }
}