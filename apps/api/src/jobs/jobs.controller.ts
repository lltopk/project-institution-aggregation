import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobCategory } from '@institution/shared';

@Controller()
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get('jobs')
  async list(
    @Query('category') category?: JobCategory,
    @Query('province') province?: string,
    @Query('city') city?: string,
    @Query('keyword') keyword?: string,
    @Query('includeExpired') includeExpired?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.jobsService.list({
      category,
      province,
      city,
      keyword,
      includeExpired: includeExpired === 'true',
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    });
  }

  @Get('jobs/:id')
  async detail(@Param('id', ParseIntPipe) id: number) {
    return this.jobsService.findById(id);
  }

  @Get('stats')
  async stats() {
    return this.jobsService.stats();
  }
}
