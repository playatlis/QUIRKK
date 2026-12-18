-- QUIRK core schema. Run in Supabase SQL editor (or `supabase db push`).
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  created_at timestamptz default now()
);
create table questions (
  id bigserial primary key,
  category text not null,
  hints text[] not null check (array_length(hints,1)=5),
  answers text[] not null check (array_length(answers,1)>=1), -- answers[1] is canonical; rest are accepted alternatives
  status text not null default 'draft' check (status in ('draft','approved','used')),
  scheduled_for date unique,            -- optional: pin a question to a date
  source text default 'manual',         -- 'manual' | 'ai'
  created_at timestamptz default now()
);
create unique index questions_canon_uq on questions (lower(answers[1]));
create table daily_challenges (
  day date primary key,
  quiz_no serial,
  question_ids bigint[] not null check (array_length(question_ids,1)=5)
);
create table plays (
  user_id uuid references auth.users on delete cascade,
  day date, qidx int check (qidx between 1 and 5),
  hint_no int not null default 1 check (hint_no between 1 and 5),
  score int, finished boolean not null default false,
  primary key (user_id, day, qidx)
);
create table daily_results (
  user_id uuid references auth.users on delete cascade,
  day date, score int not null, finished_at timestamptz default now(),
  primary key (user_id, day)
);
-- Lock everything down: clients only reach data through the functions below.
alter table profiles enable row level security;
alter table questions enable row level security;
alter table daily_challenges enable row level security;
alter table plays enable row level security;
alter table daily_results enable row level security;
create policy "profiles readable" on profiles for select using (true);
create policy "own profile" on profiles for update using (auth.uid()=id);

create function norm(t text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(lower(trim(t)),'[^a-z0-9 ]','','g'),'^(the|a|an) ','')
$$;

-- Builds today's challenge if missing. Uses a pinned question first, then oldest approved unused.
-- Call from pg_cron at 00:00 UTC; also runs lazily on first request so the game never lacks questions.
create function ensure_daily(d date) returns void language plpgsql security definer set search_path=public as $$
declare ids bigint[]; need int;
begin
  if exists (select 1 from daily_challenges where day=d) then return; end if;
  perform pg_advisory_xact_lock(42);
  if exists (select 1 from daily_challenges where day=d) then return; end if;
  select coalesce(array_agg(id),'{}') into ids from (
    select id from questions where status='approved'
    order by (scheduled_for=d) desc nulls last, scheduled_for is null, created_at limit 5) q;
  if coalesce(array_length(ids,1),0) < 5 then
    raise exception 'Question bank has fewer than 5 approved questions - approve more.';
  end if;
  insert into daily_challenges(day, question_ids) values (d, ids);
  update questions set status='used' where id = any(ids);
end $$;

create function quirk_state() returns jsonb language plpgsql security definer set search_path=public as $$
declare d date := (now() at time zone 'utc')::date; uid uuid := auth.uid(); ch daily_challenges; p plays; qid bigint; q questions; sc jsonb;
begin
  if uid is null then raise exception 'sign in required'; end if;
  perform ensure_daily(d);
  select * into ch from daily_challenges where day=d;
  insert into plays(user_id,day,qidx) select uid,d,g from generate_series(1,5) g on conflict do nothing;
  select jsonb_agg(coalesce(score,0) order by qidx) into sc from plays where user_id=uid and day=d and finished;
  select * into p from plays where user_id=uid and day=d and not finished order by qidx limit 1;
  if not found then
    return jsonb_build_object('done',true,'quiz_no',ch.quiz_no,'scores',sc,'total',(select score from daily_results where user_id=uid and day=d));
  end if;
  select * into q from questions where id=ch.question_ids[p.qidx];
  return jsonb_build_object('done',false,'quiz_no',ch.quiz_no,'qidx',p.qidx,'hint_no',p.hint_no,
    'hints',to_jsonb(q.hints[1:p.hint_no]),'points',(array[100,80,60,40,20])[p.hint_no],'scores',coalesce(sc,'[]'));
end $$;

create function quirk_guess(guess text) returns jsonb language plpgsql security definer set search_path=public as $$
declare d date := (now() at time zone 'utc')::date; uid uuid := auth.uid(); ch daily_challenges; p plays; q questions;
        ok boolean; pts int; fin boolean := false; total int;
begin
  if uid is null then raise exception 'sign in required'; end if;
  select * into ch from daily_challenges where day=d;
  select * into p from plays where user_id=uid and day=d and not finished order by qidx limit 1 for update;
  if not found then raise exception 'already complete'; end if;
  select * into q from questions where id=ch.question_ids[p.qidx];
  ok := exists (select 1 from unnest(q.answers) a where norm(a)=norm(guess) and norm(guess)<>'');
  pts := (array[100,80,60,40,20])[p.hint_no];
  if ok then update plays set score=pts, finished=true where user_id=uid and day=d and qidx=p.qidx; fin:=true;
  elsif p.hint_no=5 then update plays set score=0, finished=true where user_id=uid and day=d and qidx=p.qidx; fin:=true;
  else update plays set hint_no=hint_no+1 where user_id=uid and day=d and qidx=p.qidx; end if;
  if fin and not exists (select 1 from plays where user_id=uid and day=d and not finished) then
    select sum(score) into total from plays where user_id=uid and day=d;
    insert into daily_results(user_id,day,score) values (uid,d,total) on conflict do nothing;
  end if;
  return jsonb_build_object('correct',ok,'finished',fin,'points',case when ok then pts else 0 end,
    'answer',case when fin then q.answers[1] end);
end $$;

create function quirk_leaderboard(period text default 'today') returns table(username text, score bigint, rank bigint)
language sql security definer set search_path=public as $$
  with s as (
    select r.user_id, sum(r.score) sc, min(r.finished_at) t from daily_results r
    where case period when 'today' then r.day=(now() at time zone 'utc')::date
                      when 'week' then r.day > (now() at time zone 'utc')::date-7 else true end
    group by r.user_id)
  select coalesce(p.username,'Guest'), s.sc, rank() over (order by s.sc desc, s.t) from s
  left join profiles p on p.id=s.user_id order by 3 limit 50
$$;

create function set_username(n text) returns void language sql security definer set search_path=public as $$
  insert into profiles(id,username) values (auth.uid(), n) on conflict (id) do update set username=excluded.username
$$;
revoke all on function ensure_daily(date) from public, anon, authenticated;
grant execute on function quirk_state(), quirk_guess(text), quirk_leaderboard(text), set_username(text) to anon, authenticated;
-- Optional, after enabling pg_cron:  select cron.schedule('quirk-daily','0 0 * * *',$$select ensure_daily((now() at time zone 'utc')::date)$$);
