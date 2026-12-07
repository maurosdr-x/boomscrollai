-- Learner-written "request" posts (the learner asks to learn something new).
alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts
  add constraint posts_kind_check
  check (kind in ('question', 'fun_fact', 'review', 'concept_review', 'branch_intro', 'progress', 'request'));
