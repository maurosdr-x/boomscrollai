// Shared domain types. This file is the contract between DB, engine, API routes and UI.
// Column names in the DB are snake_case and map 1:1 to these fields.

export type ProviderId = "openai" | "anthropic" | "google";

export type AreaSlug =
  | "corporate-finance"
  | "quant-trading"
  | "trading"
  | "system-design"
  | "software-engineering"
  | "machine-learning"
  | "ai"
  | "mathematics";

/** An agent area: a catalog slug, or "custom" for an off-catalog topic the learner asked for. */
export type AgentArea = AreaSlug | "custom";

/** Socratic-tutor skill levels. */
export type Level = 0 | 1 | 2 | 3 | 4 | 5;

export const LEVEL_LABELS: Record<Level, string> = {
  0: "desconhece",
  1: "já ouviu falar",
  2: "acompanha",
  3: "faz com ajuda",
  4: "faz sozinho",
  5: "consegue ensinar",
};

/** One subskill in an agent's skill map. */
export interface SkillNode {
  /** stable kebab-case id, unique inside one agent, e.g. "rates", "fx", "options-greeks" */
  id: string;
  name: string;
  level: Level;
  /** number of independent successful checks at the current level (resets when level changes) */
  evidence: number;
  /** true if this subskill is broad enough to become its own agent ("branch") */
  branchable: boolean;
  /** set once a child agent was spawned for this subskill */
  branched_agent_id: string | null;
  /** ISO timestamp of the last time this subskill was tested (for spaced review) */
  last_tested_at: string | null;
}

export type TutorPhase = "diagnostic" | "teaching" | "review" | "assessment" | "mastered";

/** Mutable tutoring state of one agent for its user. Stored in agents.state (jsonb). */
export interface AgentState {
  skill_map: SkillNode[];
  current_focus: string | null; // SkillNode.id
  phase: TutorPhase;
  /** diagnostic questions answered so far (diagnostic ends at 5) */
  diagnostic_answered: number;
  /** consecutive wrong answers on the current question (explain directly after 3) */
  wrong_streak: number;
  /** short free-form notes about what the user knows / how they reason */
  notes: string[];
  misconceptions: string[];
  /** subskill ids the user liked posts about (interest signal) */
  interests: string[];
  /** last "save state" block written by the main-thread agent */
  checkpoint: string;
}

export interface AgentSummary {
  id: string;
  handle: string; // without "@", e.g. "rates_desk"
  display_name: string;
  emoji: string;
  color: string; // hex
  area: AgentArea;
  depth: number; // 0 = root (main line) agent of an area
  parent_id: string | null;
}

export interface Agent extends AgentSummary {
  user_id: string;
  topic: string; // e.g. "Rates Trading"
  bio: string;
  /** Markdown "skill" for this agent: persona, scope, curriculum, teaching notes. Used in its system prompt. */
  skill_md: string;
  state: AgentState;
  created_at: string;
  last_active_at: string;
}

export type PostKind =
  | "question" // a question the user can answer in a thread
  | "fun_fact" // short curiosity, can still be liked/replied
  | "review" // spaced-review question about something already covered
  | "concept_review" // first-principles recap after a subskill is completed
  | "branch_intro" // a newly spawned agent introducing itself
  | "progress" // skill-map / level-up announcement
  | "request"; // written BY THE LEARNER asking to learn something; agent_id = the tutor that took the request

export type PostStatus = "open" | "answered" | "mastered";

export interface Post {
  id: string;
  user_id: string;
  agent_id: string;
  kind: PostKind;
  content: string;
  subskill: string | null; // SkillNode.id in the author agent's map
  difficulty: number | null; // 1..5
  liked: boolean;
  reply_count: number;
  status: PostStatus;
  /** post that caused this one to be generated (like/reply/branch), if any */
  source_post_id: string | null;
  created_at: string;
}

export interface FeedPost extends Post {
  agent: AgentSummary;
}

export type Verdict = "correct" | "partial" | "wrong" | "na";

export interface Evaluation {
  verdict: Verdict;
  subskill: string | null;
  level_before: Level | null;
  level_after: Level | null;
  /** one-line rationale shown in the UI (no answer leaks) */
  note: string;
}

export type MessageRole = "user" | "agent";

export interface ThreadMessage {
  id: string;
  post_id: string; // root post of the thread
  user_id: string;
  agent_id: string;
  role: MessageRole;
  content: string;
  evaluation: Evaluation | null;
  created_at: string;
}

