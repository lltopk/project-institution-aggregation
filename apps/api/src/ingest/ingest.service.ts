import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import * as cheerio from 'cheerio';
import { PrismaService } from '../prisma/prisma.service';
import { IngestResult, JobCategory } from '@institution/shared';

export interface NormalizedJob {
  externalId?: string;
  title: string;
  organization: string;
  category: JobCategory;
  province?: string | null;
  city?: string | null;
  location?: string | null;
  education?: string | null;
  headcount?: string | null;
  publishDate?: Date | null;
  deadline?: Date | null;
  sourceUrl: string;
  rawPayload?: Record<string, unknown>;
}

interface SourceAdapter {
  code: string;
  fetch(): Promise<NormalizedJob[]>;
}

const ALLOWED_PROVINCES = new Set(['上海市', '江苏省', '浙江省', '安徽省', '广东省']);
const PEARL_DELTA_CITIES = new Set(['广州市', '深圳市', '珠海市', '佛山市', '惠州市', '东莞市', '中山市', '江门市', '肇庆市']);
const VALID_CATEGORIES = new Set<JobCategory>(['STATE_OWNED', 'GOVERNMENT', 'UNIVERSITY']);

// 代码层维护分类 key-name 映射（数据库仅存字符串 key）
function toJobCategory(value: string): JobCategory {
  if (VALID_CATEGORIES.has(value as JobCategory)) return value as JobCategory;
  throw new BadRequestException(`Invalid category: ${value}`);
}

