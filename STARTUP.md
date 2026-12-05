# 启动指南

本文档说明如何在本地启动「中国政府型单位招聘信息聚合系统」（前端 Next.js + 后端 NestJS + PostgreSQL/Prisma）。

## 1. 环境准备

- **Node.js**：建议 20+（本项目已在 Node 26 / npm 11 下验证构建）
- **npm**：随 Node 安装即可（项目使用 npm workspaces）
- **PostgreSQL**：本地已安装并可连接（README 约定示例：WSL 中的 PostgreSQL 17，`127.0.0.1:5433`，用户名 `postgres`，密码 `root`）

> 无需账号/订阅推送能力，无需额外 Redis/消息队列。

## 2. 配置环境变量

在项目根目录创建 `.env`（可从模板复制）：

```powershell
Copy-Item .env.example .env
```

`.env` 示例内容（按实际环境修改）：

```env
# PostgreSQL（本地 WSL）
DATABASE_URL="postgresql://postgres:root@127.0.0.1:5433/institution_jobs?schema=public"

# API
API_PORT=3001
API_PREFIX=/api
CORS_ORIGIN=http://localhost:3000

# Web
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

说明：
- `DATABASE_URL` 请与本地 PostgreSQL 实际地址/端口/账号/库名一致。
- 若修改了 API 端口或前缀，需要同步修改 `NEXT_PUBLIC_API_URL` 和 `CORS_ORIGIN`。

## 3. 初始化数据库

### 3.1 创建数据库

先在 PostgreSQL 中创建数据库（库名与 `DATABASE_URL` 一致，例如 `institution_jobs`）：

```sql
CREATE DATABASE institution_jobs;
```

### 3.2 执行初始化 SQL

项目 SQL 变更统一放在 `Scripts/` 目录，并同步维护全量脚本 `Scripts/full-db.sql`。

**方式 A（推荐，新库直接执行全量脚本）：**

```bash
psql "postgresql://postgres:root@127.0.0.1:5433/institution_jobs" -f Scripts/full-db.sql
```

**方式 B（按变更顺序执行）：**

```bash
psql "postgresql://postgres:root@127.0.0.1:5433/institution_jobs" -f Scripts/2026-12-05.001_init_schema.sql
psql "postgresql://postgres:root@127.0.0.1:5433/institution_jobs" -f Scripts/2026-12-05.002_add_mock_sources.sql
```

> 在 Windows 上可使用 WSL 中的 `psql`，或已安装的 PostgreSQL 客户端执行上述命令。

## 4. 安装依赖与生成客户端

在项目根目录执行：

```powershell
npm install
npm run db:generate
```

说明：
- `npm install` 会安装 monorepo 下所有 workspace 依赖。
- `npm run db:generate` 会根据 `packages/db/prisma/schema.prisma` 生成 Prisma Client。
- 若安装过程中看到 `install-scripts ... not yet covered by allowScripts` 的提示，通常不影响依赖安装结果；如 Prisma Client 未生成，再单独执行 `npm run db:generate`。

## 5. 启动服务

### 5.1 开发模式（推荐）

同时启动 API 和 Web：

```powershell
npm run dev
```

启动后访问：
- 前端页面：http://localhost:3000
- 后端 API：http://localhost:3001/api

也可分别启动：

```powershell
npm run dev:api   # 仅启动 NestJS API
npm run dev:web   # 仅启动 Next.js Web
```

### 5.2 生产构建与启动

```powershell
npm run build
npm run start -w apps/api
npm run start -w apps/web
```

（两个服务需分别启动，建议两个终端窗口。）

## 6. 验证与使用

1. 打开 http://localhost:3000 ，可看到招聘信息聚合列表页（按“政府性/国央企型/高校型”分类）。
2. 进入 http://localhost:3000/admin 管理页：
   - 点击 **“一键手动拉取（全部启用来源）”** 触发增量拉取。
   - 系统内置了 3 个本地演示（mock）数据源，可用于快速验收拉取、入库、展示流程。
   - 点击 **“刷新过期状态”** 根据截止日期更新过期标记。
   - 点击 **“清理两年前记录”** 执行兜底清理（会删除历史记录，操作前有确认提示）。
3. 列表页支持按省份/城市/关键词筛选，默认隐藏已过期信息（可勾选“显示已过期”）。

## 7. 常用命令

```powershell
npm run dev            # 同时启动前后端（开发模式）
npm run build          # 构建 shared/db/api/web
npm run db:generate    # 生成 Prisma Client
npm run db:push        # 将 Prisma schema 推送到数据库（开发便捷方式）
npm run typecheck      # 全仓库类型检查
```

## 8. 常见问题

- **API 启动报数据库连接失败**：检查 `.env` 中 `DATABASE_URL`、PostgreSQL 是否启动、端口/账号密码/库名是否正确。
- **页面能打开但列表为空**：先确认已执行 SQL 初始化；再到 `/admin` 页面点击手动拉取（mock 来源可直接产出示例数据）。
- **真实站点拉取结果为空/较少**：真实政府/招聘网站结构差异大且可能有反爬限制。当前提供通用列表适配器作为兜底，实际接入需在 `apps/api/src/ingest/ingest.service.ts` 中按站点补充专用适配器。
- **端口冲突**：修改 `.env` 中 `API_PORT` / Web 启动端口（`apps/web/package.json` 中 `next dev -p 3000`），并同步 `NEXT_PUBLIC_API_URL`、`CORS_ORIGIN`。
- **SQL 变更规范**：后续任何数据库结构/数据变更，必须新增 `Scripts/日期.序号_描述.sql`，并同步更新 `Scripts/full-db.sql`（见 `AGENTS.md`）。
