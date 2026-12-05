import { Controller, Post, Query } from '@nestjs/common';
import { AdminService } from './admin.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // 兜底：手动清理两年前的信息记录
  @Post('cleanup/expired')
  async cleanup(@Query('beforeYears') beforeYears?: string) {
    const years = beforeYears ? Number(beforeYears) : 2;
    return this.adminService.cleanupOldJobs(years);
  }

  // 手动刷新过期状态（根据 deadline）
  @Post('refresh-expired')
  async refreshExpired() {
    return this.adminService.refreshExpiredFlags();
  }
}
