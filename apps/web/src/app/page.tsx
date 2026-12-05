'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { JOB_CATEGORY_LABELS, JobCategory, JobDTO } from '@institution/shared';
import { fetchJobs, fetchStats, StatsResponse } from '@/lib/api';

const CATEGORIES: { key: '' | JobCategory; label: string }[] = [
  { key: '', label: '全部' },
  { key: 'GOVERNMENT', label: JOB_CATEGORY_LABELS.GOVERNMENT },
  { key: 'STATE_OWNED', label: JOB_CATEGORY_LABELS.STATE_OWNED },
  { key: 'UNIVERSITY', label: JOB_CATEGORY_LABELS.UNIVERSITY },
];

const PROVINCES = ['上海市', '江苏省', '浙江省', '安徽省', '广东省'];
const CITIES_BY_PROVINCE: Record<string, string[]> = {
  上海市: ['上海市'],
  江苏省: ['南京市', '苏州市', '无锡市', '常州市', '南通市', '扬州市', '镇江市', '泰州市', '盐城市', '淮安市', '连云港市', '宿迁市', '徐州市'],
  浙江省: ['杭州市', '宁波市', '温州市', '嘉兴市', '湖州市', '绍兴市', '金华市', '舟山市', '台州市', '丽水市'],
  安徽省: ['合肥市', '芜湖市', '蚌埠市', '马鞍山市', '安庆市', '滁州市'],
  广东省: ['广州市', '深圳市', '珠海市', '佛山市', '惠州市', '东莞市', '中山市', '江门市', '肇庆市'],
};

function categoryBadgeClass(category: string) {
  if (category === 'GOVERNMENT') return 'badge badge-gov';
  if (category === 'STATE_OWNED') return 'badge badge-soe';
  if (category === 'UNIVERSITY') return 'badge badge-uni';
  return 'badge';
}

function formatDate(v: string | null) {
  return v || '-';
}

