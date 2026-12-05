import { Body, Controller, Param, ParseIntPipe, Post } from '@nestjs/common';
import { IngestService } from './ingest.service';

@Controller('ingest')
export class IngestController {
  constructor(private readonly ingestService: IngestService) {}

  // 手动触发指定来源增量拉取
  @Post('sources/:id/run')
  async runSource(@Param('id', ParseIntPipe) id: number) {
    return this.ingestService.runSource(id, 'manual');
  }

  // 手动触发全部启用来源增量拉取
  @Post('run-all')
  async runAll() {
    return this.ingestService.runAllEnabled('manual');
  }

  // 手动导入单条招聘信息（兜底：对难抓取站点可手工录入/粘贴）
  @Post('manual')
  async manualCreate(@Body() body: any) {
    return this.ingestService.manualCreate(body);
  }
}
