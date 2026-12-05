-- 2026-12-05.004_add_city_sources.sql
-- 按需求补充地市级数据源：
-- - 江苏省：13 个地市全部列出
-- - 浙江省：仅杭州、宁波
-- - 广东省：仅广州、深圳（已有）
-- 说明：分类仍使用字符串 key（代码层维护 key-name 映射）
BEGIN;

INSERT INTO sources (code, name, category, homepage_url, enabled) VALUES
-- 江苏省 13 地市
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
-- 浙江省（仅杭州、宁波）
('hangzhou_gov',     '杭州市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://hrss.hangzhou.gov.cn', true),
('ningbo_gov',       '宁波市人力资源和社会保障局-事业单位招聘', 'GOVERNMENT', 'https://rsj.ningbo.gov.cn',    true)
ON CONFLICT (code) DO NOTHING;

-- 按范围约束收敛：广东仅保留广州/深圳地市源，浙江仅保留杭州/宁波地市源（省级源保留但默认停用，避免超出范围抓取）
UPDATE sources SET enabled = false, updated_at = NOW()
WHERE code IN ('guangdong_gov', 'zhejiang_gov');

COMMIT;
