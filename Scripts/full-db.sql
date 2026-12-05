-- =============================================
-- 全量数据库脚本 (full-db.sql)
-- 中国政府型单位招聘信息聚合系统
-- 说明：本文件为当前数据库结构的全量快照。
-- 每次新增变更脚本(Scripts/日期.序号_描述.sql)后，必须同步更新本文件。
-- =============================================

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
('guangdong_gov',     '广东省人力资源和社会保障厅-事业单位招聘', 'GOVERNMENT',  'https://hrss.gd.gov.cn', true),
('sz_gov',            '深圳市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT',  'https://hrss.sz.gov.cn', true),
('guangzhou_gov',     '广州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT',  'https://rsj.gz.gov.cn', true),
('icc_sac',           '国资委央企招聘平台(国聘)',                'STATE_OWNED', 'https://www.iguopin.com', true),
('sasac_local',       '地方国企/市属平台(示例)',                 'STATE_OWNED', 'https://www.iguopin.com', true),
('university_common',  '高校人才网/高校招聘(聚合源)',             'UNIVERSITY',  'https://www.gaoxiaojob.com', true)
ON CONFLICT (code) DO NOTHING;

-- 按范围补充地市级数据源（江苏13市全列；浙江仅杭州/宁波；广东仅广州/深圳）
INSERT INTO sources (code, name, category, homepage_url, enabled) VALUES
('nanjing_gov',      '南京市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.nanjing.gov.cn',   true),
('wuxi_gov',         '无锡市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.wuxi.gov.cn',      true),
('xuzhou_gov',       '徐州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.xuzhou.gov.cn',    true),
('changzhou_gov',    '常州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.changzhou.gov.cn', true),
('suzhou_gov',       '苏州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.suzhou.gov.cn',    true),
('nantong_gov',      '南通市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.nantong.gov.cn',   true),
('lianyungang_gov',  '连云港市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.lyg.gov.cn',    true),
('huaian_gov',       '淮安市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'http://rsj.huaian.gov.cn',     true),
('yancheng_gov',     '盐城市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.yancheng.gov.cn',  true),
('yangzhou_gov',     '扬州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.yangzhou.gov.cn',  true),
('zhenjiang_gov',    '镇江市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.zhenjiang.gov.cn', true),
('taizhou_js_gov',   '泰州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.taizhou.gov.cn',   true),
('suqian_gov',       '宿迁市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.suqian.gov.cn',    true),
('hangzhou_gov',     '杭州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://hrss.hangzhou.gov.cn', true),
('ningbo_gov',       '宁波市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.ningbo.gov.cn',    true)
ON CONFLICT (code) DO NOTHING;

-- 广东仅广州/深圳、浙江仅杭州/宁波：对应省级源默认停用
UPDATE sources SET enabled = false, updated_at = NOW()
WHERE code IN ('guangdong_gov', 'zhejiang_gov');

-- 本地演示用 mock 数据源（便于联调/验收手动拉取流程）
INSERT INTO sources (code, name, category, homepage_url, enabled) VALUES
('mock_gov',        '示例-政府事业单位招聘源(本地演示)', 'GOVERNMENT',  NULL, true),
('mock_soe',        '示例-国央企招聘源(本地演示)',       'STATE_OWNED', NULL, true),
('mock_university', '示例-高校招聘源(本地演示)',         'UNIVERSITY',  NULL, true)
ON CONFLICT (code) DO NOTHING;

COMMIT;
