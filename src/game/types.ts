export type RoleId =
  | 'citizen'
  | 'mafia'
  | 'mafia_leader'
  | 'mute_mafia'
  | 'doctor'
  | 'detective'
  | 'bodyguard'
  | 'hunter'
  | 'jester'
  | 'spy'
  | 'gambler'
  | 'elder';

export type Team = 'mafia' | 'town';
export type Winner = Team | 'jester' | 'gambler';
export type KillMode = 'chain' | 'godfather' | 'roles';
export type GodfatherVariant = 'current' | 'doubleVote';
export type VoteVisibility = 'hidden' | 'visible';

export type Phase =
  | 'lobby'
  | 'reveal'
  | 'night'
  | 'day'
  | 'voting'
  | 'defense'
  | 'vote_result'
  | 'revenge'
  | 'over';

export type ActionKind =
  | 'kill'
  | 'mute'
  | 'protect'
  | 'watch'
  | 'investigate'
  | 'bodyguard'
  | 'bet'
  | 'none';

export interface Settings {
  allowSelfVote: boolean;
  startAtNight: boolean;
  revealRoleOnDeath: boolean;
  /** 0 = بدون مؤقت */
  discussionSeconds: number;
  /** 0 = بدون مؤقت */
  votingSeconds: number;
  /** طريقة اختيار هدف الاغتيال */
  killMode: KillMode;
  /** ترتيب أدوار المافيا في نمط تسلسل القيادة */
  killOrder: RoleId[];
  /** العراب: دوره الحالي أو صوت مزدوج سري */
  godfatherVariant: GodfatherVariant;
  /** إظهار هوية المصوّتين أو إخفاؤها — صوت العراب المزدوج يفرض الإخفاء */
  voteVisibility: VoteVisibility;
}

export interface NightAction {
  kind: ActionKind;
  targetId?: string;
  /** صوت الاغتيال في نمط أغلبية المافيا — منفصل عن الإجراء الخاص */
  killTargetId?: string;
  /** اختيار صريح بعدم القتل هذه الليلة */
  noKill?: boolean;
}

export interface PrivateNote {
  id: string;
  day: number;
  kind: 'detective' | 'spy' | 'gambler' | 'system';
  text: string;
  ts: number;
}

export interface Player {
  id: string;
  token: string;
  name: string;
  /** صورة شخصية صغيرة محفوظة كـ data URL — اختيارية */
  avatar?: string;
  seat: number;
  role: RoleId | null;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  muted: boolean;
  /** هدف رهان المراهن السري — يبقى محفوظاً حتى إقصائه بالتصويت */
  betTargetId?: string;
  /** كشف شيخ الصالحين عن دوره علناً */
  revealed?: boolean;
  /** خرج من اللعب وبقي في الغرفة (المضيف) */
  left?: boolean;
  lastProtected?: string;
  notes: PrivateNote[];
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  ts: number;
  kind?: 'system';
}

export interface LogEntry {
  id: string;
  day: number;
  phase: Phase;
  text: string;
  ts: number;
  kind?: 'death' | 'phase' | 'info' | 'vote' | 'night' | 'role';
}

export interface TimerState {
  endsAt: number;
  totalMs: number;
  label: string;
  kind: 'discussion' | 'voting';
}

export interface DeathInfo {
  playerId: string;
  name: string;
  role: RoleId | null;
  cause: 'mafia' | 'vote' | 'revenge' | 'bodyguard';
}

export interface NightReport {
  night: number;
  deaths: DeathInfo[];
  saved: boolean;
  peaceful: boolean;
  mutedPlayerId?: string;
  extra: string[];
}

export interface VoteTally {
  targetId: string;
  votes: number;
  voters: string[];
}

export interface VoteReport {
  day: number;
  /** رقم جولة التصويت في اليوم — 1 أول تصويت، وما بعده إعادة تصويت */
  round: number;
  tally: VoteTally[];
  skipped: string[];
  eliminatedId?: string;
  tie: boolean;
  noElimination: boolean;
  /** هل هذه نتيجة إعادة تصويت بعد مرحلة دفاع؟ */
  revote: boolean;
}

export interface DefenseState {
  day: number;
  /** رقم جولة الدفاع داخل اليوم */
  round: number;
  /** من يحق له الدفاع الآن — صاحب أو أصحاب أعلى الأصوات */
  candidates: string[];
  /** أعلى مجموعة في التصويت الذي أدى إلى الدفاع */
  topIds: string[];
  tally: VoteTally[];
  skipped: string[];
  /** تصويتات الجولة السابقة — تُستخدم كاختيار افتراضي في إعادة التصويت */
  previousVotes: Record<string, string>;
}

export interface LiveVoteView {
  targetId: string;
  name: string;
  locked: number;
  provisional: number;
  total: number;
  /** أسماء المصوّتين المؤكدين — في التصويت الظاهر فقط */
  voters?: string[];
  /** أسماء أصحاب الاختيارات المبدئية — في التصويت الظاهر فقط */
  previewers?: string[];
}

export interface DefenseView {
  day: number;
  round: number;
  candidates: { id: string; name: string }[];
  tally: PublicVoteTally[];
  skipped: number;
  skippedNames?: string[];
  topVotes: number;
}

