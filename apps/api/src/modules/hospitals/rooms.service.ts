import { Injectable } from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import { forbidden, notFound } from '../../common/app-exception';
import { Paginated, skipTake } from '../../common/pagination';
import { PrismaService } from '../../common/prisma.service';
import type { CreateRoomDto, RoomQueryDto, UpdateRoomDto } from './hospitals.dto';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(hospitalId: string, q: RoomQueryDto) {
    const where: Prisma.RoomWhereInput = {
      hospitalId,
      ...(q.type ? { type: q.type } : {}),
      ...(q.occupied !== undefined ? { isOccupied: q.occupied } : {}),
      ...(q.search ? { roomNumber: { contains: q.search, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.room.findMany({ where, include: { department: { select: { name: true } } }, orderBy: { roomNumber: 'asc' }, ...skipTake(q) }),
      this.prisma.room.count({ where }),
    ]);
    return Paginated.of(rows, total, q);
  }

  async create(hospitalId: string, dto: CreateRoomDto) {
    const dept = await this.prisma.department.findFirst({ where: { id: dto.departmentId, hospitalId } });
    if (!dept) throw notFound('Department');
    return this.prisma.room.create({ data: { ...dto, hospitalId } });
  }

  /** Nurses and receptionists may only toggle bed occupancy; pricing/type changes are admin-only. */
  async update(hospitalId: string, id: string, dto: UpdateRoomDto, role: Role) {
    const room = await this.prisma.room.findFirst({ where: { id, hospitalId } });
    if (!room) throw notFound('Room');
    if (role !== 'HOSPITAL_ADMIN' && (dto.dailyRate !== undefined || dto.type !== undefined)) {
      throw forbidden('Only hospital admins can change room type or rate');
    }
    return this.prisma.room.update({ where: { id }, data: dto, include: { department: { select: { name: true } } } });
  }
}
