import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { notFound } from '../../common/app-exception';
import type { AuthContext } from '../../common/decorators';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import type { CreateNursingNoteDto, NursingQueryDto } from './emr.dto';

const noteInclude = {
  nurse: { select: { fullName: true } },
  room: { select: { roomNumber: true } },
  patient: { select: { id: true, user: { select: { fullName: true } } } },
} satisfies Prisma.NursingNoteInclude;

@Injectable()
export class NursingService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthContext, hospitalId: string, dto: CreateNursingNoteDto) {
    if (!(await this.prisma.patient.count({ where: { id: dto.patientId, hospitalId, deletedAt: null } }))) throw notFound('Patient');
    if (dto.roomId && !(await this.prisma.room.count({ where: { id: dto.roomId, hospitalId } }))) throw notFound('Room');
    return this.prisma.nursingNote.create({
      data: {
        hospitalId,
        patientId: dto.patientId,
        roomId: dto.roomId,
        nurseUserId: user.id,
        vitals: dto.vitals as Prisma.InputJsonValue | undefined,
        medicationAdministered: dto.medicationAdministered,
        wardNote: dto.wardNote,
      },
      include: noteInclude,
    });
  }

  async list(hospitalId: string, q: NursingQueryDto) {
    const where: Prisma.NursingNoteWhereInput = {
      hospitalId,
      ...(q.patientId ? { patientId: q.patientId } : {}),
      ...(q.roomId ? { roomId: q.roomId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.nursingNote.findMany({ where, include: noteInclude, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.nursingNote.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }
}
