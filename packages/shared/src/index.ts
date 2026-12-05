export type JobCategory = 'STATE_OWNED' | 'GOVERNMENT' | 'UNIVERSITY';

export const JOB_CATEGORY_LABELS: Record<JobCategory, string> = {
  STATE_OWNED: '国央企型',
  GOVERNMENT: '政府性',
  UNIVERSITY: '高校型',
};

export const REGION_SCOPE = {
  YANGTZE_DELTA: {
    label: '长三角',
    provinces: ['上海市', '江苏省', '浙江省', '安徽省'],
  },
  PEARL_DELTA: {
    label: '珠三角',
    provinces: ['广东省'],
    // 仅珠三角9市；用于采集/展示时的范围提示（实际按 city 字段过滤）
    cities: ['广州市', '深圳市', '珠海市', '佛山市', '惠州市', '东莞市', '中山市', '江门市', '肇庆市'],
  },
} as const;

export interface JobListQuery {
  category?: JobCategory;
  province?: string;
  city?: string;
  keyword?: string;
  includeExpired?: boolean;
  page?: number;
  pageSize?: number;
}

export interface JobDTO {
  id: number;
  title: string;
  organization: string;
  category: JobCategory;
  categoryLabel: string;
  province: string | null;
  city: string | null;
  location: string | null;
  education: string | null;
  headcount: string | null;
  publishDate: string | null;
  deadline: string | null;
  sourceName: string;
  sourceUrl: string;
  isExpired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface IngestResult {
  source: string;
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}
