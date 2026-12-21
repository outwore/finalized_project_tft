create table if not exists augment_stats (
  id           bigint generated always as identity primary key,
  patch        text not null,
  rank         text not null,
  region       text not null,
  augment_name text not null,
  avg_place    numeric(4,2) not null,
  delta        numeric(4,2) generated always as (round(avg_place - 4.50, 2)) stored,
  pick_rate    numeric(5,2) not null,
  sample_size  int not null,
  created_at   timestamptz default now()
);

create table if not exists saved_views (
  id         bigint generated always as identity primary key,
  patch      text not null,
  rank       text not null,
  region     text not null,
  note       text,
  created_at timestamptz default now()
);

alter table augment_stats enable row level security;
alter table saved_views   enable row level security;

drop policy if exists "read augment_stats"  on augment_stats;
drop policy if exists "read saved_views"    on saved_views;
drop policy if exists "insert saved_views"  on saved_views;

create policy "read augment_stats"  on augment_stats for select using (true);
create policy "read saved_views"    on saved_views   for select using (true);
create policy "insert saved_views"  on saved_views   for insert with check (true);
