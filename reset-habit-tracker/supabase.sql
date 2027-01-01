create table habits(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null, category text not null, freq text not null default 'daily' check(freq in('daily','weekly','monthly')),
 days int[] not null default '{0,1,2,3,4,5,6}', active boolean not null default true, since date not null, unique(user_id,name));
create table logs(user_id uuid not null default auth.uid() references auth.users on delete cascade,
 habit_id uuid not null references habits on delete cascade, date date not null,
 status text not null check(status in('done','skip','moved','due')), primary key(habit_id,date));
create table journal(user_id uuid not null default auth.uid() references auth.users on delete cascade,
 date date not null, text text not null default '', weight numeric, primary key(user_id,date));
alter table habits enable row level security; alter table logs enable row level security; alter table journal enable row level security;
create policy own on habits for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy own on logs for all using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from habits h where h.id=habit_id and h.user_id=auth.uid()));
create policy own on journal for all using(user_id=auth.uid()) with check(user_id=auth.uid());
