create table rate_hits(uid uuid, k text, at timestamptz default now());
create index on rate_hits(uid,k,at);
alter table rate_hits enable row level security;
create function rate_check(kk text, mx int) returns void language plpgsql security definer set search_path=public as $$
begin
  delete from rate_hits where uid=auth.uid() and at < now()-interval '1 minute';
  if (select count(*) from rate_hits where uid=auth.uid() and rate_hits.k=kk) >= mx then raise exception 'Too many requests, slow down'; end if;
  insert into rate_hits(uid,k) values (auth.uid(),kk);
end $$;
revoke all on function rate_check(text,int) from public, anon, authenticated;

create or replace function practice_guess(d date, qi int, h int, guess text) returns jsonb language plpgsql security definer set search_path=public as $$
declare r jsonb;
begin
  perform rate_check('pg',60);
  select jsonb_build_object('correct', ok, 'finished', ok or h>=5, 'answer', case when ok or h>=5 then q.answers[1] end) into r
  from daily_challenges c join questions q on q.id=c.question_ids[qi],
  lateral (select exists(select 1 from unnest(q.answers) a where norm(a)=norm(guess) and norm(guess)<>'') ok) o
  where c.day=d and d < (now() at time zone 'utc')::date;
  return r;
end $$;

create function quirk_home() returns jsonb language plpgsql security definer set search_path=public as $$
declare d date := (now() at time zone 'utc')::date; uid uuid := auth.uid(); mine int; mt timestamptz; pr jsonb;
begin
  perform ensure_daily(d);
  pr := quirk_profile();
  select score, finished_at into mine, mt from daily_results where user_id=uid and day=d;
  return jsonb_build_object('quiz_no',(select quiz_no from daily_challenges where day=d),
    'streak',pr->'streak','best',pr->'best','played',mine is not null,'today',mine,
    'rank',case when mine is null then null else (select count(*)+1 from daily_results r where r.day=d and (r.score>mine or (r.score=mine and r.finished_at<mt))) end,
    'last',(select jsonb_build_object('day',day,'score',score) from daily_results where user_id=uid and day<d order by day desc limit 1),
    'top',coalesce((select jsonb_agg(to_jsonb(l)) from (select * from quirk_leaderboard('today') limit 5) l),'[]'));
end $$;
grant execute on function quirk_home() to anon, authenticated;
