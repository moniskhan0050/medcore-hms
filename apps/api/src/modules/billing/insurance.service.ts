import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type ClaimStatus } from '@prisma/client';
import { AppException, notFound } from '../../common/app-exception';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { ClaimQueryDto, CreateClaimDto } from './billing.dto';
import { InvoicesService } from './invoices.service';

const CLAIM_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: [],
  REJECTED: [],
};

const claimInclude = {
  invoice: { select: { id: true, totalAmount: true, status: true, patient: { select: { userId: true, user: { select: { fullName: true } } } } } },
} satisfies Prisma.InsuranceClaimInclude;

/** Third-party administrator (TPA) claim workflow; a fully covered approved claim settles the invoice. */
@Injectable()
export class InsuranceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invoices: InvoicesService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(hospitalId: string, dto: CreateClaimDto) {
    const inv = await this.prisma.invoice.findFirst({ where: { id: dto.invoiceId, hospitalId }, include: { insuranceClaim: true } });
    if (!inv) throw notFound('Invoice');
    if (inv.insuranceClaim) throw new AppException('CONFLICT', 'A claim already exists for this invoice', HttpStatus.CONFLICT);
    if (inv.status === 'PAID') throw new AppException('INVALID_STATUS_TRANSITION', 'Invoice is already paid', HttpStatus.CONFLICT);
    if (inv.status === 'DRAFT') throw new AppException('INVALID_STATUS_TRANSITION', 'Finalise the invoice before filing a claim', HttpStatus.CONFLICT);
    if (new Prisma.Decimal(dto.claimAmount).gt(inv.totalAmount)) {
      throw new AppException('VALIDATION_ERROR', 'Claim amount cannot exceed the invoice total');
    }
    return this.prisma.insuranceClaim.create({ data: dto, include: claimInclude });
  }

  async list(hospitalId: string, q: ClaimQueryDto) {
    const where: Prisma.InsuranceClaimWhereInput = {
      invoice: { hospitalId },
      ...(q.status ? { status: q.status } : {}),
      ...(q.search ? { OR: [{ tpaProvider: { contains: q.search, mode: 'insensitive' } }, { policyNumber: { contains: q.search } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.insuranceClaim.findMany({ where, include: claimInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.insuranceClaim.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async updateStatus(hospitalId: string, id: string, status: ClaimStatus) {
    const claim = await this.prisma.insuranceClaim.findFirst({ where: { id, invoice: { hospitalId } }, include: claimInclude });
    if (!claim) throw notFound('Insurance claim');
    if (!CLAIM_TRANSITIONS[claim.status].includes(status)) {
      throw new AppException('INVALID_STATUS_TRANSITION', `Cannot move claim from ${claim.status} to ${status}`, HttpStatus.CONFLICT);
    }
    const updated = await this.prisma.insuranceClaim.update({ where: { id }, data: { status }, include: claimInclude });
    if (status === 'APPROVED' && claim.claimAmount.gte(claim.invoice.totalAmount)) {
      await this.invoices.markPaid(claim.invoiceId, 'INSURANCE', `tpa-${claim.id}`);
    } else if (status === 'APPROVED' || status === 'REJECTED') {
      await this.notifications.notify({
        userIds: [claim.invoice.patient.userId],
        hospitalId,
        entityType: 'InsuranceClaim',
        entityId: id,
        message: `Your insurance claim with ${claim.tpaProvider} was ${status.toLowerCase()}`,
        email: { subject: `Insurance claim ${status.toLowerCase()}` },
      });
    }
    return updated;
  }
}