export default function HomePage() {
  const [category, setCategory] = useState<'' | JobCategory>('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [keyword, setKeyword] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [includeExpired, setIncludeExpired] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [items, setItems] = useState<JobDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);

  const cityOptions = useMemo(() => (province ? CITIES_BY_PROVINCE[province] || [] : []), [province]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchJobs({
        category: category || undefined,
        province: province || undefined,
        city: city || undefined,
        keyword: keyword || undefined,
        includeExpired: includeExpired || undefined,
        page,
        pageSize,
      });
      setItems(data.items);
      setTotal(data.total);
    } catch (e: any) {
      setError(e?.message || '加载失败');
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [category, province, city, keyword, includeExpired, page, pageSize]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await fetchStats());
    } catch {
      // stats 不阻塞主列表
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadStats(); }, [loadStats]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setKeyword(keywordInput.trim());
  };

  const onCategoryChange = (next: '' | JobCategory) => {
    setCategory(next);
    setPage(1);
  };

  const onProvinceChange = (value: string) => {
    setProvince(value);
    setCity('');
    setPage(1);
  };

  const countForCategory = (key: '' | JobCategory) => {
    if (!stats) return null;
    if (key === '') return stats.active;
    return stats.byCategory.find((c) => c.category === key)?.count ?? 0;
  };

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1 className="title">政企事业单位招聘信息聚合</h1>
          <p className="subtitle">聚焦长三角与珠三角 · 近两年信息 · 支持手动增量拉取与清理</p>
        </div>
        <div className="header-actions">
          <Link className="btn" href="/admin">管理/拉取</Link>
          <a className="btn" href="https://rsj.sh.gov.cn" target="_blank" rel="noreferrer">信息以原公告为准</a>
        </div>
      </header>

      <section className="stats">
        <div className="stat-card">
          <div className="stat-label">在招信息</div>
          <div className="stat-value">{stats?.active ?? '-'}</div>
          <div className="stat-meta">未过期且在展示范围内</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">信息总量</div>
          <div className="stat-value">{stats?.total ?? '-'}</div>
          <div className="stat-meta">含已过期记录</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">政府性</div>
          <div className="stat-value">{stats?.byCategory.find((c) => c.category === 'GOVERNMENT')?.count ?? '-'}</div>
          <div className="stat-meta">事业单位/政府类</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">国央企 + 高校</div>
          <div className="stat-value">
            {stats ? (stats.byCategory.find((c) => c.category === 'STATE_OWNED')?.count ?? 0) + (stats.byCategory.find((c) => c.category === 'UNIVERSITY')?.count ?? 0) : '-'}
          </div>
          <div className="stat-meta">国央企型 / 高校型</div>
        </div>
      </section>

      <div className="tabs">
        {CATEGORIES.map((c) => {
          const count = countForCategory(c.key);
          return (
            <button
              key={c.key || 'all'}
              className={`tab ${category === c.key ? 'active' : ''}`}
              onClick={() => onCategoryChange(c.key)}
            >
              {c.label}
              {count !== null && <span className="count">{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="panel">
        <form className="filters" onSubmit={onSearch}>
          <div className="field">
            <label>关键词</label>
            <input
              className="input"
              placeholder="搜索标题 / 单位 / 地点"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
            />
          </div>
          <div className="field">
            <label>省份（范围）</label>
            <select className="select" value={province} onChange={(e) => onProvinceChange(e.target.value)}>
              <option value="">全部（长三角+珠三角）</option>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="field">
            <label>城市</label>
            <select className="select" value={city} onChange={(e) => { setCity(e.target.value); setPage(1); }} disabled={!province}>
              <option value="">{province ? '全部城市' : '先选择省份'}</option>
              {cityOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>状态</label>
            <label className="checkbox-row">
              <input type="checkbox" checked={includeExpired} onChange={(e) => { setIncludeExpired(e.target.checked); setPage(1); }} />
              显示已过期
            </label>
          </div>
          <div className="field">
            <label>&nbsp;</label>
            <button className="btn btn-primary" type="submit">查询</button>
          </div>
        </form>

        {error && <div className="status-bar error">加载失败：{error}（请确认 API 服务已启动，且数据库已初始化）</div>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: '34%' }}>招聘标题</th>
                <th style={{ width: '18%' }}>单位</th>
                <th style={{ width: '10%' }}>分类</th>
                <th style={{ width: '10%' }}>地区</th>
                <th style={{ width: '8%' }}>发布时间</th>
                <th style={{ width: '8%' }}>截止日期</th>
                <th style={{ width: '12%' }}>来源</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="empty">正在加载...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={7} className="empty">暂无数据。可前往“管理/拉取”页面执行手动拉取，或先录入示例数据。</td></tr>
              ) : (
                items.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <div className="title-cell">
                        <a href={job.sourceUrl} target="_blank" rel="noreferrer">{job.title}</a>
                      </div>
                      <div className="meta">
                        {job.education ? `学历：${job.education}` : ''}
                        {job.education && job.headcount ? ' · ' : ''}
                        {job.headcount ? `人数：${job.headcount}` : ''}
                        {!job.education && !job.headcount ? `更新时间：${formatDate(job.updatedAt.slice(0, 10))}` : ''}
                      </div>
                    </td>
                    <td className="org-cell">{job.organization}</td>
                    <td><span className={categoryBadgeClass(job.category)}>{job.categoryLabel}</span></td>
                    <td>{[job.province, job.city].filter(Boolean).join(' / ') || job.location || '-'}</td>
                    <td>{formatDate(job.publishDate)}</td>
                    <td>
                      <div>{formatDate(job.deadline)}</div>
                      <div style={{ marginTop: 4 }}>
                        {job.isExpired
                          ? <span className="badge badge-expired">已过期</span>
                          : <span className="badge badge-active">有效</span>}
                      </div>
                    </td>
                    <td className="meta">{job.sourceName || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <div className="page-info">
            共 {total} 条，第 {page} / {totalPages} 页
          </div>
          <div className="page-actions">
            <button className="btn" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>上一页</button>
            <button className="btn" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>下一页</button>
          </div>
        </div>
      </div>

      <div className="footer-note">
        数据来源于各公开网站，本平台仅做信息聚合展示；招聘信息请以原始公告为准。地区范围：长三角（沪苏浙皖）与珠三角（粤内9市）。默认展示近两年信息。
      </div>
    </div>
  );
}
