import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async cleanupOldJobs(beforeYears = 2) {
    const years = Math.max(1, Math.min(10, beforeYears));
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - years);
    cutoff.setHours(0, 0, 0, 0);

    // 删除两年前发布的记录；若 publish_date 为空则按 created_at 判断
    const deletedByPublishDate = await this.prisma.job.deleteMany({
      where: { publishDate: { lt: cutoff } },
    });
    const deletedByCreatedAt = await this.prisma.job.deleteMany({
      where: { publishDate: null, createdAt: { lt: cutoff } },
    });

    return {
      ok: true,
      cutoff: cutoff.toISOString().slice(0, 10),
      deletedByPublishDate: deletedByPublishDate.count,
      deletedByCreatedAt: deletedByCreatedAt.count,
      deletedTotal: deletedByPublishDate.count + deletedByCreatedAt.count,
    };
  }

  async refreshExpiredFlags() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const markExpired = await this.prisma.job.updateMany({
      where: { deadline: { lt: today }, isExpired: false },
      data: { isExpired: true },
    });
    const markActive = await this.prisma.job.updateMany({
      where: {
        isExpired: true,
        OR: [{ deadline: null }, { deadline: { gte: today } }],
      },
      data: { isExpired: false },
    });

    return {
      ok: true,
      markedExpired: markExpired.count,
      markedActive: markActive.count,
    };
  }
}