@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(private readonly prisma: PrismaService) {}

  async runSource(sourceId: number, triggerType: 'manual' | 'scheduled'): Promise<IngestResult> {
    const source = await this.prisma.source.findUnique({ where: { id: sourceId } });
    if (!source) throw new NotFoundException('Source not found');
    if (!source.enabled) throw new BadRequestException('Source is disabled');

    const run = await this.prisma.crawlRun.create({
      data: { sourceId: source.id, status: 'running', triggerType },
    });

    const result: IngestResult = {
      source: source.name,
      fetched: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };

    try {
      const adapter = this.getAdapter(source);
      const items = await adapter.fetch();
      result.fetched = items.length;

      const cutoff = this.twoYearsAgo();

      for (const item of items) {
        try {
          const normalized = this.normalize(item, source.category);
          if (!normalized.title || !normalized.sourceUrl) {
            result.skipped++;
            continue;
          }
          // 仅保留近两年信息（按发布日期；无发布日期则放行，由后续清理兜底）
          if (normalized.publishDate && normalized.publishDate < cutoff) {
            result.skipped++;
            continue;
          }
          // 地区范围：长三角四省市 + 珠三角九市（广东省内仅珠三角城市）
          if (!this.inRegionScope(normalized)) {
            result.skipped++;
            continue;
          }

          const contentHash = this.hashContent(normalized);
          const existing = await this.prisma.job.findUnique({
            where: { sourceId_sourceUrl: { sourceId: source.id, sourceUrl: normalized.sourceUrl } },
          });

          const payload = {
            sourceId: source.id,
            externalId: normalized.externalId ?? null,
            title: normalized.title,
            organization: normalized.organization,
            category: normalized.category,
            province: normalized.province ?? null,
            city: normalized.city ?? null,
            location: normalized.location ?? null,
            education: normalized.education ?? null,
            headcount: normalized.headcount ?? null,
            publishDate: normalized.publishDate ?? null,
            deadline: normalized.deadline ?? null,
            sourceUrl: normalized.sourceUrl,
            contentHash,
            rawPayload: (normalized.rawPayload as any) ?? null,
            isExpired: this.isExpired(normalized.deadline),
          };

          if (!existing) {
            await this.prisma.job.create({ data: payload });
            result.created++;
          } else if (existing.contentHash !== contentHash) {
            await this.prisma.job.update({ where: { id: existing.id }, data: payload });
            result.updated++;
          } else {
            // 即使内容未变，也刷新过期状态
            const expired = this.isExpired(normalized.deadline);
            if (existing.isExpired !== expired) {
              await this.prisma.job.update({ where: { id: existing.id }, data: { isExpired: expired } });
              result.updated++;
            } else {
              result.skipped++;
            }
          }
        } catch (e: any) {
          result.errors.push(`${item.sourceUrl || item.title}: ${e?.message || String(e)}`);
        }
      }

      await this.prisma.crawlRun.update({
        where: { id: run.id },
        data: { status: 'success', finishedAt: new Date(), ...this.resultCounts(result), message: result.errors.slice(0, 3).join(' | ') || null },
      });
    } catch (e: any) {
      const msg = e?.message || String(e);
      result.errors.push(msg);
      await this.prisma.crawlRun.update({
        where: { id: run.id },
        data: { status: 'failed', finishedAt: new Date(), message: msg },
      });
    }

    this.logger.log(`Ingest ${source.code}: fetched=${result.fetched} created=${result.created} updated=${result.updated} skipped=${result.skipped} errors=${result.errors.length}`);
    return result;
  }

  async runAllEnabled(triggerType: 'manual' | 'scheduled') {
    const sources = await this.prisma.source.findMany({ where: { enabled: true }, orderBy: { id: 'asc' } });
    const results: IngestResult[] = [];
    for (const s of sources) {
      results.push(await this.runSource(s.id, triggerType));
    }
    return { total: results.length, results };
  }

  async manualCreate(body: any) {
    if (!body?.title || !body?.organization || !body?.sourceUrl || !body?.category) {
      throw new BadRequestException('title, organization, sourceUrl, category are required');
    }
    const sourceId = body.sourceId ? Number(body.sourceId) : await this.ensureManualSource(body.category);
    const normalized = this.normalize({
      title: body.title,
      organization: body.organization,
      category: body.category,
      province: body.province ?? null,
      city: body.city ?? null,
      location: body.location ?? null,
      education: body.education ?? null,
      headcount: body.headcount ?? null,
      publishDate: body.publishDate ? new Date(body.publishDate) : null,
      deadline: body.deadline ? new Date(body.deadline) : null,
      sourceUrl: body.sourceUrl,
      rawPayload: { manual: true },
    }, body.category);

    const contentHash = this.hashContent(normalized);
    const job = await this.prisma.job.upsert({
      where: { sourceId_sourceUrl: { sourceId, sourceUrl: normalized.sourceUrl } },
      update: {
        title: normalized.title,
        organization: normalized.organization,
        category: normalized.category,
        province: normalized.province ?? null,
        city: normalized.city ?? null,
        location: normalized.location ?? null,
        education: normalized.education ?? null,
        headcount: normalized.headcount ?? null,
        publishDate: normalized.publishDate ?? null,
        deadline: normalized.deadline ?? null,
        contentHash,
        rawPayload: { manual: true } as any,
        isExpired: this.isExpired(normalized.deadline),
      },
      create: {
        sourceId,
        title: normalized.title,
        organization: normalized.organization,
        category: normalized.category,
        province: normalized.province ?? null,
        city: normalized.city ?? null,
        location: normalized.location ?? null,
        education: normalized.education ?? null,
        headcount: normalized.headcount ?? null,
        publishDate: normalized.publishDate ?? null,
        deadline: normalized.deadline ?? null,
        sourceUrl: normalized.sourceUrl,
        contentHash,
        rawPayload: { manual: true } as any,
        isExpired: this.isExpired(normalized.deadline),
      },
    });
    return { ok: true, id: job.id };
  }

  private async ensureManualSource(category: JobCategory): Promise<number> {
    const code = `manual_${String(category).toLowerCase()}`;
    const existing = await this.prisma.source.findUnique({ where: { code } });
    if (existing) return existing.id;
    const created = await this.prisma.source.create({
      data: {
        code,
        name: `手工录入-${category}`,
        category,
        enabled: true,
      },
    });
    return created.id;
  }

  private getAdapter(source: { code: string; category: string; homepageUrl: string | null; name: string }): SourceAdapter {
    // 真实站点页面结构差异大，这里提供“可运行的通用适配器 + 内置示例数据源”。
    // 后续可按站点新增专用适配器（一个站点一个文件/类），并在此注册。
    const category = toJobCategory(source.category);
    const registry: Record<string, SourceAdapter> = {
      mock_gov: new MockAdapter('mock_gov', 'GOVERNMENT'),
      mock_soe: new MockAdapter('mock_soe', 'STATE_OWNED'),
      mock_university: new MockAdapter('mock_university', 'UNIVERSITY'),
    };

    if (registry[source.code]) return registry[source.code];

    // 默认适配器：尝试抓取首页链接作为“公告列表”（通用兜底，保证手动拉取流程可用）
    return new GenericListingAdapter(source.code, category, source.homepageUrl, source.name);
  }

  private normalize(item: NormalizedJob, fallbackCategory: string): NormalizedJob {
    const title = (item.title || '').replace(/\s+/g, ' ').trim();
    const organization = (item.organization || this.inferOrg(title)).replace(/\s+/g, ' ').trim();
    const province = this.normalizeProvince(item.province || this.inferProvince(title + ' ' + (item.location || '')));
    let city = this.normalizeCity(item.city || this.inferCity(title + ' ' + (item.location || '')));
    if (province === '广东省' && city && !PEARL_DELTA_CITIES.has(city)) {
      // 广东省内非珠三角城市不纳入范围（由上层跳过）
    }
    return {
      ...item,
      title,
      organization: organization || '未知单位',
      category: toJobCategory(String(item.category || fallbackCategory)),
      province,
      city,
      location: item.location?.trim() || null,
      education: item.education?.trim() || null,
      headcount: item.headcount?.trim() || null,
      publishDate: this.toDate(item.publishDate),
      deadline: this.toDate(item.deadline),
      sourceUrl: item.sourceUrl?.trim(),
    };
  }

  private inRegionScope(item: NormalizedJob): boolean {
    if (!item.province) return true; // 无法识别地区时先入库，便于后续人工/规则补全
    if (!ALLOWED_PROVINCES.has(item.province)) return false;
    if (item.province === '广东省') {
      if (!item.city) return true; // 广东省但城市未知，先入库后标注
      return PEARL_DELTA_CITIES.has(item.city);
    }
    return true; // 长三角四省市
  }

  private hashContent(item: NormalizedJob): string {
    const raw = JSON.stringify({
      title: item.title,
      organization: item.organization,
      category: item.category,
      province: item.province || '',
      city: item.city || '',
      location: item.location || '',
      education: item.education || '',
      headcount: item.headcount || '',
      publishDate: item.publishDate ? item.publishDate.toISOString().slice(0, 10) : '',
      deadline: item.deadline ? item.deadline.toISOString().slice(0, 10) : '',
      sourceUrl: item.sourceUrl,
    });
    return createHash('sha256').update(raw).digest('hex');
  }

  private twoYearsAgo(): Date {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 2);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private isExpired(deadline?: Date | null): boolean {
    if (!deadline) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return deadline < today;
  }

  private toDate(v: any): Date | null {
    if (!v) return null;
    if (v instanceof Date && !isNaN(v.getTime())) return v;
    const s = String(v).trim().replace(/[./年]/g, '-').replace(/[月]/g, '-').replace(/日/g, '');
    const m = s.match(/(\d{4}-\d{1,2}-\d{1,2})/);
    if (!m) return null;
    const d = new Date(m[1]);
    if (isNaN(d.getTime())) return null;
    return d;
  }

  private inferOrg(title: string): string {
    // 简单启发式：取“关于XXX公开招聘/招聘…”前缀
    const m = title.match(/^(?:关于)?(.{2,40}?)(?:公开招聘|招聘|引进|遴选|选调|招考|面向|202\d)/);
    return m?.[1]?.replace(/[：:（）()《》]/g, '').trim() || '未知单位';
  }

  private normalizeProvince(v?: string | null): string | null {
    if (!v) return null;
    const s = v.trim();
    const map: Record<string, string> = { 上海: '上海市', 江苏: '江苏省', 浙江: '浙江省', 安徽: '安徽省', 广东: '广东省' };
    for (const [k, val] of Object.entries(map)) if (s.includes(k)) return val;
    return s || null;
  }

  private normalizeCity(v?: string | null): string | null {
    if (!v) return null;
    const s = v.trim();
    const m = s.match(/([\u4e00-\u9fa5]{2,}市)/);
    return m ? m[1] : (s || null);
  }

  private inferProvince(text: string): string | null {
    const pairs = [
      ['上海', '上海市'],
      ['江苏', '江苏省'],
      ['南京', '江苏省'], ['苏州', '江苏省'], ['无锡', '江苏省'], ['常州', '江苏省'], ['南通', '江苏省'], ['扬州', '江苏省'], ['镇江', '江苏省'], ['泰州', '江苏省'], ['盐城', '江苏省'], ['淮安', '江苏省'], ['连云港', '江苏省'], ['宿迁', '江苏省'], ['徐州', '江苏省'],
      ['浙江', '浙江省'],
      ['杭州', '浙江省'], ['宁波', '浙江省'], ['温州', '浙江省'], ['嘉兴', '浙江省'], ['湖州', '浙江省'], ['绍兴', '浙江省'], ['金华', '浙江省'], ['舟山', '浙江省'], ['台州', '浙江省'], ['丽水', '浙江省'],
      ['安徽', '安徽省'],
      ['合肥', '安徽省'], ['芜湖', '安徽省'], ['蚌埠', '安徽省'], ['马鞍山', '安徽省'], ['安庆', '安徽省'], ['滁州', '安徽省'],
      ['广东', '广东省'], ['广州', '广东省'], ['深圳', '广东省'], ['珠海', '广东省'], ['佛山', '广东省'], ['惠州', '广东省'], ['东莞', '广东省'], ['中山', '广东省'], ['江门', '广东省'], ['肇庆', '广东省'],
    ] as const;
    for (const [k, v] of pairs) if (text.includes(k)) return v;
    return null;
  }

  private inferCity(text: string): string | null {
    const cities = ['上海市','南京市','苏州市','无锡市','常州市','南通市','扬州市','镇江市','泰州市','盐城市','淮安市','连云港市','宿迁市','徐州市','杭州市','宁波市','温州市','嘉兴市','湖州市','绍兴市','金华市','舟山市','台州市','丽水市','合肥市','芜湖市','蚌埠市','马鞍山市','安庆市','滁州市','广州市','深圳市','珠海市','佛山市','惠州市','东莞市','中山市','江门市','肇庆市'];
    for (const c of cities) if (text.includes(c) || text.includes(c.replace('市', ''))) return c;
    return null;
  }

  private resultCounts(result: IngestResult) {
    return { fetched: result.fetched, created: result.created, updated: result.updated, skipped: result.skipped };
  }
}

