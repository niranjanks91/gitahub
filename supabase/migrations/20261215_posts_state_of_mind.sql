alter table public.posts add column if not exists state text check (char_length(state) <= 40);
grant insert (state) on public.posts to anon, authenticated;
