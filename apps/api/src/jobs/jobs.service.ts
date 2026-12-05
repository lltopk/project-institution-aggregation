import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@institution/db';
import { PrismaService } from '../prisma/prisma.service';
import { JOB_CATEGORY_LABELS, JobCategory, JobDTO, PaginatedResult } from '@institution/shared';

export interface ListJobsParams {
  category?: JobCategory;
  province?: string;
  city?: string;
  keyword?: string;
  includeExpired?: boolean;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: ListJobsParams): Promise<PaginatedResult<JobDTO>> {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
    const where: Prisma.JobWhereInput = {};

    if (params.category) where.category = params.category;
    if (params.province) where.province = params.province;
    if (params.city) where.city = params.city;
    if (!params.includeExpired) where.isExpired = false;

    if (params.keyword?.trim()) {
      const kw = params.keyword.trim();
      where.OR = [
        { title: { contains: kw, mode: 'insensitive' } },
        { organization: { contains: kw, mode: 'insensitive' } },
        { location: { contains: kw, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await this.prisma.$transaction([
      this.prisma.job.count({ where }),
      this.prisma.job.findMany({
        where,
        include: { source: true },
        orderBy: [{ publishDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      items: items.map((j) => this.toDTO(j)),
      total,
      page,
      pageSize,
    };
  }

  async findById(id: number): Promise<JobDTO & { rawPayload: unknown }> {
    const job = await this.prisma.job.findUnique({ where: { id }, include: { source: true } });
    if (!job) throw new NotFoundException('Job not found');
    return { ...this.toDTO(job), rawPayload: job.rawPayload };
  }

  async stats() {
    const [total, active, byCategory, recentRuns] = await this.prisma.$transaction([
      this.prisma.job.count(),
      this.prisma.job.count({ where: { isExpired: false } }),
      this.prisma.job.groupBy({
        by: ['category'],
        where: { isExpired: false },
        orderBy: { category: 'asc' },
        _count: { _all: true },
      }),
      this.prisma.crawlRun.findMany({
        orderBy: { startedAt: 'desc' },
        take: 10,
        include: { source: true },
      }),
    ]);

    const categoryStats = Object.keys(JOB_CATEGORY_LABELS).map((key) => {
      const k = key as JobCategory;
      const found = byCategory.find((b) => b.category === k);
      const countVal = found?._count && typeof found._count === 'object' ? (found._count._all ?? 0) : 0;
      return {
        category: k,
        label: JOB_CATEGORY_LABELS[k],
        count: countVal,
      };
    });

    return {
      total,
      active,
      expired: total - active,
      byCategory: categoryStats,
      recentRuns: recentRuns.map((r) => ({
        id: r.id,
        source: r.source.name,
        status: r.status,
        triggerType: r.triggerType,
        fetched: r.fetched,
        created: r.created,
        updated: r.updated,
        skipped: r.skipped,
        message: r.message,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt,
      })),
    };
  }

  private toDTO(job: any): JobDTO {
    return {
      id: job.id,
      title: job.title,
      organization: job.organization,
      category: job.category,
      categoryLabel: JOB_CATEGORY_LABELS[job.category as JobCategory] ?? job.category,
      province: job.province,
      city: job.city,
      location: job.location,
      education: job.education,
      headcount: job.headcount,
      publishDate: job.publishDate ? job.publishDate.toISOString().slice(0, 10) : null,
      deadline: job.deadline ? job.deadline.toISOString().slice(0, 10) : null,
      sourceName: job.source?.name ?? '',
      sourceUrl: job.sourceUrl,
      isExpired: job.isExpired,
      createdAt: job.createdAt.toISOString(),
      updatedAt: job.updatedAt.toISOString(),
    };
  }
}
