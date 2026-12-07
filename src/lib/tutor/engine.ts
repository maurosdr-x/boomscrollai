import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { AREAS, AREA_BY_SLUG, isAreaSlug } from "@/lib/areas";
import { getUserLLM } from "@/lib/llm/keys";
import type { BoundLLM, ChatMessage } from "@/lib/llm/types";
import { SEED_QUESTIONS } from "@/lib/tutor/seed";
import {
  BranchSpecSchema,
  TopicRouteSchema,
  TutorTurnSchema,
  buildBranchPrompt,
  buildCatchupPrompt,
  buildCustomRootPrompt,
  buildRootSkillMd,
  buildTopicRoutePrompt,
  buildTutorSystemPrompt,
  buildUnlockPrompt,
  type BranchSpec,
  type TopicRoute,
  type TutorTurn,
} from "@/lib/tutor/prompts";
import {
  addSubskills,
  applyEvaluation,
  branchReadyNodes,
  initialState,
  mergeNotes,
  renderSkillMap,
} from "@/lib/tutor/skillmap";
import type {
  Agent,
  AgentDetailResponse,
  AgentMemory,
  AgentState,
  AgentSummary,
  AreaSlug,
  CatchupResponse,
  Evaluation,
  FeedPost,
  FeedResponse,
  Level,
  LikeResponse,
  MemoryKind,
  OnboardingRequest,
  OnboardingResponse,
  Post,
  PostKind,
  ReplyResponse,
  SkillNode,
  ThreadMessage,
  ThreadResponse,
  TopicResponse,
} from "@/lib/types";

const PAGE_SIZE = 30;
const CATCHUP_COOLDOWN_MS = 10 * 60 * 1000;
const AGENT_SUMMARY_COLS = "id, handle, display_name, emoji, color, area, depth, parent_id";

// ---------------------------------------------------------------- helpers

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

function catchupAfterMs(): number {
  const n = Number(process.env.CATCHUP_AFTER_MINUTES);
  return (Number.isFinite(n) && n > 0 ? n : 30) * 60 * 1000;
}

function clampDifficulty(n: unknown, fallback = 2): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.max(1, Math.min(5, v)) : fallback;
}

function summary(a: Agent | (AgentSummary & Record<string, unknown>)): AgentSummary {
  return {
    id: a.id,
    handle: a.handle,
    display_name: a.display_name,
    emoji: a.emoji,
    color: a.color,
    area: a.area,
    depth: a.depth,
    parent_id: a.parent_id,
  };
}

interface NewPost {
  agent_id: string;
  kind: PostKind;
  content: string;
  subskill?: string | null;
  difficulty?: number | null;
  source_post_id?: string | null;
  created_at?: string;
}

async function insertPosts(db: SupabaseClient, userId: string, rows: NewPost[]): Promise<Post[]> {
  if (rows.length === 0) return [];
  const base = Date.now();
  const payload = rows.map((r, i) => ({
    user_id: userId,
    agent_id: r.agent_id,
    kind: r.kind,
    content: r.content,
    subskill: r.subskill ?? null,
    difficulty: r.difficulty ?? null,
    source_post_id: r.source_post_id ?? null,
    status: "open",
    // keep insertion order deterministic: later rows are newer
    created_at: r.created_at ?? new Date(base + i).toISOString(),
  }));
  const { data, error } = await db.from("posts").insert(payload).select("*");
  check(error, "insert posts");
  return (data ?? []) as Post[];
}

async function insertMemories(
  db: SupabaseClient,
  userId: string,
  agentId: string,
  rows: { kind: MemoryKind; content: string; data?: Record<string, unknown> | null }[],
): Promise<void> {
  const clean = rows.filter((r) => r.content.trim());
  if (clean.length === 0) return;
  const base = Date.now();
  const { error } = await db.from("agent_memories").insert(
    clean.map((r, i) => ({
      user_id: userId,
      agent_id: agentId,
      kind: r.kind,
      content: r.content,
      data: r.data ?? null,
      created_at: new Date(base + i).toISOString(),
    })),
  );
  check(error, "insert memories");
}

async function loadAgentById(db: SupabaseClient, userId: string, id: string): Promise<Agent> {
  const { data, error } = await db.from("agents").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  check(error, "load agent");
  if (!data) throw new HttpError(404, "Agent not found", "not_found");
  return data as Agent;
}

async function latestMemories(db: SupabaseClient, userId: string, agentId: string, limit: number): Promise<AgentMemory[]> {
  const { data, error } = await db
    .from("agent_memories")
    .select("*")
    .eq("user_id", userId)
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false })
    .limit(limit);
  check(error, "load memories");
  return (data ?? []) as AgentMemory[];
}

async function saveAgentState(db: SupabaseClient, userId: string, agentId: string, state: AgentState, touch = false) {
  const patch: Record<string, unknown> = { state };
  if (touch) patch.last_active_at = new Date().toISOString();
  const { error } = await db.from("agents").update(patch).eq("user_id", userId).eq("id", agentId);
  check(error, "save agent state");
}

// ---------------------------------------------------------------- feed

export async function toFeedPosts(db: SupabaseClient, userId: string, posts: Post[]): Promise<FeedPost[]> {
  if (posts.length === 0) return [];
  const ids = [...new Set(posts.map((p) => p.agent_id))];
  const { data, error } = await db.from("agents").select(AGENT_SUMMARY_COLS).eq("user_id", userId).in("id", ids);
  check(error, "load post agents");
  const byId = new Map<string, AgentSummary>();
  for (const a of (data ?? []) as AgentSummary[]) byId.set(a.id, a);
  const out: FeedPost[] = [];
  for (const p of posts) {
    const agent = byId.get(p.agent_id);
    if (agent) out.push({ ...p, agent });
  }
  return out;
}

