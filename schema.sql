create table if not exists users (
  id int generated always as identity primary key,
  name text not null,
  email text not null unique,
  age int not null check (age > 0),
  status text not null default 'Active' check (status in ('Active', 'Inactive'))
);
alter table users enable row level security;

create table if not exists login_attempts (
  ip text primary key,
  fail_count int not null default 0,
  locked_until timestamptz
);
alter table login_attempts enable row level security;
