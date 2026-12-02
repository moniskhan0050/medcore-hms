import { Controller, Get, Param, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { forbidden } from '../../common/app-exception';
import { CurrentUser, type AuthContext } from '../../common/decorators';
import { PrismaService } from '../../common/prisma.service';
import { StorageService } from '../../common/storage.service';

const CATEGORIES = new Set(['attachments', 'signatures', 'lab-reports', 'prescriptions']);

/**
 * Serves stored files. TenantGuard already rejects a foreign :hospitalId; patients additionally
 * only get files linked to their own records (approved lab reports, own Rx PDFs, own attachments).
 */
@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Get(':hospitalId/:category/:name')
  @ApiOperation({ summary: 'Download a stored file (tenant + ownership checked)' })
  async get(
    @CurrentUser() user: AuthContext,
    @Param('hospitalId') hospitalId: string,
    @Param('category') category: string,
    @Param('name') name: string,
  ) {
    if (!CATEGORIES.has(category)) throw forbidden();
    const key = `${hospitalId}/${category}/${name}`;
    const url = this.storage.urlFor(key);
    if (user.role === 'PATIENT') await this.assertPatientOwns(user, category, url);
    const file = await this.storage.get(key);
    return new StreamableFile(file.body, { type: file.contentType, disposition: `inline; filename="${name}"` });
  }

  private async assertPatientOwns(user: AuthContext, category: string, url: string) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!patient) throw forbidden();
    let owned = 0;
    if (category === 'attachments') {
      owned = await this.prisma.medicalRecord.count({ where: { patientId: patient.id, attachments: { array_contains: [url] } } });
    } else if (category === 'lab-reports') {
      owned = await this.prisma.labOrder.count({ where: { reportPdfUrl: url, status: 'APPROVED', medicalRecord: { patientId: patient.id } } });
    } else if (category === 'prescriptions') {
      owned = await this.prisma.prescription.count({ where: { pdfUrl: url, medicalRecord: { patientId: patient.id } } });
    }
    if (!owned) throw forbidden('This file is not part of your records');
  }
}