export async function getFeed(
  db: SupabaseClient,
  userId: string,
  opts: { cursor?: string; agentHandle?: string; limit?: number } = {},
): Promise<FeedResponse> {
  const limit = Math.max(1, Math.min(opts.limit ?? PAGE_SIZE, 100));
  let agentId: string | null = null;
  if (opts.agentHandle) {
    const { data, error } = await db
      .from("agents")
      .select("id")
      .eq("user_id", userId)
      .eq("handle", opts.agentHandle)
      .maybeSingle();
    check(error, "load agent by handle");
    if (!data) return { posts: [], next_cursor: null, catchup_due: false };
    agentId = data.id as string;
  }

  let q = db.from("posts").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(limit + 1);
  if (agentId) q = q.eq("agent_id", agentId);
  if (opts.cursor) q = q.lt("created_at", opts.cursor);
  const { data, error } = await q;
  check(error, "load feed");
  const rows = (data ?? []) as Post[];
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const posts = await toFeedPosts(db, userId, page);

  let catchup_due = false;
  if (!opts.cursor) {
    const { data: prof, error: pErr } = await db
      .from("profiles")
      .select("last_seen_at, last_catchup_at")
      .eq("id", userId)
      .maybeSingle();
    check(pErr, "load profile");
    if (prof?.last_seen_at) {
      const seen = new Date(prof.last_seen_at as string).getTime();
      const catchup = prof.last_catchup_at ? new Date(prof.last_catchup_at as string).getTime() : null;
      catchup_due = Date.now() - seen > catchupAfterMs() && (catchup === null || catchup < seen);
    }
    // While a catch-up is due, keep the old last_seen_at: catchUp() bumps it once the posts exist, so
    // leaving the page mid-catch-up does not lose the "while you were away" batch.
    if (!catchup_due) {
      const { error: uErr } = await db.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
      check(uErr, "update last_seen_at");
    }
  }

  return {
    posts,
    next_cursor: hasMore && page.length > 0 ? page[page.length - 1].created_at : null,
    catchup_due,
  };
}

// ---------------------------------------------------------------- onboarding

export async function onboardUser(db: SupabaseClient, userId: string, req: OnboardingRequest): Promise<OnboardingResponse> {
  const areas = [...new Set((req.areas ?? []).filter(isAreaSlug))] as AreaSlug[];
  if (areas.length < 3) throw new HttpError(400, "Escolha pelo menos 3 áreas", "bad_request");

  const profilePatch: Record<string, unknown> = {};
  if (req.display_name !== undefined) {
    const name = req.display_name.trim().slice(0, 50);
    if (name) profilePatch.display_name = name;
  }
  if (req.handle !== undefined) {
    if (!/^[a-z0-9_]{3,24}$/.test(req.handle)) throw new HttpError(400, "Handle inválido", "bad_request");
    const { data, error } = await db.from("profiles").select("id").eq("handle", req.handle).neq("id", userId).maybeSingle();
    check(error, "check handle");
    if (data) throw new HttpError(400, "Handle já em uso", "bad_request");
    profilePatch.handle = req.handle;
  }

  const existingByArea = await rootAgentsByArea(db, userId);
  const newAreas = areas.filter((a) => !existingByArea.has(a));
  const { agents: createdAgents, posts: feedPosts } = await createRootAgents(db, userId, newAreas);

  const { error: pErr } = await db
    .from("profiles")
    .update({ ...profilePatch, onboarded: true })
    .eq("id", userId);
  check(pErr, "update profile");

  const agents = areas.map((a) => existingByArea.get(a) ?? createdAgents.find((c) => c.area === a)!).map(summary);
  return { agents, posts: feedPosts };
}

async function rootAgentsByArea(db: SupabaseClient, userId: string): Promise<Map<string, Agent>> {
  const { data, error } = await db.from("agents").select("*").eq("user_id", userId).eq("depth", 0);
  check(error, "load root agents");
  const byArea = new Map<string, Agent>();
  for (const a of (data ?? []) as Agent[]) byArea.set(a.area, a);
  return byArea;
}

