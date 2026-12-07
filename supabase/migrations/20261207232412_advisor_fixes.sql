-- Fixes from the Supabase security/performance advisors.

-- The signup trigger function must not be callable through /rest/v1/rpc (it only runs as a trigger).
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Evaluate auth.uid() once per query instead of once per row.
alter policy "profiles: owner can read" on public.profiles using ((select auth.uid()) = id);
alter policy "user_areas: owner can read" on public.user_areas using ((select auth.uid()) = user_id);
alter policy "agents: owner can read" on public.agents using ((select auth.uid()) = user_id);
alter policy "posts: owner can read" on public.posts using ((select auth.uid()) = user_id);
alter policy "thread_messages: owner can read" on public.thread_messages using ((select auth.uid()) = user_id);
alter policy "agent_memories: owner can read" on public.agent_memories using ((select auth.uid()) = user_id);

-- Cover the remaining foreign keys (deletes cascade through them).
create index if not exists agent_memories_user_idx on public.agent_memories (user_id);
create index if not exists posts_source_post_idx on public.posts (source_post_id);
create index if not exists thread_messages_agent_idx on public.thread_messages (agent_id);
create index if not exists thread_messages_user_idx on public.thread_messages (user_id);

-- user_api_keys intentionally has RLS enabled and NO policies: only the service role may read ciphertexts.
