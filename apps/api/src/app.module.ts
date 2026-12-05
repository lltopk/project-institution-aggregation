import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { JobsModule } from './jobs/jobs.module';
import { SourcesModule } from './sources/sources.module';
import { IngestModule } from './ingest/ingest.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [PrismaModule, JobsModule, SourcesModule, IngestModule, AdminModule],
})
export class AppModule {}
