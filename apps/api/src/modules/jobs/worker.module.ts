import { Injectable, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { env } from '../../common/env';
import { QueueService } from '../../common/queue.service';
import { AppointmentsModule } from '../appointments/appointments.module';
import { AppointmentsService } from '../appointments/appointments.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmailService, SmsService } from '../notifications/transports';
import { PharmacyModule } from '../pharmacy/pharmacy.module';
import { PharmacyService } from '../pharmacy/pharmacy.service';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';

/** Wires BullMQ job names to their handlers and schedules the nightly expiry cron (02:00 hospital time). */
@Injectable()
export class JobsRegistrar implements OnApplicationBootstrap {
  private readonly logger = new Logger('Jobs');

  constructor(
    private readonly queue: QueueService,
    private readonly email: EmailService,
    private readonly sms: SmsService,
    private readonly appointments: AppointmentsService,
    private readonly prescriptions: PrescriptionsService,
    private readonly pharmacy: PharmacyService,
  ) {}

  async onApplicationBootstrap() {
    this.queue.registerHandler('email', (d) => this.email.send(d.to, d.subject, d.html));
    this.queue.registerHandler('sms', (d) => this.sms.send(d.to, d.body));
    this.queue.registerHandler('appointment-reminder', (d) => this.appointments.sendReminder(d.appointmentId, d.kind));
    this.queue.registerHandler('prescription-pdf', async (d) => void (await this.prescriptions.generatePdf(d.prescriptionId)));
    this.queue.registerHandler('expiry-scan', async () => void (await this.pharmacy.expiryScan()));
    if (!env.workersEnabled) return;
    this.queue.startWorkers();
    await this.queue.schedule('expiry-scan', {}, '0 2 * * *');
    this.logger.log(`Workers started (${env.queueDriver})`);
  }
}

@Module({
  imports: [NotificationsModule, AppointmentsModule, PrescriptionsModule, PharmacyModule],
  providers: [JobsRegistrar],
})
export class WorkerModule {}
