-- 출석 룰렛(v4.6.82) 서버 추첨기 분포 확인 — 읽기 전용(데이터 변경 없음)
--   목표: allow_again=true  → 500P 5% / 400P 10% / 300P 10% / 200P 25% / 100P 30% / 한번더 20%
--         allow_again=false → 한번더 0%, 포인트 칸만(6.25 / 12.5 / 18.75 / 31.25 / 31.25)
with a as (
  select public.kj_attendance_pick(true) as p from generate_series(1, 20000)
), b as (
  select public.kj_attendance_pick(false) as p from generate_series(1, 20000)
)
select 'allow_again=true' as mode,
       p->>'kind' as kind,
       coalesce(p->>'points', '') as points,
       count(*) as n,
       round(100.0 * count(*) / 20000, 2) as pct
  from a group by 1, 2, 3
union all
select 'allow_again=false', p->>'kind', coalesce(p->>'points', ''), count(*), round(100.0 * count(*) / 20000, 2)
  from b group by 1, 2, 3
order by 1, 3;