/** 通用兜底适配器：抓取页面上的招聘相关链接 */
class GenericListingAdapter implements SourceAdapter {
  constructor(
    public code: string,
    private category: JobCategory,
    private homepageUrl: string | null,
    private sourceName: string,
  ) {}

  async fetch(): Promise<NormalizedJob[]> {
    const url = this.homepageUrl;
    if (!url) return [];

    try {
      const html = await fetchText(url);
      const $ = cheerio.load(html);
      const items: NormalizedJob[] = [];
      const seen = new Set<string>();

      $('a').each((_, el) => {
        const title = $(el).text().replace(/\s+/g, ' ').trim();
        const href = ($(el).attr('href') || '').trim();
        if (!title || title.length < 8) return;
        if (!/招聘|事业单位|公告|引进|遴选|选调|人才|岗位/.test(title)) return;
        const abs = resolveUrl(url, href);
        if (!abs || seen.has(abs)) return;
        seen.add(abs);
        const dateText = $(el).parent().text();
        items.push({
          title,
          organization: this.sourceName || '未知单位',
          category: this.category,
          province: inferProvinceFromName(this.sourceName || ''),
          sourceUrl: abs,
          publishDate: parseDateFromText(dateText),
          rawPayload: { adapter: 'generic', from: url },
        });
      });

      return items.slice(0, 50);
    } catch {
      // 通用适配器失败时返回空，避免阻塞其他来源
      return [];
    }
  }
}

