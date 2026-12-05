-- 2026-12-05.003_replace_enum_with_varchar.sql
-- 将分类字段从 PostgreSQL ENUM 改为 VARCHAR 字符串（代码层维护 key-name 映射）
BEGIN;

-- sources.category: enum -> varchar
ALTER TABLE sources
  ALTER COLUMN category TYPE VARCHAR(32) USING category::text;
ALTER TABLE sources
  DROP CONSTRAINT IF EXISTS chk_sources_category;
ALTER TABLE sources
  ADD CONSTRAINT chk_sources_category CHECK (category IN ('STATE_OWNED', 'GOVERNMENT', 'UNIVERSITY'));

-- jobs.category: enum -> varchar
ALTER TABLE jobs
  ALTER COLUMN category TYPE VARCHAR(32) USING category::text;
ALTER TABLE jobs
  DROP CONSTRAINT IF EXISTS chk_jobs_category;
ALTER TABLE jobs
  ADD CONSTRAINT chk_jobs_category CHECK (category IN ('STATE_OWNED', 'GOVERNMENT', 'UNIVERSITY'));

-- 删除不再使用的枚举类型（若存在且已无依赖）
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'job_category') THEN
    DROP TYPE job_category;
  END IF;
END $$;

COMMIT;
