create table if not exists users (
  id int generated always as identity primary key,
  name text not null,
  email text not null unique,
  age int not null check (age > 0),
  status text not null default 'Active' check (status in ('Active', 'Inactive', 'Pending'))
);
alter table users enable row level security;