export interface RevengeItem {
  playerId: string;
  kind: 'hunter';
}

export interface GameState {
  version: 1;
  code: string;
  createdAt: number;
  updatedAt: number;
  hostId: string;
  hostName: string;
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  players: Player[];
  settings: Settings;
  roleCounts: Record<RoleId, number>;
  roleConfirmed: string[];
  nightActions: Record<string, NightAction>;
  nightDone: string[];
  nightOrder: string[];
  dayReady: string[];
  votes: Record<string, string>;
  /** اختيارات مبدئية غير مؤكدة — تظهر للجميع كمعاينة حية */
  previewVotes: Record<string, string>;
  /** رقم جولة التصويت الحالية داخل اليوم */
  voteRound: number;
  /** مرحلة الدفاع وإعادة التصويت */
  defense?: DefenseState;
  defenseReady: string[];
  resultReady: string[];
  chat: ChatMessage[];
  log: LogEntry[];
  timer?: TimerState;
  pendingMute?: string;
  mutedPlayerId?: string;
  revengeQueue: RevengeItem[];
  postRevengePhase?: 'day' | 'vote_result';
  lastNight?: NightReport;
  lastVote?: VoteReport;
  winner?: Winner;
  endReason?: string;
  startedAt?: number;
}

export interface NightTargetView {
  id: string;
  name: string;
  disabled?: boolean;
  reason?: string;
}

export interface NightPromptView {
  kind: ActionKind;
  title: string;
  hint: string;
  targets: NightTargetView[];
  /** في نمط أغلبية المافيا: تصويت مستقل عن الإجراء الخاص */
  killVote?: {
    title: string;
    hint: string;
    targets: NightTargetView[];
  };
  submitted: boolean;
  done: number;
  total: number;
  teammates?: {
    id: string;
    name: string;
    role: RoleId;
    roleName: string;
    alive: boolean;
  }[];
}

export interface PlayerView {
  id: string;
  name: string;
  avatar?: string;
  seat: number;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  muted: boolean;
  voteWeight: number;
  revealed: boolean;
  left: boolean;
  role?: RoleId;
  team?: Team | 'neutral';
}

export interface MeView {
  id: string;
  name: string;
  avatar?: string;
  seat: number;
  role: RoleId | null;
  /** هدف رهان المراهن — يظهر له وحده */
  betTarget?: { id: string; name: string };
  roleName: string;
  team: Team | 'neutral' | null;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  muted: boolean;
  revealed: boolean;
  left: boolean;
  canReveal: boolean;
  voteWeight: number;
  notes: PrivateNote[];
  hasActed: boolean;
}

export interface PublicDeathView {
  playerId: string;
  name: string;
  role?: RoleId;
  cause: DeathInfo['cause'];
}

export interface NightReportView {
  night: number;
  deaths: PublicDeathView[];
  saved: boolean;
  peaceful: boolean;
  mutedPlayerId?: string;
  mutedName?: string;
  extra: string[];
}

export interface PublicVoteTally {
  targetId: string;
  name: string;
  votes: number;
  /** أسماء المصوّتين — في التصويت الظاهر فقط */
  voters?: string[];
}

export interface VoteReportView {
  day: number;
  round: number;
  tally: PublicVoteTally[];
  skipped: number;
  skippedNames?: string[];
  eliminated?: { id: string; name: string; role?: RoleId };
  tie: boolean;
  noElimination: boolean;
  revote: boolean;
}

export interface RevengeView {
  actorId: string;
  actorName: string;
  kind: 'hunter';
  youAreActor: boolean;
  targets: { id: string; name: string }[];
}

export interface TimerView {
  endsAt: number;
  totalMs: number;
  label: string;
  kind: TimerState['kind'];
  serverNow: number;
}

export interface GameView {
  phase: Phase;
  day: number;
  night: number;
  code: string;
  hostId: string;
  hostName: string;
  settings: Settings;
  roleCounts: Record<RoleId, number>;
  me: MeView;
  players: PlayerView[];
  counts: {
    total: number;
    alive: number;
    roleConfirmed: number;
    revealTotal: number;
    nightDone: number;
    nightTotal: number;
    dayReady: number;
    dayTotal: number;
    votes: number;
    voteTotal: number;
    previewVotes: number;
    defenseReady: number;
    defenseTotal: number;
    resultReady: number;
    resultTotal: number;
  };
  timer: TimerView | null;
  prompt: NightPromptView | null;
  voteSubmitted: boolean;
  myVote?: string;
  myPreviewVote?: string;
  /** معاينة حية لجميع الاختيارات المبدئية والمؤكدة */
  liveVotes: LiveVoteView[];
  /** هل التصويت مخفي حالياً؟ */
  voteHidden: boolean;
  voteRound: number;
  defense: DefenseView | null;
  voteReport: VoteReportView | null;
  nightReport: NightReportView | null;
  revenge: RevengeView | null;
  chat: ChatMessage[];
  log: LogEntry[];
  winner: Winner | null;
  endReason?: string;
  rolesRevealed: boolean;
  startedAt?: number;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