/** 内置示例数据源：用于本地联调/演示（可在管理端触发拉取看到效果） */
class MockAdapter implements SourceAdapter {
  constructor(public code: string, private category: JobCategory) {}

  async fetch(): Promise<NormalizedJob[]> {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const d = (offsetDays: number) => {
      const x = new Date(today);
      x.setDate(x.getDate() + offsetDays);
      return x;
    };
    if (this.category === 'GOVERNMENT') {
      return [
        { title: '上海市某区事业单位2026年公开招聘工作人员公告', organization: '上海市某区人力资源和社会保障局', category: 'GOVERNMENT', province: '上海市', city: '上海市', location: '上海市浦东新区', publishDate: d(-2), deadline: d(15), sourceUrl: 'https://example.local/gov/sh/001', rawPayload: { mock: true } },
        { title: '苏州市某事业单位2026年度公开招聘公告', organization: '苏州市某事业单位', category: 'GOVERNMENT', province: '江苏省', city: '苏州市', location: '江苏省苏州市', publishDate: d(-5), deadline: d(10), sourceUrl: 'https://example.local/gov/js/001', rawPayload: { mock: true } },
        { title: '杭州市西湖区事业单位公开招聘工作人员公告', organization: '杭州市西湖区人社局', category: 'GOVERNMENT', province: '浙江省', city: '杭州市', location: '浙江省杭州市西湖区', publishDate: d(-10), deadline: d(-1), sourceUrl: 'https://example.local/gov/zj/001', rawPayload: { mock: true } },
        { title: '深圳市某街道办事处事业单位招聘公告', organization: '深圳市某街道办事处', category: 'GOVERNMENT', province: '广东省', city: '深圳市', location: '广东省深圳市南山区', publishDate: d(-1), deadline: d(20), sourceUrl: 'https://example.local/gov/gd/001', rawPayload: { mock: true } },
      ];
    }
    if (this.category === 'STATE_OWNED') {
      return [
        { title: '某央企下属单位2026届校园招聘公告(上海)', organization: '中国某某集团有限公司', category: 'STATE_OWNED', province: '上海市', city: '上海市', location: '上海市', publishDate: d(-3), deadline: d(30), sourceUrl: 'https://example.local/soe/001', rawPayload: { mock: true } },
        { title: '广州国企管理岗社会招聘公告', organization: '广州某国有企业', category: 'STATE_OWNED', province: '广东省', city: '广州市', location: '广东省广州市天河区', publishDate: d(-7), deadline: d(12), sourceUrl: 'https://example.local/soe/002', rawPayload: { mock: true } },
      ];
    }
    return [
      { title: '华东某高校2026年人才引进公告', organization: '华东某高校', category: 'UNIVERSITY', province: '上海市', city: '上海市', location: '上海市', education: '博士', publishDate: d(-4), deadline: d(60), sourceUrl: 'https://example.local/uni/001', rawPayload: { mock: true } },
      { title: '南京某大学专任教师招聘启事', organization: '南京某大学', category: 'UNIVERSITY', province: '江苏省', city: '南京市', location: '江苏省南京市', education: '硕士及以上', publishDate: d(-12), deadline: d(25), sourceUrl: 'https://example.local/uni/002', rawPayload: { mock: true } },
      { title: '中山大学某学院科研助理招聘公告', organization: '中山大学', category: 'UNIVERSITY', province: '广东省', city: '广州市', location: '广东省广州市', publishDate: d(-6), deadline: d(18), sourceUrl: 'https://example.local/uni/003', rawPayload: { mock: true } },
    ];
  }
}

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; InstitutionJobAggregator/0.1; +local-use)',
        'Accept': 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // 简单编码处理：优先 utf-8，若包含大量替换符则尝试 gbk
    let text = buf.toString('utf-8');
    const bad = (text.match(/�/g) || []).length;
    if (bad > 5) {
      try {
        const decoder = new TextDecoder('gbk');
        text = decoder.decode(buf);
      } catch {
        // ignore
      }
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function resolveUrl(base: string, href: string): string | null {
  try {
    if (!href || href.startsWith('javascript:') || href.startsWith('#')) return null;
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function parseDateFromText(text: string): Date | null {
  const m = text.match(/(20\d{2})[.\-/年](\d{1,2})[.\-/月](\d{1,2})/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

function inferProvinceFromName(name: string): string | null {
  const pairs: Array<[string, string]> = [['上海', '上海市'], ['江苏', '江苏省'], ['浙江', '浙江省'], ['安徽', '安徽省'], ['广东', '广东省'], ['广州', '广东省'], ['深圳', '广东省']];
  for (const [k, v] of pairs) if (name.includes(k)) return v;
  return null;
}