/** Creates the root agent of each (not yet followed) catalog area + its 5 seed questions. Reused by onboarding and addAreas. */
async function createRootAgents(
  db: SupabaseClient,
  userId: string,
  newAreas: AreaSlug[],
): Promise<{ agents: Agent[]; posts: FeedPost[] }> {
  if (newAreas.length === 0) return { agents: [], posts: [] };
  const { error: uaErr } = await db
    .from("user_areas")
    .upsert(newAreas.map((area) => ({ user_id: userId, area })), { onConflict: "user_id,area" });
  check(uaErr, "insert user_areas");

  const { data: ins, error: aErr } = await db
    .from("agents")
    .insert(
      newAreas.map((slug) => {
        const def = AREA_BY_SLUG[slug];
        return {
          user_id: userId,
          parent_id: null,
          area: slug,
          handle: def.handle,
          display_name: def.display_name,
          emoji: def.emoji,
          color: def.color,
          topic: def.name,
          bio: def.bio,
          skill_md: buildRootSkillMd(def),
          state: initialState(def.subskills),
          depth: 0,
        };
      }),
    )
    .select("*");
  check(aErr, "insert agents");
  const createdAgents = (ins ?? []) as Agent[];

  // Seed posts: round-robin across new areas, 1 minute apart, difficulty-1 questions newest.
  const now = Date.now();
  const rows: NewPost[] = [];
  const perArea = createdAgents.map((a) => SEED_QUESTIONS[a.area as AreaSlug]);
  const rounds = Math.max(0, ...perArea.map((q) => q.length));
  let slot = 0;
  for (let i = 0; i < rounds; i++) {
    createdAgents.forEach((agent, j) => {
      const q = perArea[j][i];
      if (!q) return;
      rows.push({
        agent_id: agent.id,
        kind: "question",
        content: q.content,
        subskill: q.subskill,
        difficulty: q.difficulty,
        created_at: new Date(now - slot * 60_000).toISOString(),
      });
      slot++;
    });
  }
  const posts = await insertPosts(db, userId, rows);
  const feed = (await toFeedPosts(db, userId, posts)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { agents: createdAgents, posts: feed };
}

async function assertOnboarded(db: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await db.from("profiles").select("onboarded").eq("id", userId).maybeSingle();
  check(error, "load profile");
  if (!data?.onboarded) throw new HttpError(400, "Complete o onboarding primeiro", "not_onboarded");
}

/** Follow more catalog areas after onboarding. Already-followed areas are skipped. */
export async function addAreas(db: SupabaseClient, userId: string, rawAreas: AreaSlug[]): Promise<OnboardingResponse> {
  const areas = [...new Set((rawAreas ?? []).filter(isAreaSlug))] as AreaSlug[];
  if (areas.length < 1) throw new HttpError(400, "Escolha pelo menos 1 área", "bad_request");
  await assertOnboarded(db, userId);
  const existingByArea = await rootAgentsByArea(db, userId);
  const newAreas = areas.filter((a) => !existingByArea.has(a));
  const { agents: created, posts } = await createRootAgents(db, userId, newAreas);
  const agents = areas.map((a) => existingByArea.get(a) ?? created.find((c) => c.area === a)!).map(summary);
  return { agents, posts };
}

// ---------------------------------------------------------------- like -> unlock

const UnlockSchema = z.object({
  posts: z
    .array(
      z.object({
        kind: z.enum(["question", "fun_fact"]).catch("question").default("question"),
        content: z.string().min(1),
        subskill: z.string().nullable().catch(null).default(null),
        difficulty: z.coerce.number().catch(2).default(2),
      }),
    )
    .default([]),
});

export async function toggleLike(db: SupabaseClient, userId: string, postId: string): Promise<LikeResponse> {
  const { data, error } = await db.from("posts").select("*").eq("user_id", userId).eq("id", postId).maybeSingle();
  check(error, "load post");
  if (!data) throw new HttpError(404, "Post not found", "not_found");
  const post = data as Post;
  const liked = !post.liked;
  const { error: uErr } = await db.from("posts").update({ liked }).eq("user_id", userId).eq("id", postId);
  check(uErr, "update like");
  if (!liked) return { liked, new_posts: [] };

  const agent = await loadAgentById(db, userId, post.agent_id);
  if (post.subskill) {
    const interests = [...new Set([...agent.state.interests.filter((i) => i !== post.subskill), post.subskill])].slice(-20);
    agent.state = { ...agent.state, interests };
    await saveAgentState(db, userId, agent.id, agent.state);
  }

  const llm = await getUserLLM(db, userId);
  if (!llm) return { liked, new_posts: [], needs_api_key: true };

  try {
    const raw = await llm.completeJSON<unknown>({
      system: buildUnlockPrompt(agent, post),
      messages: [{ role: "user", content: "Gere os 2 posts agora." }],
      maxTokens: 1500,
      temperature: 0.8,
    });
    const parsed = UnlockSchema.parse(raw);
    const ids = new Set(agent.state.skill_map.map((n) => n.id));
    const rows: NewPost[] = parsed.posts.slice(0, 2).map((p) => ({
      agent_id: agent.id,
      kind: p.kind,
      content: p.content.trim(),
      subskill: p.subskill && ids.has(p.subskill) ? p.subskill : post.subskill,
      difficulty: clampDifficulty(p.difficulty),
      source_post_id: postId,
    }));
    const inserted = await insertPosts(db, userId, rows);
    return { liked, new_posts: await toFeedPosts(db, userId, inserted) };
  } catch (err) {
    console.error("[engine] unlock failed:", err instanceof Error ? err.message : "unknown");
    return { liked, new_posts: [] };
  }
}

// ---------------------------------------------------------------- thread

export async function getThread(db: SupabaseClient, userId: string, postId: string): Promise<ThreadResponse> {
  const { data, error } = await db.from("posts").select("*").eq("user_id", userId).eq("id", postId).maybeSingle();
  check(error, "load post");
  if (!data) throw new HttpError(404, "Post not found", "not_found");
  const post = data as Post;
  const agent = await loadAgentById(db, userId, post.agent_id);
  const { data: msgs, error: mErr } = await db
    .from("thread_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  check(mErr, "load thread");
  return {
    post: { ...post, agent: summary(agent) },
    agent,
    messages: (msgs ?? []) as ThreadMessage[],
  };
}

// ---------------------------------------------------------------- reply (one Socratic step)

export async function replyToPost(db: SupabaseClient, userId: string, postId: string, rawContent: string): Promise<ReplyResponse> {
  const content = (rawContent ?? "").trim();
  if (content.length < 1 || content.length > 2000) {
    throw new HttpError(400, "A resposta deve ter entre 1 e 2000 caracteres", "bad_request");
  }
  const llm = await getUserLLM(db, userId);
  if (!llm) throw new HttpError(400, "Adicione uma chave de API para responder", "no_api_key");

  const { data: postRow, error: pErr } = await db.from("posts").select("*").eq("user_id", userId).eq("id", postId).maybeSingle();
  check(pErr, "load post");
  if (!postRow) throw new HttpError(404, "Post not found", "not_found");
  const post = postRow as Post;
  const agent = await loadAgentById(db, userId, post.agent_id);

  const { data: msgRows, error: mErr } = await db
    .from("thread_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  check(mErr, "load thread");
  const history = (msgRows ?? []) as ThreadMessage[];
  const isFirstUserReply = !history.some((m) => m.role === "user");
  const memories = await latestMemories(db, userId, agent.id, 15);

  let parentTopic: string | undefined;
  if (agent.parent_id) {
    const { data: parent } = await db.from("agents").select("topic").eq("user_id", userId).eq("id", agent.parent_id).maybeSingle();
    parentTopic = (parent?.topic as string | undefined) ?? undefined;
  }

  // 1. persist the learner's message
  const { data: umRow, error: umErr } = await db
    .from("thread_messages")
    .insert({ post_id: postId, user_id: userId, agent_id: agent.id, role: "user", content, evaluation: null })
    .select("*")
    .single();
  check(umErr, "insert user message");
  const userMessage = umRow as ThreadMessage;

  // 2. one Socratic step
  const messages: ChatMessage[] = [
    // a "request" root post was written by the learner (user turn); every other root post is the tutor's
    { role: post.kind === "request" ? "user" : "assistant", content: post.content },
    ...history.map((m): ChatMessage => ({ role: m.role === "user" ? "user" : "assistant", content: m.content })),
    { role: "user", content },
  ];
  let turn: TutorTurn;
  try {
    const raw = await llm.completeJSON<unknown>({
      system: buildTutorSystemPrompt(agent, { memories, post, parentTopic }),
      messages,
      maxTokens: 3000,
      temperature: 0.5,
    });
    const parsed = TutorTurnSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.reply.trim()) {
      throw new HttpError(502, "O tutor devolveu uma resposta inválida. Tente novamente.", "llm_error");
    }
    turn = parsed.data as TutorTurn;
  } catch (err) {
    await db.from("thread_messages").delete().eq("user_id", userId).eq("id", userMessage.id);
    throw err;
  }

  // 3. level logic (code decides)
  let state: AgentState = agent.state;
  state = addSubskills(state, turn.new_subskills);
  const testedId = turn.subskill ?? post.subskill;
  const subskill = testedId && state.skill_map.some((n) => n.id === testedId) ? testedId : null;
  const wasDiagnostic = state.phase === "diagnostic";
  const result = applyEvaluation(state, {
    verdict: turn.verdict,
    subskill,
    independent: turn.independent_check,
    difficulty: post.difficulty,
    isReview: post.kind === "review",
    inDiagnostic: wasDiagnostic,
  });
  state = mergeNotes(result.state, turn.notes, turn.misconceptions);
  if (state.wrong_streak >= 3) state = { ...state, wrong_streak: 0 }; // explained; fresh attempts for the re-test
  const checkpoint = turn.checkpoint.trim().slice(0, 1200);
  state = { ...state, checkpoint: checkpoint || state.checkpoint };
  if (turn.next_focus && state.skill_map.some((n) => n.id === turn.next_focus)) {
    state = { ...state, current_focus: turn.next_focus };
  }

  const evaluation: Evaluation = {
    verdict: turn.verdict,
    subskill,
    level_before: result.before,
    level_after: result.after,
    note: turn.evaluation_note.trim().slice(0, 200),
  };

  const { data: amRow, error: amErr } = await db
    .from("thread_messages")
    .insert({
      post_id: postId,
      user_id: userId,
      agent_id: agent.id,
      role: "agent",
      content: turn.reply.trim(),
      evaluation,
      created_at: new Date(Date.now() + 1).toISOString(),
    })
    .select("*")
    .single();
  check(amErr, "insert agent message");
  const agentMessage = amRow as ThreadMessage;

  const { error: postUpErr } = await db
    .from("posts")
    .update({ reply_count: post.reply_count + 2, status: turn.subskill_complete ? "mastered" : "answered" })
    .eq("user_id", userId)
    .eq("id", postId);
  check(postUpErr, "update post");
  await saveAgentState(db, userId, agent.id, state, true);

  // 4. memories
  await insertMemories(db, userId, agent.id, [
    {
      kind: "evaluation",
      content: evaluation.note || `${turn.verdict} em ${subskill ?? "?"}`,
      data: { verdict: turn.verdict, subskill, level_before: result.before, level_after: result.after, post_id: postId },
    },
    ...turn.notes.map((n) => ({ kind: "note" as const, content: n })),
    ...turn.misconceptions.map((m) => ({ kind: "misconception" as const, content: m })),
    { kind: "checkpoint", content: checkpoint, data: { post_id: postId } },
  ]);

  // 5. side posts
  const side: NewPost[] = [];
  if (isFirstUserReply && turn.feed_post && turn.feed_post.content.trim()) {
    const fp = turn.feed_post;
    side.push({
      agent_id: agent.id,
      kind: fp.kind,
      content: fp.content.trim(),
      subskill: fp.subskill && state.skill_map.some((n) => n.id === fp.subskill) ? fp.subskill : subskill,
      difficulty: clampDifficulty(fp.difficulty),
      source_post_id: postId,
    });
  }
  if (turn.subskill_complete && turn.concept_review && turn.concept_review.trim()) {
    side.push({
      agent_id: agent.id,
      kind: "concept_review",
      content: turn.concept_review.trim(),
      subskill,
      source_post_id: postId,
    });
  }
  if (result.leveledUp && subskill) {
    const node = state.skill_map.find((n) => n.id === subskill)!;
    side.push({
      agent_id: agent.id,
      kind: "progress",
      content: `Subiu de nível em **${node.name}**: ${result.before}/5 → ${result.after}/5\n\n\`\`\`\n${renderSkillMap(agent.topic, state.skill_map, state.current_focus)}\n\`\`\``,
      subskill,
      source_post_id: postId,
    });
  }
  const sideInserted = await insertPosts(db, userId, side);
  const newPosts = await toFeedPosts(db, userId, sideInserted);

  // 6. branching (never fails the reply)
  const spawned: AgentSummary[] = [];
  try {
    const { count } = await db
      .from("agents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("parent_id", agent.id);
    const ready = branchReadyNodes(state, turn.branch_candidates, agent.depth, count ?? 0);
    for (const node of ready) {
      try {
        const r = await spawnBranch(db, userId, llm, agent, node);
        spawned.push(r.agent);
        newPosts.push(...r.posts);
      } catch (err) {
        console.error("[engine] branch failed:", err instanceof Error ? err.message : "unknown");
      }
    }
  } catch (err) {
    console.error("[engine] branching check failed:", err instanceof Error ? err.message : "unknown");
  }

  let skillMap: SkillNode[] = state.skill_map;
  if (spawned.length > 0) {
    const fresh = await loadAgentById(db, userId, agent.id);
    skillMap = fresh.state.skill_map;
  }

  return {
    user_message: userMessage,
    agent_message: agentMessage,
    evaluation,
    skill_map: skillMap,
    new_posts: newPosts,
    spawned_agents: spawned,
  };
}

// ---------------------------------------------------------------- branching

function hexToHsl(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = parseInt(m ? m[1] : "1d9bf0", 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function shiftHue(hex: string, degrees: number): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex((h + degrees + 360) % 360, s, l);
}

function sanitizeHandle(raw: string, fallback: string): string {
  let h = raw.toLowerCase().replace(/^@/, "").replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  if (h.length < 3) h = fallback.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 24);
  if (h.length < 3) h = "branch_agent";
  return h.slice(0, 24);
}

function kebab(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

const MAX_REQUEST_DEPTH = 4;

const CUSTOM_PALETTE = ["#f97316", "#14b8a6", "#e11d48", "#8b5cf6", "#84cc16", "#0ea5e9", "#d946ef", "#eab308"];

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Walks up parent_id until the depth-0 agent (the main-thread agent of the line). */
async function loadRootOf(db: SupabaseClient, userId: string, agent: Agent): Promise<Agent> {
  let cur = agent;
  for (let i = 0; i < 10 && cur.parent_id; i++) cur = await loadAgentById(db, userId, cur.parent_id);
  return cur;
}

interface MaterializedSpec {
  handle: string;
  subskills: { id: string; name: string; branchable: boolean }[];
  state: AgentState;
}

async function materializeSpec(db: SupabaseClient, userId: string, spec: BranchSpec, fallbackId: string): Promise<MaterializedSpec> {
  // unique handle per user (also avoids catalog root handles that may be created later)
  const { data: hs, error: hErr } = await db.from("agents").select("handle").eq("user_id", userId);
  check(hErr, "load handles");
  const taken = new Set(((hs ?? []) as { handle: string }[]).map((h) => h.handle));
  for (const def of Object.values(AREA_BY_SLUG)) taken.add(def.handle);
  const base = sanitizeHandle(spec.handle, fallbackId);
  let handle = base;
  for (let i = 2; taken.has(handle); i++) {
    const suffix = `_${i}`;
    handle = base.slice(0, 24 - suffix.length) + suffix;
  }

  const seen = new Set<string>();
  const subskills = spec.subskills
    .map((s) => ({ id: kebab(s.id) || kebab(s.name), name: s.name, branchable: s.branchable }))
    .filter((s) => s.id && !seen.has(s.id) && seen.add(s.id));
  if (subskills.length === 0) throw new Error("branch spec has no subskills");
  const levels: Record<string, Level> = {};
  for (const [k, v] of Object.entries(spec.initial_levels)) {
    const id = kebab(k);
    if (seen.has(id)) levels[id] = Math.max(0, Math.min(3, v)) as Level;
  }
  return { handle, subskills, state: initialState(subskills, levels) };
}

/** branch_intro + up to 3 seed questions of a freshly created agent (newest first in the returned list). */
async function insertSpecPosts(
  db: SupabaseClient,
  userId: string,
  agentId: string,
  spec: BranchSpec,
  subskills: { id: string }[],
): Promise<FeedPost[]> {
  const now = Date.now();
  const ids = new Set(subskills.map((s) => s.id));
  const rows: NewPost[] = spec.seed_questions.slice(0, 3).map((q, i) => ({
    agent_id: agentId,
    kind: "question",
    content: q.content.trim(),
    subskill: q.subskill && ids.has(kebab(q.subskill)) ? kebab(q.subskill) : subskills[0].id,
    difficulty: clampDifficulty(q.difficulty, i + 1),
    created_at: new Date(now - (i + 1) * 1000).toISOString(),
  }));
  rows.push({
    agent_id: agentId,
    kind: "branch_intro",
    content: spec.intro_post.trim(),
    subskill: null,
    created_at: new Date(now).toISOString(),
  });
  const posts = await toFeedPosts(db, userId, await insertPosts(db, userId, rows));
  posts.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return posts;
}

export async function spawnBranch(
  db: SupabaseClient,
  userId: string,
  llm: BoundLLM,
  parent: Agent,
  node: SkillNode,
  opts: { requestText?: string } = {},
): Promise<{ agent: AgentSummary; posts: FeedPost[] }> {
  const requestText = opts.requestText?.trim() || undefined;
  if (parent.depth + 1 > MAX_REQUEST_DEPTH) throw new HttpError(400, "Profundidade máxima de ramos atingida", "bad_request");
  // Orchestrator = the area's root (main-thread) agent.
  const root = parent.depth === 0 ? parent : await loadRootOf(db, userId, parent);
  const memories = await latestMemories(db, userId, root.id, 15);
  const { data: tmRows, error: tmErr } = await db
    .from("thread_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("agent_id", parent.id)
    .order("created_at", { ascending: false })
    .limit(12);
  check(tmErr, "load recent thread");
  const recentThread = ((tmRows ?? []) as ThreadMessage[]).reverse();

  const raw = await llm.completeJSON<unknown>({
    system: buildBranchPrompt(root, parent, node, { memories, recentThread, requestText }),
    messages: [{ role: "user", content: "Crie o novo tutor agora." }],
    maxTokens: 4000,
    temperature: 0.6,
  });
  const spec: BranchSpec = BranchSpecSchema.parse(raw) as BranchSpec;
  const { handle, subskills, state } = await materializeSpec(db, userId, spec, node.id);

  const { data: childRow, error: cErr } = await db
    .from("agents")
    .insert({
      user_id: userId,
      parent_id: parent.id,
      area: parent.area,
      handle,
      display_name: spec.display_name.slice(0, 60),
      emoji: spec.emoji || "🎓",
      color: shiftHue(parent.color, 40),
      topic: spec.topic.slice(0, 80),
      bio: spec.bio,
      skill_md: spec.skill_md,
      state,
      depth: parent.depth + 1,
    })
    .select("*")
    .single();
  check(cErr, "insert child agent");
  const child = childRow as Agent;

  await insertMemories(db, userId, child.id, [
    { kind: "skill", content: spec.skill_md },
    ...spec.notes.map((n) => ({ kind: "note" as const, content: n })),
  ]);
  await insertMemories(db, userId, parent.id, [
    {
      kind: "branch",
      content: requestText
        ? `Criei @${handle} porque o aprendiz pediu para aprender ${node.name}: «${requestText.slice(0, 200)}».`
        : `Criei @${handle} porque o aprendiz mostrou habilidade em ${node.name} (nível ${node.level}/5).`,
      data: { child_id: child.id, subskill: node.id },
    },
  ]);

  // mark branched on the parent's latest persisted state
  const freshParent = await loadAgentById(db, userId, parent.id);
  const newState: AgentState = {
    ...freshParent.state,
    skill_map: freshParent.state.skill_map.map((n) => (n.id === node.id ? { ...n, branched_agent_id: child.id } : n)),
  };
  await saveAgentState(db, userId, parent.id, newState);
  parent.state = newState;

  const posts = await insertSpecPosts(db, userId, child.id, spec, subskills);
  return { agent: summary(child), posts };
}

/** A brand-new depth-0 tutor for an off-catalog topic the learner asked for (area "custom"). */
export async function spawnCustomRoot(
  db: SupabaseClient,
  userId: string,
  llm: BoundLLM,
  request: string,
  topic: string,
  existing?: Agent[],
): Promise<{ agent: AgentSummary; posts: FeedPost[] }> {
  const agents = existing ?? (await listAgents(db, userId));
  const raw = await llm.completeJSON<unknown>({
    system: buildCustomRootPrompt(request, topic, agents),
    messages: [{ role: "user", content: "Crie o novo tutor agora." }],
    maxTokens: 4000,
    temperature: 0.6,
  });
  const spec: BranchSpec = BranchSpecSchema.parse(raw) as BranchSpec;
  const { handle, subskills, state } = await materializeSpec(db, userId, spec, kebab(topic).replace(/-/g, "_") || "tutor");

  const { data: row, error } = await db
    .from("agents")
    .insert({
      user_id: userId,
      parent_id: null,
      area: "custom",
      handle,
      display_name: spec.display_name.slice(0, 60),
      emoji: spec.emoji || "🎓",
      color: CUSTOM_PALETTE[hashString(handle) % CUSTOM_PALETTE.length],
      topic: spec.topic.slice(0, 80),
      bio: spec.bio,
      skill_md: spec.skill_md,
      state,
      depth: 0,
    })
    .select("*")
    .single();
  check(error, "insert custom root agent");
  const agent = row as Agent;

  await insertMemories(db, userId, agent.id, [
    { kind: "skill", content: spec.skill_md },
    ...spec.notes.map((n) => ({ kind: "note" as const, content: n })),
  ]);
  const posts = await insertSpecPosts(db, userId, agent.id, spec, subskills);
  return { agent: summary(agent), posts };
}

// ---------------------------------------------------------------- topic requests

const MIN_REQUEST = 3;
const MAX_REQUEST = 500;

export async function requestTopic(db: SupabaseClient, userId: string, rawContent: string): Promise<TopicResponse> {
  const content = (rawContent ?? "").trim();
  if (content.length < MIN_REQUEST || content.length > MAX_REQUEST) {
    throw new HttpError(400, `O pedido deve ter entre ${MIN_REQUEST} e ${MAX_REQUEST} caracteres`, "bad_request");
  }
  const llm = await getUserLLM(db, userId);
  if (!llm) throw new HttpError(400, "Adicione uma chave de API para pedir novos assuntos", "no_api_key");
  await assertOnboarded(db, userId);

  const agents = await listAgents(db, userId);
  const byHandle = new Map(agents.map((a) => [a.handle, a]));
  const followed = new Set(agents.filter((a) => a.depth === 0).map((a) => a.area as string));
  const availableAreas = AREAS.filter((a) => !followed.has(a.slug));

  // 1. routing (one call)
  let route: TopicRoute;
  try {
    const raw = await llm.completeJSON<unknown>({
      system: buildTopicRoutePrompt(agents, availableAreas, content),
      messages: [{ role: "user", content: "Decida o roteamento agora." }],
      maxTokens: 800,
      temperature: 0.3,
    });
    route = TopicRouteSchema.parse(raw) as TopicRoute;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error("[engine] topic route failed:", err instanceof Error ? err.message : "unknown");
    throw new HttpError(502, "O tutor devolveu uma resposta inválida. Tente novamente.", "llm_error");
  }
  const topic = route.topic || content.slice(0, 60);
  const reply = route.reply || `Boa! Vamos começar por **${topic}**. O que você já sabe sobre isso?`;

  // 2. resolve who handles it
  let handler: Agent | null = null;
  let created = false;
  let newPosts: FeedPost[] = [];
  let action = route.action;
  const memoryTargets: { agent: Agent; text: string }[] = [];

  if (action === "existing") {
    handler = (route.agent_handle && byHandle.get(route.agent_handle)) || null;
    if (!handler) action = "new_root";
  }
  if (action === "branch") {
    const parent = (route.agent_handle && byHandle.get(route.agent_handle)) || null;
    if (!parent) {
      action = "new_root";
    } else if (parent.depth + 1 > MAX_REQUEST_DEPTH) {
      handler = parent;
    } else {
      const nodeId = kebab(route.subskill_id) || kebab(route.subskill_name) || kebab(topic) || "novo-ramo";
      let node = parent.state.skill_map.find((n) => n.id === nodeId);
      const child = node?.branched_agent_id ? agents.find((a) => a.id === node!.branched_agent_id) : undefined;
      if (child) {
        handler = child;
      } else {
        if (!node) {
          node = {
            id: nodeId,
            name: route.subskill_name || topic,
            level: 0,
            evidence: 0,
            branchable: true,
            branched_agent_id: null,
            last_tested_at: null,
          };
          parent.state = { ...parent.state, skill_map: [...parent.state.skill_map, node] };
          await saveAgentState(db, userId, parent.id, parent.state);
        }
        const r = await spawnBranch(db, userId, llm, parent, node, { requestText: content });
        handler = await loadAgentById(db, userId, r.agent.id);
        created = true;
        newPosts = r.posts;
        const root = parent.depth === 0 ? parent : await loadRootOf(db, userId, parent);
        if (root.id !== parent.id) {
          memoryTargets.push({ agent: root, text: `Criei o ramo @${handler.handle} (${handler.topic}) sob @${parent.handle} a pedido do aprendiz.` });
        }
      }
    }
  }
  if (action === "catalog_area") {
    const slug = route.area;
    if (!slug || !isAreaSlug(slug)) {
      action = "new_root";
    } else if (followed.has(slug)) {
      handler = agents.find((a) => a.depth === 0 && a.area === slug) ?? null;
      if (!handler) action = "new_root";
    } else {
      const r = await addAreas(db, userId, [slug]);
      handler = await loadAgentById(db, userId, r.agents[0].id);
      created = true;
      newPosts = r.posts;
      memoryTargets.push({ agent: handler, text: `Linha principal de ${handler.topic} criada a pedido do aprendiz: «${content.slice(0, 200)}».` });
    }
  }
  if (!handler) {
    const r = await spawnCustomRoot(db, userId, llm, content, topic, agents);
    handler = await loadAgentById(db, userId, r.agent.id);
    created = true;
    newPosts = r.posts;
    memoryTargets.push({ agent: handler, text: `Linha principal "${handler.topic}" criada a pedido do aprendiz: «${content.slice(0, 200)}».` });
  }

  // 3. the learner's request post + the tutor's opening question
  const wanted = kebab(route.subskill_id);
  const subskill =
    handler.state.skill_map.find((n) => n.id === wanted)?.id ?? handler.state.current_focus ?? handler.state.skill_map[0]?.id ?? null;
  // Real time (no future offset): the new agent's posts were created before this, so the request is
  // already the newest post, and the learner's replies always sort after the opening question.
  const at = new Date().toISOString();
  const { data: postRow, error: pErr } = await db
    .from("posts")
    .insert({
      user_id: userId,
      agent_id: handler.id,
      kind: "request",
      content,
      subskill,
      difficulty: null,
      source_post_id: null,
      status: "answered",
      reply_count: 1,
      created_at: at,
    })
    .select("*")
    .single();
  check(pErr, "insert request post");
  const requestPost = postRow as Post;
  const { error: tErr } = await db.from("thread_messages").insert({
    post_id: requestPost.id,
    user_id: userId,
    agent_id: handler.id,
    role: "agent",
    content: reply,
    evaluation: null,
    created_at: new Date(Date.parse(at) + 1).toISOString(),
  });
  check(tErr, "insert opening message");

  // 4. memories
  await insertMemories(db, userId, handler.id, [
    { kind: "note", content: `Aprendiz pediu: ${content}`, data: { post_id: requestPost.id, action } },
  ]);
  for (const t of memoryTargets) {
    await insertMemories(db, userId, t.agent.id, [{ kind: "branch", content: t.text, data: { child_id: handler.id } }]);
  }
  const { error: uErr } = await db
    .from("agents")
    .update({ last_active_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("id", handler.id);
  check(uErr, "touch agent");

  const [feedPost] = await toFeedPosts(db, userId, [requestPost]);
  return { request_post: feedPost, agent: summary(handler), created, posts: newPosts };
}

// ---------------------------------------------------------------- catch-up

const CatchupSchema = z.object({
  posts: z
    .array(
      z.object({
        kind: z.string(),
        content: z.string().min(1),
        subskill: z.string().nullable().catch(null).default(null),
        difficulty: z.coerce.number().catch(2).default(2),
      }),
    )
    .default([]),
});

/**
 * "While you were away" posts. markSeen = true when the learner is in the app (bumps last_seen_at);
 * the cron passes false so an idle user gets one batch per absence, not one per cron tick.
 */
export async function catchUp(db: SupabaseClient, userId: string, opts: { markSeen?: boolean } = {}): Promise<FeedPost[]> {
  const markSeen = opts.markSeen ?? true;
  const { data: prof, error: pErr } = await db.from("profiles").select("last_catchup_at").eq("id", userId).maybeSingle();
  check(pErr, "load profile");
  const touchSeen = async () => {
    if (markSeen) await db.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
  };
  if (prof?.last_catchup_at && Date.now() - new Date(prof.last_catchup_at as string).getTime() < CATCHUP_COOLDOWN_MS) {
    await touchSeen();
    return [];
  }
  const llm = await getUserLLM(db, userId);
  if (!llm) {
    await touchSeen();
    return [];
  }

  const { data: agentRows, error: aErr } = await db
    .from("agents")
    .select("*")
    .eq("user_id", userId)
    .order("last_active_at", { ascending: false })
    .limit(4);
  check(aErr, "load agents");
  const agents = (agentRows ?? []) as Agent[];

  const results = await Promise.allSettled(
    agents.map(async (agent) => {
      const memories = await latestMemories(db, userId, agent.id, 15);
      const raw = await llm.completeJSON<unknown>({
        system: buildCatchupPrompt(agent, memories),
        messages: [{ role: "user", content: "Gere os 2 posts agora." }],
        maxTokens: 1500,
        temperature: 0.8,
      });
      const parsed = CatchupSchema.parse(raw);
      const ids = new Set(agent.state.skill_map.map((n) => n.id));
      const rows: NewPost[] = [];
      for (const p of parsed.posts.slice(0, 2)) {
        if (p.kind !== "review" && p.kind !== "fun_fact" && p.kind !== "question") continue;
        rows.push({
          agent_id: agent.id,
          kind: p.kind,
          content: p.content.trim(),
          subskill: p.subskill && ids.has(p.subskill) ? p.subskill : agent.state.current_focus,
          difficulty: clampDifficulty(p.difficulty),
        });
      }
      return rows;
    }),
  );

  const all: NewPost[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") all.push(...r.value);
    else console.error("[engine] catch-up failed for agent:", r.reason instanceof Error ? r.reason.message : "unknown");
    void i;
  });
  const inserted = await insertPosts(db, userId, all);
  const nowIso = new Date().toISOString();
  const { error: uErr } = await db
    .from("profiles")
    .update(markSeen ? { last_catchup_at: nowIso, last_seen_at: nowIso } : { last_catchup_at: nowIso })
    .eq("id", userId);
  check(uErr, "update last_catchup_at");
  const feed = await toFeedPosts(db, userId, inserted);
  return feed.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/**
 * Cron: one "while you were away" batch per idle user. Stops starting new users once `budgetMs` is spent so
 * the run fits the hosting function limit; the rest are picked up by the next run (oldest first).
 */
export async function runCatchupForIdleUsers(
  db: SupabaseClient,
  budgetMs = 45_000,
): Promise<{ users: number; posts: number; remaining: number }> {
  const started = Date.now();
  const cutoff = new Date(Date.now() - catchupAfterMs()).toISOString();
  const { data, error } = await db
    .from("profiles")
    .select("id, last_seen_at, last_catchup_at")
    .eq("onboarded", true)
    .lt("last_seen_at", cutoff)
    .order("last_seen_at", { ascending: true })
    .limit(200);
  check(error, "load idle users");
  const due = ((data ?? []) as { id: string; last_seen_at: string; last_catchup_at: string | null }[])
    .filter((p) => !p.last_catchup_at || new Date(p.last_catchup_at).getTime() < new Date(p.last_seen_at).getTime())
    .slice(0, 25);

  let users = 0;
  let posts = 0;
  let done = 0;
  for (const p of due) {
    if (Date.now() - started > budgetMs) break;
    done++;
    try {
      const made = await catchUp(db, p.id, { markSeen: false });
      if (made.length > 0) {
        users++;
        posts += made.length;
      }
    } catch (err) {
      console.error("[engine] cron catch-up failed:", err instanceof Error ? err.message : "unknown");
    }
  }
  return { users, posts, remaining: due.length - done };
}

export type { CatchupResponse };

// ---------------------------------------------------------------- agents

export async function listAgents(db: SupabaseClient, userId: string): Promise<Agent[]> {
  const { data, error } = await db
    .from("agents")
    .select("*")
    .eq("user_id", userId)
    .order("depth", { ascending: true })
    .order("created_at", { ascending: true });
  check(error, "list agents");
  return (data ?? []) as Agent[];
}

export async function getAgentDetail(db: SupabaseClient, userId: string, handle: string): Promise<AgentDetailResponse> {
  const { data, error } = await db.from("agents").select("*").eq("user_id", userId).eq("handle", handle).maybeSingle();
  check(error, "load agent");
  if (!data) throw new HttpError(404, "Agent not found", "not_found");
  const agent = data as Agent;

  const { data: kids, error: kErr } = await db
    .from("agents")
    .select(AGENT_SUMMARY_COLS)
    .eq("user_id", userId)
    .eq("parent_id", agent.id)
    .order("created_at", { ascending: true });
  check(kErr, "load children");

  const { data: postRows, error: ppErr } = await db
    .from("posts")
    .select("*")
    .eq("user_id", userId)
    .eq("agent_id", agent.id)
    .order("created_at", { ascending: false })
    .limit(30);
  check(ppErr, "load agent posts");

  return {
    agent,
    children: (kids ?? []) as AgentSummary[],
    posts: await toFeedPosts(db, userId, (postRows ?? []) as Post[]),
    memories: await latestMemories(db, userId, agent.id, 50),
  };
}
