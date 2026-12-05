import { JobDTO, PaginatedResult } from '@institution/shared';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

export interface StatsResponse {
  total: number;
  active: number;
  expired: number;
  byCategory: { category: string; label: string; count: number }[];
  recentRuns: Array<{
    id: number;
    source: string;
    status: string;
    triggerType: string;
    fetched: number;
    created: number;
    updated: number;
    skipped: number;
    message: string | null;
    startedAt: string;
    finishedAt: string | null;
  }>;
}

export async function fetchJobs(params: Record<string, string | number | boolean | undefined>): Promise<PaginatedResult<JobDTO>> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== false) qs.set(k, String(v));
  });
  const res = await fetch(`${API_BASE}/jobs?${qs.toString()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`加载失败: ${res.status}`);
  return res.json();
}

export async function fetchStats(): Promise<StatsResponse> {
  const res = await fetch(`${API_BASE}/stats`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`加载失败: ${res.status}`);
  return res.json();
}

export async function fetchSources() {
  const res = await fetch(`${API_BASE}/sources`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`加载失败: ${res.status}`);
  return res.json();
}

export async function triggerIngestAll() {
  const res = await fetch(`${API_BASE}/ingest/run-all`, { method: 'POST' });
  if (!res.ok) throw new Error(`触发失败: ${res.status}`);
  return res.json();
}

export async function triggerCleanup() {
  const res = await fetch(`${API_BASE}/admin/cleanup/expired?beforeYears=2`, { method: 'POST' });
  if (!res.ok) throw new Error(`清理失败: ${res.status}`);
  return res.json();
}

export async function refreshExpired() {
  const res = await fetch(`${API_BASE}/admin/refresh-expired`, { method: 'POST' });
  if (!res.ok) throw new Error(`刷新失败: ${res.status}`);
  return res.json();
}