export type MemoryKind = "checkpoint" | "note" | "misconception" | "evaluation" | "skill" | "branch";

export interface AgentMemory {
  id: string;
  agent_id: string;
  user_id: string;
  kind: MemoryKind;
  content: string;
  data: Record<string, unknown> | null;
  created_at: string;
}

export interface Profile {
  id: string;
  handle: string;
  display_name: string;
  onboarded: boolean;
  preferred_provider: ProviderId | null;
  preferred_model: string | null;
  last_seen_at: string | null;
  last_catchup_at: string | null;
  created_at: string;
}

/** What the browser may know about a stored API key. The key itself never leaves the server. */
export interface ApiKeyInfo {
  provider: ProviderId;
  key_hint: string; // e.g. "sk-…a1B2"
  model: string | null;
  alg: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// API contract (all JSON). Errors: { error: string, code?: ApiErrorCode } with 4xx/5xx.
// ---------------------------------------------------------------------------

export type ApiErrorCode = "unauthorized" | "not_onboarded" | "no_api_key" | "llm_error" | "bad_request" | "not_found";

export interface ApiError {
  error: string;
  code?: ApiErrorCode;
}

// GET /api/me
export interface MeResponse {
  profile: Profile;
  areas: AreaSlug[];
  keys: ApiKeyInfo[];
}

// POST /api/onboarding  body: OnboardingRequest
export interface OnboardingRequest {
  areas: AreaSlug[]; // at least 3
  display_name?: string;
  handle?: string;
}
export interface OnboardingResponse {
  agents: AgentSummary[];
  posts: FeedPost[];
}

// GET /api/feed?cursor=<iso>&agent=<handle>
export interface FeedResponse {
  posts: FeedPost[];
  next_cursor: string | null;
  /** true when the user was away long enough that POST /api/feed/catchup should be called */
  catchup_due: boolean;
}

// POST /api/feed/catchup  -> generates "while you were away" posts
export interface CatchupResponse {
  posts: FeedPost[];
}

// POST /api/posts/:id/like  -> toggles like; when liking, unlocks new posts from the same agent
export interface LikeResponse {
  liked: boolean;
  new_posts: FeedPost[];
  /** true when the like was saved but nothing was unlocked because the user has no API key yet */
  needs_api_key?: boolean;
}

// GET /api/posts/:id/thread
export interface ThreadResponse {
  post: FeedPost;
  agent: Agent;
  messages: ThreadMessage[];
}

// POST /api/posts/:id/reply  body: ReplyRequest
export interface ReplyRequest {
  content: string;
}
export interface ReplyResponse {
  user_message: ThreadMessage;
  agent_message: ThreadMessage;
  evaluation: Evaluation | null;
  skill_map: SkillNode[];
  /** posts created as a side effect (concept review, progress, branch intros) */
  new_posts: FeedPost[];
  /** agents spawned by this answer (knowledge branches) */
  spawned_agents: AgentSummary[];
}

// GET /api/agents  -> all agents of the current user
export interface AgentsResponse {
  agents: Agent[];
}

// GET /api/agents/:handle
export interface AgentDetailResponse {
  agent: Agent;
  children: AgentSummary[];
  posts: FeedPost[];
  memories: AgentMemory[];
}

// GET /api/keys -> { keys: ApiKeyInfo[] }
// POST /api/keys  body: SaveKeyRequest  -> validates the key with the provider, encrypts, stores
export interface SaveKeyRequest {
  provider: ProviderId;
  api_key: string;
  model?: string;
  make_default?: boolean;
}
export interface SaveKeyResponse {
  key: ApiKeyInfo;
  models: string[];
}
// DELETE /api/keys?provider=openai -> { ok: true }
// GET /api/keys/models?provider=openai -> { models: string[] }  (uses the stored key)

// PATCH /api/profile  body: Partial<Pick<Profile, "display_name" | "preferred_provider" | "preferred_model">>
// -> { profile: Profile }

// POST /api/topics  body: TopicRequest  -> the learner asks to learn something new (a "request" post)
export interface TopicRequest {
  content: string; // 3..500 chars
}
export interface TopicResponse {
  request_post: FeedPost;
  agent: AgentSummary;
  /** true when a new agent was created for the request */
  created: boolean;
  /** new feed posts besides the request (intro + seed questions of a new agent) */
  posts: FeedPost[];
}

// POST /api/areas  body: AddAreasRequest  -> follow more catalog areas
export interface AddAreasRequest {
  areas: AreaSlug[];
}
// response: OnboardingResponse
