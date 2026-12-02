import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, TenantId, type AuthContext } from '../../common/decorators';
import { CheckoutDto, CreateInvoiceDto, InvoiceQueryDto } from './billing.dto';
import { InvoicesService } from './invoices.service';
import { PaymentsService } from './payments.service';

@ApiTags('Billing')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(
    private readonly invoices: InvoicesService,
    private readonly payments: PaymentsService,
  ) {}

  @Roles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT')
  @Post()
  @ApiOperation({ summary: 'Open a DRAFT invoice aggregating Consultation + Lab + Pharmacy + Room' })
  create(@TenantId() hospitalId: string, @Body() dto: CreateInvoiceDto) {
    return this.invoices.create(hospitalId, dto);
  }

  @Roles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT')
  @Post(':id/finalize')
  @HttpCode(200)
  @ApiOperation({ summary: 'Re-aggregate the visit, issue the invoice and share it with the patient (email + in-app)' })
  finalize(@TenantId() hospitalId: string, @Param('id') id: string) {
    return this.invoices.finalize(hospitalId, id);
  }

  @Roles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT', 'PATIENT')
  @Get()
  list(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Query() q: InvoiceQueryDto) {
    return this.invoices.list(user, hospitalId, q);
  }

  @Roles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'ACCOUNTANT', 'PATIENT')
  @Get(':id')
  get(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.invoices.get(user, hospitalId, id);
  }

  @Roles('RECEPTIONIST', 'ACCOUNTANT')
  @Post(':id/pay-cash')
  @HttpCode(200)
  payCash(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string) {
    return this.invoices.payCash(user, hospitalId, id);
  }

  @Roles('RECEPTIONIST', 'PATIENT')
  @Post(':id/checkout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a Stripe PaymentIntent or Razorpay order (test mode)' })
  checkout(@CurrentUser() user: AuthContext, @TenantId() hospitalId: string, @Param('id') id: string, @Body() dto: CheckoutDto) {
    return this.payments.checkout(user, hospitalId, id, dto.provider);
  }
}
