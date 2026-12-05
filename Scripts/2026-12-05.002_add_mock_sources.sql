-- 2026-12-05.002_add_mock_sources.sql
-- 添加本地演示用 mock 数据源（便于联调/验收手动拉取流程）
BEGIN;

INSERT INTO sources (code, name, category, homepage_url, enabled) VALUES
('mock_gov',        '示例-政府事业单位招聘源(本地演示)', 'GOVERNMENT',  NULL, true),
('mock_soe',        '示例-国央企招聘源(本地演示)',       'STATE_OWNED', NULL, true),
('mock_university', '示例-高校招聘源(本地演示)',         'UNIVERSITY',  NULL, true)
ON CONFLICT (code) DO NOTHING;

COMMIT;
