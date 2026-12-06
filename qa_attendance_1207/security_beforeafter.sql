-- ============================================================
-- 출석 룰렛(v4.6.82) 적용 전/후 — 기존 보안 테이블 무변경 확인용
--   대상: tickets · boards · profiles · kj_payments · exchange_codes
--   이 SQL 은 읽기만 한다. 적용 전과 후에 각각 실행해 결과를 대조한다.
-- ============================================================
select 'RLS' as kind,
       c.relname as tbl,
       c.relrowsecurity::text as name,
       ''::text as detail,
       ''::text as extra
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('tickets', 'boards', 'profiles', 'kj_payments', 'exchange_codes')
union all
select 'POLICY', tablename, policyname, cmd, coalesce(roles::text, '')
  from pg_policies
 where schemaname = 'public'
   and tablename in ('tickets', 'boards', 'profiles', 'kj_payments', 'exchange_codes')
union all
select 'GRANT', table_name, grantee, string_agg(privilege_type, ',' order by privilege_type), ''
  from information_schema.role_table_grants
 where table_schema = 'public'
   and table_name in ('tickets', 'boards', 'profiles', 'kj_payments', 'exchange_codes')
 group by table_name, grantee
order by 1, 2, 3, 4;
