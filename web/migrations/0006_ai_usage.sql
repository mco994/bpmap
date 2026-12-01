create table if not exists ai_usage (
  day        date primary key,
  questions  integer not null default 0
);
