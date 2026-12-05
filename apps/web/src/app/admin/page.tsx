'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchSources, fetchStats, refreshExpired, triggerCleanup, triggerIngestAll, StatsResponse } from '@/lib/api';

type SourceRow = {
  id: number;
  code: string;
  name: string;
  category: string;
  categoryLabel: string;
  homepageUrl: string | null;
  enabled: boolean;
  jobCount: number;
};

export default function AdminPage() {
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [s, st] = await Promise.all([fetchSources(), fetchStats()]);
      setSources(s);
      setStats(st);
    } catch (e: any) {
      setMessage({ type: 'error', text: e?.message || '加载失败' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const runAll = async () => {
    setBusy('ingest');
    setMessage(null);
    try {
      const res = await triggerIngestAll();
      const summary = (res.results || []).map((r: any) => `${r.source}: +${r.created}/~${r.updated}/=${r.skipped} (抓取${r.fetched})`).join('\n');
      setMessage({ type: 'ok', text: `手动拉取完成（${res.total} 个来源）\n${summary}` });
      await load();
    } catch (e: any) {
      setMessage({ type: 'error', text: e?.message || '拉取失败' });
    } finally {
      setBusy(null);
    }
  };

  const doCleanup = async () => {
    if (!confirm('确认清理两年前的信息记录？此操作会删除数据库中的历史记录。')) return;
    setBusy('cleanup');
    setMessage(null);
    try {
      const res = await triggerCleanup();
      setMessage({ type: 'ok', text: `清理完成：截止 ${res.cutoff}，删除 ${res.deletedTotal} 条（按发布日期 ${res.deletedByPublishDate}，按创建时间 ${res.deletedByCreatedAt}）。` });
      await load();
    } catch (e: any) {
      setMessage({ type: 'error', text: e?.message || '清理失败' });
    } finally {
      setBusy(null);
    }
  };

  const doRefreshExpired = async () => {
    setBusy('refresh');
    setMessage(null);
    try {
      const res = await refreshExpired();
      setMessage({ type: 'ok', text: `过期状态刷新完成：标记过期 ${res.markedExpired} 条，恢复有效 ${res.markedActive} 条。` });
      await load();
    } catch (e: any) {
      setMessage({ type: 'error', text: e?.message || '刷新失败' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="container">
      <header className="header">
        <div>
          <h1 className="title">管理 / 手动拉取</h1>
          <p className="subtitle">手动触发增量拉取、刷新过期状态、清理两年前记录</p>
        </div>
        <div className="header-actions">
          <Link className="btn" href="/">返回列表</Link>
          <button className="btn" onClick={doRefreshExpired} disabled={!!busy}>
            {busy === 'refresh' ? '处理中...' : '刷新过期状态'}
          </button>
          <button className="btn btn-danger" onClick={doCleanup} disabled={!!busy}>
            {busy === 'cleanup' ? '处理中...' : '清理两年前记录'}
          </button>
          <button className="btn btn-primary" onClick={runAll} disabled={!!busy}>
            {busy === 'ingest' ? '拉取中...' : '一键手动拉取（全部启用来源）'}
          </button>
        </div>
      </header>

      {message && (
        <div className={`status-bar ${message.type === 'error' ? 'error' : 'ok'}`} style={{ whiteSpace: 'pre-wrap' }}>
          {message.text}
        </div>
      )}

      <section className="stats">
        <div className="stat-card">
          <div className="stat-label">启用来源</div>
          <div className="stat-value">{sources.filter((s) => s.enabled).length}</div>
          <div className="stat-meta">共 {sources.length} 个来源</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">在招信息</div>
          <div className="stat-value">{stats?.active ?? '-'}</div>
          <div className="stat-meta">未过期</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">已过期</div>
          <div className="stat-value">{stats?.expired ?? '-'}</div>
          <div className="stat-meta">可手动清理历史</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">最近抓取</div>
          <div className="stat-value">{stats?.recentRuns?.length ?? 0}</div>
          <div className="stat-meta">展示最近 10 条记录</div>
        </div>
      </section>

      <div className="panel" style={{ marginBottom: 16 }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>数据源</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>来源名称</th>
                <th>分类</th>
                <th>编码</th>
                <th>状态</th>
                <th>已入库记录</th>
                <th>主页</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="empty">加载中...</td></tr>
              ) : sources.length === 0 ? (
                <tr><td colSpan={7} className="empty">暂无来源，请先执行数据库初始化脚本。</td></tr>
              ) : sources.map((s) => (
                <tr key={s.id}>
                  <td>{s.id}</td>
                  <td>{s.name}</td>
                  <td>{s.categoryLabel}</td>
                  <td className="meta">{s.code}</td>
                  <td>{s.enabled ? <span className="badge badge-active">启用</span> : <span className="badge badge-expired">停用</span>}</td>
                  <td>{s.jobCount}</td>
                  <td>{s.homepageUrl ? <a href={s.homepageUrl} target="_blank" rel="noreferrer">打开</a> : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>最近抓取记录</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>时间</th>
                <th>来源</th>
                <th>触发</th>
                <th>状态</th>
                <th>抓取</th>
                <th>新增</th>
                <th>更新</th>
                <th>跳过</th>
                <th>信息</th>
              </tr>
            </thead>
            <tbody>
              {!stats?.recentRuns?.length ? (
                <tr><td colSpan={9} className="empty">暂无抓取记录</td></tr>
              ) : stats.recentRuns.map((r) => (
                <tr key={r.id}>
                  <td className="meta">{new Date(r.startedAt).toLocaleString('zh-CN')}</td>
                  <td>{r.source}</td>
                  <td>{r.triggerType === 'manual' ? '手动' : '计划'}</td>
                  <td>{r.status === 'success' ? <span className="badge badge-active">成功</span> : r.status === 'failed' ? <span className="badge badge-expired">失败</span> : r.status}</td>
                  <td>{r.fetched}</td>
                  <td>{r.created}</td>
                  <td>{r.updated}</td>
                  <td>{r.skipped}</td>
                  <td className="meta">{r.message || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="footer-note">
        说明：当前内置了通用网页列表适配器与示例(mock)数据源。真实政府站点结构差异较大，建议按站点逐步添加专用适配器（在 <code>apps/api/src/ingest/ingest.service.ts</code> 注册）。手动录入接口：POST <code>/api/ingest/manual</code>。
      </div>
    </div>
  );
}
