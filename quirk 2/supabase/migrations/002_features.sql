-- SECURITY FIX: players must never be able to edit their own row (is_admin lives there).
drop policy if exists "own profile" on profiles;
alter table profiles add column if not exists is_admin boolean not null default false;
-- Make yourself admin once:  update profiles set is_admin=true where username='YOUR_NAME';

create function assert_admin() returns void language plpgsql security definer set search_path=public as $$
begin if not coalesce((select is_admin from profiles where id=auth.uid()),false) then raise exception 'admin only'; end if; end $$;

create function quirk_profile() returns jsonb language sql security definer set search_path=public as $$
  with d as (select day, score, day-(row_number() over (order by day))::int grp from daily_results where user_id=auth.uid()),
  isl as (select max(day) e, count(*) n from d group by grp)
  select jsonb_build_object(
    'username',(select username from profiles where id=auth.uid()),
    'games',(select count(*) from d), 'avg',(select round(avg(score)) from d), 'best',(select max(score) from d),
    'streak',coalesce((select n from isl where e >= (now() at time zone 'utc')::date-1 order by e desc limit 1),0),
    'longest',coalesce((select max(n) from isl),0),
    'history',coalesce((select jsonb_agg(jsonb_build_object('day',day,'score',score) order by day desc) from (select * from d order by day desc limit 30) h),'[]'))
$$;

-- Archive + practice: only past days; stateless, never touches scores or streaks.
create function quirk_archive() returns table(day date, quiz_no int) language sql security definer set search_path=public as $$
  select c.day, c.quiz_no from daily_challenges c where c.day < (now() at time zone 'utc')::date order by c.day desc limit 60 $$;
create function practice_hint(d date, qi int, h int) returns text language sql security definer set search_path=public as $$
  select q.hints[h] from daily_challenges c join questions q on q.id=c.question_ids[qi]
  where c.day=d and d < (now() at time zone 'utc')::date and qi between 1 and 5 and h between 1 and 5 $$;
create function practice_guess(d date, qi int, h int, guess text) returns jsonb language sql security definer set search_path=public as $$
  select jsonb_build_object('correct', ok, 'finished', ok or h>=5, 'answer', case when ok or h>=5 then q.answers[1] end)
  from daily_challenges c join questions q on q.id=c.question_ids[qi],
  lateral (select exists(select 1 from unnest(q.answers) a where norm(a)=norm(guess) and norm(guess)<>'') ok) o
  where c.day=d and d < (now() at time zone 'utc')::date $$;

-- Admin
create function admin_questions() returns setof questions language plpgsql security definer set search_path=public as $$
begin perform assert_admin(); return query select * from questions order by id desc; end $$;
create function admin_save(qid bigint, cat text, hs text[], ans text[], st text, sched date) returns bigint
language plpgsql security definer set search_path=public as $$
declare r bigint;
begin perform assert_admin();
  if exists (select 1 from questions where norm(answers[1])=norm(ans[1]) and id is distinct from qid) then raise exception 'Duplicate: that answer already has a question'; end if;
  if qid is null then insert into questions(category,hints,answers,status,scheduled_for) values (cat,hs,ans,st,sched) returning id into r;
  else update questions set category=cat,hints=hs,answers=ans,status=st,scheduled_for=sched where id=qid returning id into r; end if;
  return r; end $$;
create function admin_delete(qid bigint) returns void language plpgsql security definer set search_path=public as $$
begin perform assert_admin(); delete from questions where id=qid; end $$;
create function admin_stats() returns table(day date, quiz_no int, players bigint, avg_score numeric) language plpgsql security definer set search_path=public as $$
begin perform assert_admin();
  return query select c.day, c.quiz_no, count(r.user_id), round(avg(r.score)) from daily_challenges c left join daily_results r on r.day=c.day group by c.day, c.quiz_no order by c.day desc limit 30; end $$;
revoke all on function assert_admin() from public, anon, authenticated;
grant execute on function quirk_profile(), quirk_archive(), practice_hint(date,int,int), practice_guess(date,int,int,text),
  admin_questions(), admin_save(bigint,text,text[],text[],text,date), admin_delete(bigint), admin_stats() to anon, authenticated;
