-- 2026-12-05.001 初始化数据库结构
-- 中国政府型单位招聘信息聚合系统

BEGIN;

-- 分类字段使用字符串（STATE_OWNED/GOVERNMENT/UNIVERSITY），代码层维护 key-name 映射
CREATE TABLE IF NOT EXISTS sources (
    id            SERIAL PRIMARY KEY,
    code          VARCHAR(64)  NOT NULL UNIQUE,
    name          VARCHAR(128) NOT NULL,
    category      VARCHAR(32)  NOT NULL,
    homepage_url  TEXT,
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_sources_category CHECK (category IN ('STATE_OWNED', 'GOVERNMENT', 'UNIVERSITY'))
);

CREATE TABLE IF NOT EXISTS jobs (
    id            SERIAL PRIMARY KEY,
    source_id     INTEGER      NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
    external_id   VARCHAR(256),
    title         VARCHAR(512) NOT NULL,
    organization  VARCHAR(256) NOT NULL,
    category      VARCHAR(32)  NOT NULL,
    province      VARCHAR(64),
    city          VARCHAR(64),
    location      VARCHAR(256),
    education     VARCHAR(128),
    headcount     VARCHAR(64),
    publish_date  DATE,
    deadline      DATE,
    source_url    TEXT         NOT NULL,
    content_hash  VARCHAR(64)  NOT NULL,
    raw_payload   JSONB,
    is_expired    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_jobs_source_url UNIQUE (source_id, source_url),
    CONSTRAINT chk_jobs_category CHECK (category IN ('STATE_OWNED', 'GOVERNMENT', 'UNIVERSITY'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_category ON jobs(category);
CREATE INDEX IF NOT EXISTS idx_jobs_province_city ON jobs(province, city);
CREATE INDEX IF NOT EXISTS idx_jobs_publish_date ON jobs(publish_date DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_deadline ON jobs(deadline);
CREATE INDEX IF NOT EXISTS idx_jobs_is_expired ON jobs(is_expired);
CREATE INDEX IF NOT EXISTS idx_jobs_content_hash ON jobs(content_hash);
CREATE INDEX IF NOT EXISTS idx_jobs_title_org ON jobs USING gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(organization, '')));

CREATE TABLE IF NOT EXISTS crawl_runs (
    id           SERIAL PRIMARY KEY,
    source_id    INTEGER      NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
    status       VARCHAR(32)  NOT NULL, -- running/success/failed
    trigger_type VARCHAR(32)  NOT NULL, -- manual/scheduled
    fetched      INTEGER      NOT NULL DEFAULT 0,
    created      INTEGER      NOT NULL DEFAULT 0,
    updated      INTEGER      NOT NULL DEFAULT 0,
    skipped      INTEGER      NOT NULL DEFAULT 0,
    message      TEXT,
    started_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    finished_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crawl_runs_source_started ON crawl_runs(source_id, started_at DESC);

-- 预置数据源（可按需启用/扩展）
INSERT INTO sources (code, name, category, homepage_url, enabled) VALUES
('shanghai_gov',      '上海市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT',  'https://rsj.sh.gov.cn',  true),
('jiangsu_gov',       '江苏省人力资源和社会保障厅-人事考试/招聘', 'GOVERNMENT',  'https://jshrss.jiangsu.gov.cn', true),
('zhejiang_gov',      '浙江省人力资源和社会保障厅-事业单位招聘', 'GOVERNMENT',  'https://rlsbt.zj.gov.cn', true),
('anhui_gov',         '安徽省人力资源和社会保障厅-事业单位招聘', 'GOVERNMENT',  'https://hrss.ah.gov.cn', true),
('guangdong_gov',     '广东省人力资源和社会保障厅-事业单位招聘', 'GOVERNMENT',  'https://hrss.gd.gov.cn', true),
('sz_gov',            '深圳市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT',  'https://hrss.sz.gov.cn', true),
('guangzhou_gov',     '广州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT',  'https://rsj.gz.gov.cn', true),
('icc_sac',           '国资委央企招聘平台(国聘)',                'STATE_OWNED', 'https://www.iguopin.com', true),
('sasac_local',       '地方国企/市属平台(示例)',                 'STATE_OWNED', 'https://www.iguopin.com', true),
('university_common',  '高校人才网/高校招聘(聚合源)',             'UNIVERSITY',  'https://www.gaoxiaojob.com', true)
ON CONFLICT (code) DO NOTHING;

COMMIT;
