alter function public.is_client() set search_path = public;
revoke execute on function public.answers_before_insert(), public.comments_before_insert(), public.dilemmas_before_insert(), public.earn_lotus(), public.handle_new_user(), public.posts_before_insert(), public.relates_before_insert(), public.votes_before_insert() from public, anon, authenticated;
