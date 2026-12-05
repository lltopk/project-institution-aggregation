import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JOB_CATEGORY_LABELS } from '@institution/shared';
import { JobCategory } from '@institution/db';

@Injectable()
export class SourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const sources = await this.prisma.source.findMany({
      orderBy: [{ category: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { jobs: true } } },
    });
    return sources.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      category: s.category,
      categoryLabel: JOB_CATEGORY_LABELS[s.category as JobCategory],
      homepageUrl: s.homepageUrl,
      enabled: s.enabled,
      jobCount: s._count.jobs,
      updatedAt: s.updatedAt,
    }));
  }
}
