import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, type AppRequest } from '../../common/decorators';
import { PaymentsService } from './payments.service';

/** Gateway → server callbacks. Public, but every request must carry a valid HMAC signature. */
@ApiTags('Payments')
@Controller('payments/webhook')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Post('stripe')
  @HttpCode(200)
  @ApiOperation({ summary: 'Stripe webhook (Stripe-Signature verified over raw body)' })
  stripe(@Req() req: AppRequest, @Headers('stripe-signature') signature?: string) {
    return this.payments.handleStripe(req.rawBody, signature);
  }

  @Public()
  @Post('razorpay')
  @HttpCode(200)
  @ApiOperation({ summary: 'Razorpay webhook (x-razorpay-signature verified over raw body)' })
  razorpay(@Req() req: AppRequest, @Headers('x-razorpay-signature') signature?: string) {
    return this.payments.handleRazorpay(req.rawBody, signature);
  }
}
