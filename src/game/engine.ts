import {
  DEFAULT_KILL_ORDER,
  emptyRoleCounts,
  isMafiaRole,
  ROLES,
  ROLE_LIST,
  roleName,
  sanitizeKillOrder,
} from './roles';
import type {
  ActionKind,
  ActionResult,
  ChatMessage,
  DeathInfo,
  DefenseState,
  DefenseView,
  GameState,
  GameView,
  LiveVoteView,
  LogEntry,
  NightAction,
  NightPromptView,
  NightReport,
  NightReportView,
  NightTargetView,
  Player,
  PlayerView,
  RoleId,
  TimerState,
  VoteReport,
  VoteReportView,
  Winner,
} from './types';

const GAME_KEY_VERSION = 1;
const MAX_AVATAR_CHARS = 60000;

function sanitizeAvatar(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  if (value.length < 16 || value.length > MAX_AVATAR_CHARS) return undefined;
  if (!/^data:image\/(?:jpeg|png|webp);base64,/i.test(value)) return undefined;
  return value;
}

function uid(bytes = 9): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function shuffle<T>(items: T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function nowId(): string {
  return `${Date.now().toString(36)}-${uid(4)}`;
}

function blankState(): GameState {
  const created = Date.now();
  return {
    version: GAME_KEY_VERSION,
    code: String(1000 + Math.floor(Math.random() * 9000)),
    createdAt: created,
    updatedAt: created,
    hostId: '',
    hostName: '',
    phase: 'lobby',
    dayNumber: 0,
    nightNumber: 0,
    players: [],
    settings: {
      allowSelfVote: false,
      startAtNight: true,
      revealRoleOnDeath: true,
      discussionSeconds: 0,
      votingSeconds: 0,
      killMode: 'chain',
      killOrder: [...DEFAULT_KILL_ORDER],
      godfatherVariant: 'current',
      voteVisibility: 'hidden',
    },
    roleCounts: emptyRoleCounts(),
    roleConfirmed: [],
    nightActions: {},
    nightDone: [],
    nightOrder: [],
    dayReady: [],
    votes: {},
    previewVotes: {},
    voteRound: 0,
    defenseReady: [],
    resultReady: [],
    chat: [],
    log: [],
    revengeQueue: [],
  };
}

function normalizeState(raw: Partial<GameState> | null | undefined): GameState {
  const base = blankState();
  if (!raw || typeof raw !== 'object') return base;
  const mergedSettings = { ...base.settings, ...(raw.settings || {}) };
  const rawMode = String(((raw.settings || {}) as { killMode?: unknown }).killMode || '');
  mergedSettings.killMode =
    rawMode === 'godfather' || rawMode === 'roles'
      ? rawMode
      : rawMode === 'majority'
        ? 'godfather'
        : 'chain';
  mergedSettings.killOrder = sanitizeKillOrder(mergedSettings.killOrder);
  mergedSettings.godfatherVariant =
    mergedSettings.godfatherVariant === 'doubleVote' ? 'doubleVote' : 'current';
  mergedSettings.voteVisibility =
    mergedSettings.voteVisibility === 'visible' ? 'visible' : 'hidden';
  const rawDefense = (raw as { defense?: unknown }).defense as Partial<DefenseState> | undefined;
  const defense: DefenseState | undefined = rawDefense && Array.isArray(rawDefense.candidates)
    ? {
      day: Math.max(0, Math.floor(Number(rawDefense.day) || 0)),
      round: Math.max(1, Math.floor(Number(rawDefense.round) || 1)),
      candidates: rawDefense.candidates.filter((id): id is string => typeof id === 'string'),
      topIds: Array.isArray(rawDefense.topIds)
        ? rawDefense.topIds.filter((id): id is string => typeof id === 'string')
        : [],
      tally: Array.isArray(rawDefense.tally)
        ? rawDefense.tally
          .filter((row) => row && typeof row.targetId === 'string')
          .map((row) => ({
            targetId: row.targetId,
            votes: Math.max(0, Math.floor(Number(row.votes) || 0)),
            voters: Array.isArray(row.voters) ? row.voters.filter((n): n is string => typeof n === 'string') : [],
          }))
        : [],
      skipped: Array.isArray(rawDefense.skipped)
        ? rawDefense.skipped.filter((n): n is string => typeof n === 'string')
        : [],
      previousVotes: rawDefense.previousVotes && typeof rawDefense.previousVotes === 'object'
        ? Object.fromEntries(
          Object.entries(rawDefense.previousVotes)
            .filter(([voter, target]) => typeof voter === 'string' && typeof target === 'string'),
        )
        : {},
    }
    : undefined;
  const state: GameState = {
    ...base,
    ...raw,
    version: 1,
    settings: mergedSettings,
    roleCounts: (() => {
      const counts = { ...emptyRoleCounts() };
      for (const def of ROLE_LIST) {
        counts[def.id] = Math.max(0, Math.floor(Number(raw.roleCounts?.[def.id]) || 0));
      }
      return counts;
    })(),
    players: Array.isArray(raw.players) ? raw.players.map((p) => {
      const rawRole = p.role as string | null | undefined;
      const role: RoleId | null = rawRole === 'good_boy'
        ? 'citizen'
        : rawRole && rawRole in ROLES
          ? rawRole as RoleId
          : null;
      const next: Player = {
        ...p,
        role,
        avatar: sanitizeAvatar((p as { avatar?: unknown }).avatar),
        betTargetId: typeof p.betTargetId === 'string' ? p.betTargetId : undefined,
        alive: p.alive !== false,
        connected: p.connected !== false,
        muted: !!p.muted,
        revealed: !!p.revealed,
        left: !!p.left,
        notes: Array.isArray(p.notes) ? p.notes : [],
      };
      // حقول أدوار محذوفة من نسخ سابقة (الدرع، تخمين الدور) لا تُحمل للأمام.
      const legacy = next as unknown as Record<string, unknown>;
      delete legacy.shield;
      delete legacy.guessRole;
      return next;
    }) : [],
    roleConfirmed: Array.isArray(raw.roleConfirmed) ? raw.roleConfirmed : [],
    nightActions: raw.nightActions || {},
    nightDone: Array.isArray(raw.nightDone) ? raw.nightDone : [],
    nightOrder: Array.isArray(raw.nightOrder) ? raw.nightOrder : [],
    dayReady: Array.isArray(raw.dayReady) ? raw.dayReady : [],
    votes: raw.votes || {},
    previewVotes: raw.previewVotes || {},
    voteRound: Math.max(0, Math.floor(Number((raw as { voteRound?: unknown }).voteRound) || 0)),
    defense,
    defenseReady: Array.isArray(raw.defenseReady) ? raw.defenseReady : [],
    resultReady: Array.isArray(raw.resultReady) ? raw.resultReady : [],
    chat: Array.isArray(raw.chat) ? raw.chat : [],
    log: Array.isArray(raw.log) ? raw.log : [],
    revengeQueue: Array.isArray(raw.revengeQueue)
      ? raw.revengeQueue
        .filter((r) => r && typeof r.playerId === 'string' && r.kind === 'hunter')
        .map((r) => ({ playerId: r.playerId, kind: 'hunter' as const }))
      : [],
  };
  return state;
}

export class MafiaGame {
  state: GameState;
  private listeners = new Set<() => void>();

  constructor(raw?: Partial<GameState> | null) {
    this.state = normalizeState(raw);
  }

  static fromJSON(json: string): MafiaGame | null {
    try {
      const parsed = JSON.parse(json);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.players)) return null;
      const game = new MafiaGame(parsed);
      if (!game.state.hostId) return null;
      return game;
    } catch {
      return null;
    }
  }

  toJSON(): string {
    return JSON.stringify(this.state);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private changed(): void {
    this.state.updatedAt = Date.now();
    for (const fn of this.listeners) {
      try { fn(); } catch { /* ignore listener errors */ }
    }
  }

  private log(text: string, kind: LogEntry['kind'] = 'info'): void {
    this.state.log.push({
      id: nowId(),
      day: this.state.dayNumber,
      phase: this.state.phase,
      text,
      ts: Date.now(),
      kind,
    });
    if (this.state.log.length > 300) this.state.log = this.state.log.slice(-300);
  }

  private player(id: string | undefined | null): Player | undefined {
    if (!id) return undefined;
    return this.state.players.find((p) => p.id === id);
  }

  private alivePlayers(): Player[] {
    return this.state.players.filter((p) => p.alive && !p.left);
  }

  private aliveMafia(): Player[] {
    return this.state.players.filter((p) => p.alive && !p.left && isMafiaRole(p.role));
  }

  /**
   * تسلسل قرار القتل: المافيا العادية ← العراب ← الجاسوس ← مافيا التسكيت.
   * أول دور حيّ في التسلسل هو صاحب قرار الاغتيال.
   */
  private killAuthorityRole(): RoleId | null {
    const mafia = this.aliveMafia();
    for (const role of this.state.settings.killOrder) {
      if (mafia.some((p) => p.role === role)) return role;
    }
    return null;
  }

  /**
   * هل القتل هذه الليلة يُحسم بتصويت المافيا؟
   * - «أغلبية الأدوار»: دائماً.
   * - «العراب أولاً»: فقط إذا سقط العراب.
   */
  private killByVote(): boolean {
    const mode = this.state.settings.killMode;
    if (mode === 'roles') return true;
    if (mode === 'godfather') return !this.godfatherAlive();
    return false;
  }

  private godfatherAlive(): boolean {
    return this.state.players.some((p) => p.alive && !p.left && p.role === 'mafia_leader');
  }

  /** صوت العراب المزدوج فعّال كلما كان خيار الغرفة مفعّلاً. */
  private godfatherDoubleVote(p: Player): boolean {
    return p.alive
      && !p.left
      && p.role === 'mafia_leader'
      && this.state.settings.godfatherVariant === 'doubleVote';
  }

  /**
   * هل يُخفى التصويت؟ صوت العراب المزدوج يفرض الإخفاء دائماً،
   * وإلا يتبع اختيار المضيف (مخفي أو ظاهر).
   */
  voteIsHidden(): boolean {
    return this.state.settings.godfatherVariant === 'doubleVote'
      || this.state.settings.voteVisibility !== 'visible';
  }

  /** وزن صوت اللاعب في تصويت النهار. */
  voteWeightOf(p: Player): number {
    if (!p.alive || p.left) return 1;
    if (p.role === 'elder') return p.revealed ? 3 : 1;
    if (this.godfatherDoubleVote(p)) return 2;
    return 1;
  }

  /**
   * الإجراء الفعلي للاعب هذه الليلة.
   * - تسلسل القيادة: صاحب القرار يقتل إن كان دوره قتلاً، وإلا يحتفظ بقدرته ويقرر القتل منفصلاً.
   * - العراب أولاً: العراب يقتل، وبقية المافيا تحتفظ بقدراتها.
   * - أغلبية الأدوار: القتل تصويت منفصل، وكل دور يحتفظ بقدرته الخاصة.
   */
  private effectiveAction(p: Player): ActionKind {
    if (!p.role) return 'none';
    if (p.role === 'gambler') return p.betTargetId ? 'none' : 'bet';
    if (!isMafiaRole(p.role)) return ROLES[p.role].action;

    const base = ROLES[p.role].action;
    const mode = this.state.settings.killMode;

    if (mode === 'chain') {
      if (p.alive && p.role === this.killAuthorityRole()) {
        return base === 'kill' ? 'kill' : base;
      }
      return base === 'kill' ? 'none' : base;
    }

    if (mode === 'godfather' && this.godfatherAlive()) {
      if (p.role === 'mafia_leader') return 'kill';
      return base === 'kill' ? 'none' : base;
    }

    return base === 'kill' ? 'none' : base;
  }

  /** هل يحتاج اللاعب قرار قتل منفصلاً عن إجرائه الأساسي؟ */
  private needsKillChoice(p: Player): boolean {
    if (!p.alive || !p.role || !isMafiaRole(p.role)) return false;
    if (this.killByVote()) return true;
    if (this.state.settings.killMode === 'chain') {
      return p.role === this.killAuthorityRole() && ROLES[p.role].action !== 'kill';
    }
    return false;
  }

  private killTargets(): NightTargetView[] {
    return this.alivePlayers()
      .filter((t) => !isMafiaRole(t.role))
      .map((t) => ({ id: t.id, name: t.name }));
  }

  private validKillVote(p: Player, action: NightAction): ActionResult<string | undefined> {
    if (!this.needsKillChoice(p)) {
      return { ok: true, data: undefined };
    }
    const id = action.killTargetId;
    if (!id) {
      if (action.noKill) return { ok: true, data: undefined };
      return { ok: false, error: 'اختر هدف الاغتيال أو اختر عدم القتل هذه الليلة.' };
    }
    const target = this.player(id);
    if (!target || !target.alive) return { ok: false, error: 'هدف الاغتيال غير متاح.' };
    if (isMafiaRole(target.role)) return { ok: false, error: 'لا يمكنك اغتيال فرد من المافيا.' };
    return { ok: true, data: id };
  }

  private specialCount(): number {
    return ROLE_LIST.reduce((sum, def) => {
      if (def.id === 'citizen') return sum;
      return sum + (this.state.roleCounts[def.id] || 0);
    }, 0);
  }

  citizenCount(): number {
    return Math.max(0, this.state.players.length - this.specialCount());
  }

  mafiaCount(): number {
    return ROLE_LIST.reduce(
      (sum, def) => (def.team === 'mafia' ? sum + (this.state.roleCounts[def.id] || 0) : sum),
      0,
    );
  }

  canStart(): ActionResult {
    if (this.state.phase !== 'lobby') return { ok: false, error: 'اللعبة بدأت بالفعل.' };
    const count = this.state.players.length;
    if (count < 5) return { ok: false, error: 'تحتاج 5 لاعبين على الأقل لبدء اللعبة.' };
    if (count > 15) return { ok: false, error: 'الحد الأقصى 15 لاعباً.' };
    if (this.mafiaCount() < 1) return { ok: false, error: 'أضف مافيا واحدة على الأقل.' };
    if (this.mafiaCount() >= count) return { ok: false, error: 'لا يمكن أن تكون كل الأدوار مافيا.' };
    if (this.specialCount() > count) {
      return { ok: false, error: 'عدد الأدوار المختارة أكبر من عدد اللاعبين.' };
    }
    return { ok: true };
  }

  createRoom(hostName: string, avatar?: string): ActionResult<Player> {
    if (this.state.hostId) return { ok: false, error: 'الغرفة موجودة بالفعل.' };
    const res = this.addPlayer(hostName, true, avatar);
    if (!res.ok || !res.data) return res;
    this.state.hostId = res.data.id;
    this.state.hostName = res.data.name;
    this.log(`${res.data.name} أنشأ الغرفة.`, 'phase');
    this.changed();
    return res;
  }

  addPlayer(name: string, isHost = false, avatar?: string): ActionResult<Player> {
    if (this.state.phase !== 'lobby') return { ok: false, error: 'اللعبة بدأت بالفعل.' };
    if (this.state.players.length >= 15) return { ok: false, error: 'الغرفة ممتلئة (15 لاعباً).' };
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 18);
    const safeAvatar = sanitizeAvatar(avatar);
    if (clean.length < 1) return { ok: false, error: 'اكتب اسمك أولاً.' };
    if (this.state.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: 'هذا الاسم مستخدم بالفعل. اختر اسماً آخر.' };
    }
    if (isHost && this.state.hostId) return { ok: false, error: 'هناك مضيف للغرفة بالفعل.' };

    const seat = this.state.players.reduce((max, p) => Math.max(max, p.seat), 0) + 1;
    const player: Player = {
      id: 'p' + uid(6),
      token: uid(12),
      name: clean,
      avatar: safeAvatar,
      seat,
      role: null,
      alive: true,
      connected: true,
      isHost,
      muted: false,
      notes: [],
    };
    this.state.players.push(player);
    this.changed();
    return { ok: true, data: player };
  }

  /** تعديل الاسم والصورة — متاح للاعب داخل الغرفة، ويُستخدم في وضع التطبيق. */
  updateProfile(playerId: string, name: string, avatar?: string | null): ActionResult {
    const p = this.player(playerId);
    if (!p) return { ok: false, error: 'اللاعب غير موجود.' };
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 18);
    if (!clean) return { ok: false, error: 'اكتب اسماً أولاً.' };
    if (this.state.players.some((x) => x.id !== playerId && x.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: 'هذا الاسم مستخدم بالفعل. اختر اسماً آخر.' };
    }
    let nextAvatar = p.avatar;
    if (avatar === null) {
      nextAvatar = undefined;
    } else if (avatar !== undefined) {
      const safe = sanitizeAvatar(avatar);
      if (!safe) return { ok: false, error: 'الصورة المختارة غير صالحة. اختر صورة أخرى.' };
      nextAvatar = safe;
    }
    const oldName = p.name;
    p.name = clean;
    p.avatar = nextAvatar;
    if (p.isHost) this.state.hostName = clean;
    if (oldName !== clean) {
      const notice = `غيّر ${oldName} اسمه إلى ${clean}.`;
      this.log(notice, 'info');
      this.systemChat(notice);
    }
    this.changed();
    return { ok: true };
  }

  removePlayer(playerId: string): ActionResult {
    if (this.state.phase !== 'lobby') return { ok: false, error: 'لا يمكن إخراج لاعب بعد بدء اللعبة.' };
    const p = this.player(playerId);
    if (!p) return { ok: false, error: 'اللاعب غير موجود.' };
    if (p.isHost) return { ok: false, error: 'لا يمكن إخراج المضيف.' };
    this.state.players = this.state.players.filter((x) => x.id !== playerId);
    this.log(`خرج ${p.name} من الغرفة.`, 'info');
    this.changed();
    return { ok: true };
  }

  private purgeFromPhase(playerId: string, removedName?: string): void {
    const s = this.state;
    s.roleConfirmed = s.roleConfirmed.filter((id) => id !== playerId);
    delete s.nightActions[playerId];
    s.nightDone = s.nightDone.filter((id) => id !== playerId);
    s.nightOrder = s.nightOrder.filter((id) => id !== playerId);
    s.dayReady = s.dayReady.filter((id) => id !== playerId);
    s.defenseReady = s.defenseReady.filter((id) => id !== playerId);
    delete s.votes[playerId];
    for (const [voter, target] of Object.entries(s.votes)) {
      if (target === playerId) delete s.votes[voter];
    }
    delete s.previewVotes[playerId];
    for (const [voter, target] of Object.entries(s.previewVotes)) {
      if (target === playerId) delete s.previewVotes[voter];
    }
    if (s.defense) {
      s.defense.candidates = s.defense.candidates.filter((id) => id !== playerId);
      s.defense.topIds = s.defense.topIds.filter((id) => id !== playerId);
      s.defense.tally = s.defense.tally
        .filter((row) => row.targetId !== playerId)
        .map((row) => ({ ...row, voters: row.voters.filter((name) => name !== removedName) }));
      s.defense.skipped = s.defense.skipped.filter((name) => name !== removedName);
      delete s.defense.previousVotes[playerId];
      for (const [voter, target] of Object.entries(s.defense.previousVotes)) {
        if (target === playerId) delete s.defense.previousVotes[voter];
      }
    }
    s.resultReady = s.resultReady.filter((id) => id !== playerId);
    s.revengeQueue = s.revengeQueue.filter((item) => item.playerId !== playerId);
  }

  private advanceAfterRemoval(): void {
    const phase = this.state.phase;
    if (phase === 'reveal') this.checkReveal();
    else if (phase === 'night') this.checkNight();
    else if (phase === 'day') this.checkDay();
    else if (phase === 'voting') this.checkVotes();
    else if (phase === 'defense') this.checkDefenseAfterRemoval();
    else if (phase === 'vote_result') this.checkResultReady();
  }

  /** طرد لاعب أثناء النهار — يستمر في اللعب ويُمنع من العودة. */
  kickPlayer(actorId: string, targetId: string): ActionResult {
    const s = this.state;
    const actor = this.player(actorId);
    if (!actor || !actor.isHost) return { ok: false, error: 'المضيف فقط يمكنه طرد اللاعبين.' };
    if (!['day', 'voting', 'defense', 'vote_result'].includes(s.phase)) {
      return { ok: false, error: 'الطرد متاح في النهار فقط.' };
    }
    if (actorId === targetId) return { ok: false, error: 'لا يمكنك طرد نفسك.' };
    const target = this.player(targetId);
    if (!target) return { ok: false, error: 'اللاعب غير موجود.' };
    if (target.isHost) return { ok: false, error: 'لا يمكن طرد المضيف.' };
    s.players = s.players.filter((p) => p.id !== targetId);
    this.purgeFromPhase(targetId, target.name);
    const notice = `طُرد ${target.name} من الغرفة بقرار المضيف.`;
    this.log(notice, 'info');
    this.systemChat(notice);
    this.changed();
    const winner = this.evaluateWin();
    if (winner) {
      this.endGame(winner, winner === 'mafia' ? 'سيطرت المافيا على المدينة.' : 'تم القضاء على المافيا.');
      return { ok: true };
    }
    this.advanceAfterRemoval();
    return { ok: true };
  }

  /** يخرج المضيف من اللعب ويبقى مديراً للغرفة. */
  leaveGame(playerId: string): ActionResult {
    const s = this.state;
    const p = this.player(playerId);
    if (!p) return { ok: false, error: 'اللاعب غير موجود.' };
    if (!p.isHost) return { ok: false, error: 'هذا الخيار للمضيف فقط.' };
    if (!['reveal', 'night', 'day', 'voting', 'defense', 'vote_result'].includes(s.phase)) {
      return { ok: false, error: 'لا يمكن مغادرة اللعب الآن.' };
    }
    if (p.left) return { ok: false, error: 'غادرت اللعب بالفعل.' };
    p.left = true;
    p.alive = false;
    p.muted = false;
    this.purgeFromPhase(p.id, p.name);
    const notice = `غادر ${p.name} اللعب وبقي مديراً للغرفة.`;
    this.log(notice, 'info');
    this.systemChat(notice);
    this.changed();
    const winner = this.evaluateWin();
    if (winner) {
      this.endGame(winner, winner === 'mafia' ? 'سيطرت المافيا على المدينة.' : 'تم القضاء على المافيا.');
      return { ok: true };
    }
    this.advanceAfterRemoval();
    return { ok: true };
  }

  rejoin(playerId: string, token: string): ActionResult<Player> {
    const p = this.player(playerId);
    if (!p || p.token !== token) return { ok: false, error: 'انتهت صلاحية الجلسة. عد إلى الغرفة من جديد.' };
    p.connected = true;
    this.changed();
    return { ok: true, data: p };
  }

  setConnected(playerId: string, connected: boolean): void {
    const p = this.player(playerId);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    if (!connected) this.autoCompleteForDisconnect(p);
    this.changed();
  }

  private autoCompleteForDisconnect(p: Player): void {
    const s = this.state;
    if (!p.alive) return;
    switch (s.phase) {
      case 'reveal':
        if (!s.roleConfirmed.includes(p.id)) s.roleConfirmed.push(p.id);
        this.checkReveal();
        break;
      case 'night':
        if (!s.nightDone.includes(p.id)) {
          s.nightActions[p.id] = { kind: 'none' };
          s.nightDone.push(p.id);
          s.nightOrder.push(p.id);
        }
        this.checkNight();
        break;
      case 'day':
        if (!s.dayReady.includes(p.id)) s.dayReady.push(p.id);
        this.checkDay();
        break;
      case 'voting':
        if (!s.votes[p.id]) {
          s.votes[p.id] = this.carriedVote(p.id) || 'skip';
          delete s.previewVotes[p.id];
        }
        this.checkVotes();
        break;
      case 'defense':
        if (!s.defenseReady.includes(p.id)) s.defenseReady.push(p.id);
        this.checkDefense();
        break;
      case 'vote_result':
        if (!s.resultReady.includes(p.id)) s.resultReady.push(p.id);
        this.checkResultReady();
        break;
      default:
        break;
    }
  }

  /** التصويت السابق في جولة ما قبل الدفاع، إن بقي صالحاً. */
  private carriedVote(playerId: string): string | undefined {
    const prev = this.state.defense?.previousVotes[playerId];
    if (!prev) return undefined;
    if (prev === 'skip') return 'skip';
    const target = this.player(prev);
    if (!target || !target.alive) return undefined;
    if (target.id === playerId && !this.state.settings.allowSelfVote) return undefined;
    return target.id;
  }

  setRoleCount(role: RoleId, count: number): ActionResult {
    if (this.state.phase !== 'lobby') return { ok: false, error: 'لا يمكن تعديل الأدوار بعد البدء.' };
    if (!(role in ROLES) || role === 'citizen') return { ok: false, error: 'دور غير صالح.' };
    const def = ROLES[role];
    let value = Math.max(0, Math.min(15, Math.floor(Number(count) || 0)));
    if (def.unique && value > 1) value = 1;
    if (def.team === 'mafia' && role !== 'mafia' && value > 1) value = 1;
    this.state.roleCounts[role] = value;
    this.changed();
    return { ok: true };
  }

  setSetting<K extends keyof GameState['settings']>(key: K, value: GameState['settings'][K]): ActionResult {
    if (this.state.phase !== 'lobby') return { ok: false, error: 'لا يمكن تعديل الإعدادات بعد البدء.' };
    if (key === 'killMode') {
      this.state.settings.killMode =
        value === 'godfather' || value === 'roles' ? value : 'chain';
    } else if (key === 'killOrder') {
      this.state.settings.killOrder = sanitizeKillOrder(value);
    } else if (key === 'godfatherVariant') {
      this.state.settings.godfatherVariant = value === 'doubleVote' ? 'doubleVote' : 'current';
    } else if (key === 'voteVisibility') {
      this.state.settings.voteVisibility = value === 'visible' ? 'visible' : 'hidden';
    } else if (key === 'discussionSeconds' || key === 'votingSeconds') {
      const n = Math.max(0, Math.min(900, Math.floor(Number(value) || 0)));
      this.state.settings[key] = n as GameState['settings'][K];
    } else {
      this.state.settings[key] = value;
    }
    this.changed();
    return { ok: true };
  }

  startGame(): ActionResult {
    if (this.state.hostId) {
      const validation = this.canStart();
      if (!validation.ok) return validation;
    } else {
      return { ok: false, error: 'لا يوجد مضيف.' };
    }
    const s = this.state;
    const pool: RoleId[] = [];
    for (const def of ROLE_LIST) {
      if (def.id === 'citizen') continue;
      const count = s.roleCounts[def.id] || 0;
      for (let i = 0; i < count; i += 1) pool.push(def.id);
    }
    const citizens = s.players.length - pool.length;
    s.roleCounts.citizen = Math.max(0, citizens);
    for (let i = 0; i < citizens; i += 1) pool.push('citizen');

    const shuffled = shuffle(pool);
    for (let i = 0; i < s.players.length; i += 1) {
      const p = s.players[i];
      p.role = shuffled[i];
      p.alive = true;
      p.muted = false;
      p.betTargetId = undefined;
      p.revealed = false;
      p.left = false;
      p.lastProtected = undefined;
      p.notes = [];
    }
    s.phase = 'reveal';
    s.roleConfirmed = [];
    s.nightActions = {};
    s.nightDone = [];
    s.nightOrder = [];
    s.dayReady = [];
    s.votes = {};
    s.previewVotes = {};
    s.voteRound = 0;
    s.defense = undefined;
    s.defenseReady = [];
    s.resultReady = [];
    s.dayNumber = 0;
    s.nightNumber = 0;
    s.pendingMute = undefined;
    s.mutedPlayerId = undefined;
    s.revengeQueue = [];
    s.lastNight = undefined;
    s.lastVote = undefined;
    s.winner = undefined;
    s.endReason = undefined;
    s.timer = undefined;
    s.startedAt = Date.now();
    s.chat = [];
    s.log = [];
    this.autoFillOfflinePhase();
    this.log('بدأت اللعبة. توزّعت الأدوار سراً — شاهد بطاقتك ثم أكّد.', 'phase');
    this.changed();
    return { ok: true };
  }

  confirmRole(playerId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'reveal') return { ok: false, error: 'لسنا في مرحلة كشف الأدوار.' };
    const p = this.player(playerId);
    if (!p || !p.role) return { ok: false, error: 'اللاعب غير موجود.' };
    if (!s.roleConfirmed.includes(playerId)) s.roleConfirmed.push(playerId);
    this.checkReveal();
    return { ok: true };
  }

  private checkReveal(): void {
    const s = this.state;
    if (s.phase !== 'reveal') return;
    const active = s.players.filter((p) => !p.left);
    if (active.length > 0 && active.every((p) => s.roleConfirmed.includes(p.id))) {
      if (s.settings.startAtNight) this.beginNight();
      else this.beginDay();
      return;
    }
    this.changed();
  }

  beginNight(): void {
    const s = this.state;
    if (s.phase !== 'reveal' && s.phase !== 'vote_result' && s.phase !== 'day') return;
    s.phase = 'night';
    s.nightNumber += 1;
    s.nightActions = {};
    s.nightDone = [];
    s.nightOrder = [];
    s.dayReady = [];
    s.votes = {};
    s.previewVotes = {};
    s.voteRound = 0;
    s.defense = undefined;
    s.defenseReady = [];
    s.resultReady = [];
    s.timer = undefined;
    for (const p of s.players) p.muted = false;
    s.mutedPlayerId = undefined;
    this.autoFillOfflinePhase();
    this.log(`حلّ الليل ${s.nightNumber}. كل دور ينفّذ إجراءه الآن.`, 'night');
    this.changed();
    this.checkNight();
  }

  /** يكمل إجراءات اللاعبين المنقطعين فور دخول المرحلة، حتى لا تتوقف اللعبة. */
  private autoFillOfflinePhase(): void {
    const s = this.state;
    const alive = this.alivePlayers();
    if (!alive.some((p) => p.connected)) return;
    if (s.phase === 'reveal') {
      for (const p of alive) {
        if (!p.connected && !s.roleConfirmed.includes(p.id)) s.roleConfirmed.push(p.id);
      }
      return;
    }
    if (s.phase === 'night') {
      for (const p of alive) {
        if (p.connected || s.nightDone.includes(p.id)) continue;
        s.nightActions[p.id] = { kind: 'none' };
        s.nightDone.push(p.id);
        s.nightOrder.push(p.id);
      }
      return;
    }
    if (s.phase === 'day') {
      for (const p of alive) {
        if (!p.connected && !s.dayReady.includes(p.id)) s.dayReady.push(p.id);
      }
      return;
    }
    if (s.phase === 'voting') {
      for (const p of alive) {
        if (!p.connected && !s.votes[p.id]) {
          s.votes[p.id] = this.carriedVote(p.id) || 'skip';
          delete s.previewVotes[p.id];
        }
      }
      return;
    }
    if (s.phase === 'defense') {
      for (const p of alive) {
        if (!p.connected && !s.defenseReady.includes(p.id)) s.defenseReady.push(p.id);
      }
      return;
    }
    if (s.phase === 'vote_result') {
      for (const p of alive) {
        if (!p.connected && !s.resultReady.includes(p.id)) s.resultReady.push(p.id);
      }
    }
  }

  submitNightAction(playerId: string, action: NightAction): ActionResult {
    const s = this.state;
    if (s.phase !== 'night') return { ok: false, error: 'لسنا في الليل.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (s.nightDone.includes(playerId)) return { ok: false, error: 'أرسلت إجراءك بالفعل.' };
    if (!p.role) return { ok: false, error: 'دورك غير معروف.' };
    const expected = this.effectiveAction(p);
    const kind = action?.kind;
    if (s.settings.killMode === 'chain' && kind === 'kill' && isMafiaRole(p.role) && this.killAuthorityRole() !== p.role) {
      return { ok: false, error: 'قرار القتل ليس بيدك هذه الليلة — التسلسل يمنحه لدور آخر.' };
    }
    const needsKill = this.needsKillChoice(p);
    const vote = this.validKillVote(p, action);
    if (!vote.ok) return { ok: false, error: vote.error };
    const noKill = needsKill && !vote.data && !!action.noKill;

    if (expected === 'none') {
      if (kind !== 'none') return { ok: false, error: 'لا تملك إجراءً ليلياً.' };
      s.nightActions[playerId] = {
        kind: 'none',
        killTargetId: vote.data,
        noKill: noKill || undefined,
      };
    } else if (expected === 'kill') {
      if (kind !== 'kill') return { ok: false, error: 'إجراء غير صالح لدورك.' };
      if (!action.targetId) {
        if (!action.noKill) return { ok: false, error: 'اختر هدف الاغتيال أو اختر عدم القتل هذه الليلة.' };
        s.nightActions[playerId] = { kind: 'kill', noKill: true };
      } else {
        const target = this.player(action.targetId);
        if (!target || !target.alive) return { ok: false, error: 'الهدف غير متاح.' };
        if (isMafiaRole(target.role)) return { ok: false, error: 'لا يمكنك اغتيال فرد من المافيا.' };
        s.nightActions[playerId] = { kind: 'kill', targetId: target.id };
      }
    } else if (expected === 'bet') {
      if (kind === 'none') {
        // تأجيل الرهان مسموح — يمكنه المراهنة في ليلة لاحقة.
        s.nightActions[playerId] = { kind: 'none' };
      } else {
        if (kind !== 'bet') return { ok: false, error: 'إجراء غير صالح لدورك.' };
        if (!action.targetId) return { ok: false, error: 'اختر لاعباً للرهان أو أجّل الرهان لليلة أخرى.' };
        const target = this.player(action.targetId);
        if (!target || !target.alive) return { ok: false, error: 'الهدف غير متاح.' };
        if (target.id === p.id) return { ok: false, error: 'لا يمكنك المراهنة على نفسك.' };
        p.betTargetId = target.id;
        s.nightActions[playerId] = { kind: 'bet', targetId: target.id };
        this.addNote(
          p.id,
          'gambler',
          `رهانك السري: ${target.name}. إذا أُقصي بالتصويت وأنت حي، تفوز فوراً.`,
        );
      }
    } else {
      if (kind !== expected) return { ok: false, error: 'إجراء غير صالح لدورك.' };
      if (!action.targetId) return { ok: false, error: 'اختر لاعباً أولاً.' };
      const target = this.player(action.targetId);
      if (!target || !target.alive) return { ok: false, error: 'الهدف غير متاح.' };
      if (kind === 'bodyguard' && target.id === p.id) {
        return { ok: false, error: 'لا يمكنك حماية نفسك.' };
      }
      if ((kind === 'investigate' || kind === 'watch') && target.id === p.id) {
        return { ok: false, error: 'لا يمكنك اختيار نفسك.' };
      }
      if (kind === 'mute' && target.id === p.id) {
        return { ok: false, error: 'لا يمكنك تسكيت نفسك.' };
      }
      if ((kind === 'protect' || kind === 'bodyguard') && p.lastProtected === target.id) {
        return { ok: false, error: 'لا يمكنك حماية نفس الهدف ليلتين متتاليتين.' };
      }
      s.nightActions[playerId] = {
        kind,
        targetId: target.id,
        killTargetId: vote.data,
        noKill: noKill || undefined,
      };
    }
    s.nightDone.push(playerId);
    s.nightOrder.push(playerId);
    this.changed();
    this.checkNight();
    return { ok: true };
  }

  private checkNight(): void {
    if (this.state.phase !== 'night') return;
    const alive = this.alivePlayers();
    if (alive.length === 0) return;
    if (alive.every((p) => this.state.nightDone.includes(p.id))) {
      this.resolveNight();
    }
  }

  private tallyVotes(votes: { targetId: string; first: number }[]): string | undefined {
    const counts = new Map<string, { count: number; first: number }>();
    for (const vote of votes) {
      const cur = counts.get(vote.targetId);
      if (cur) {
        cur.count += 1;
        cur.first = Math.min(cur.first, vote.first);
      } else {
        counts.set(vote.targetId, { count: 1, first: vote.first });
      }
    }
    let best: { id: string; count: number; first: number } | null = null;
    for (const [id, val] of counts) {
      if (!best || val.count > best.count || (val.count === best.count && val.first < best.first)) {
        best = { id, count: val.count, first: val.first };
      }
    }
    return best?.id;
  }

  /** اختيار القتل الصريح لفرد مافيا: هدف، أو «لا قتل»، أو لا شيء. */
  private killChoiceOf(action: NightAction | undefined): string | undefined {
    if (!action) return undefined;
    if (action.killTargetId) return action.killTargetId;
    if (action.kind === 'kill' && action.targetId) return action.targetId;
    if (action.noKill) return 'none';
    return undefined;
  }

  private effectiveKillTarget(): string | undefined {
    const s = this.state;
    const mode = s.settings.killMode;

    const finish = (winner: string | undefined): string | undefined =>
      winner === 'none' ? undefined : winner;

    if (mode === 'chain') {
      const authorityRole = this.killAuthorityRole();
      if (!authorityRole) return undefined;
      const killerIds = new Set(
        this.aliveMafia().filter((p) => p.role === authorityRole).map((p) => p.id),
      );
      const votes: { targetId: string; first: number }[] = [];
      for (const id of s.nightOrder) {
        if (!killerIds.has(id)) continue;
        const targetId = this.killChoiceOf(s.nightActions[id]);
        if (!targetId) continue;
        votes.push({ targetId, first: s.nightOrder.indexOf(id) });
      }
      return finish(this.tallyVotes(votes));
    }

    if (mode === 'godfather' && this.godfatherAlive()) {
      // العراب وحده يقرر الاغتيال ما دام حياً.
      const votes: { targetId: string; first: number }[] = [];
      for (const id of s.nightOrder) {
        const voter = this.player(id);
        if (!voter || !voter.alive || voter.role !== 'mafia_leader') continue;
        const targetId = this.killChoiceOf(s.nightActions[id]);
        if (!targetId) continue;
        votes.push({ targetId, first: s.nightOrder.indexOf(id) });
      }
      return finish(this.tallyVotes(votes));
    }

    // وضعا التصويت: كل فرد مافيا يرسل صوت قتل منفصلاً عن قدرته الخاصة.
    const playerVotes: { role: RoleId; targetId: string; first: number }[] = [];
    for (const id of s.nightOrder) {
      const voter = this.player(id);
      const role = voter?.role;
      if (!voter || !voter.alive || !role || !isMafiaRole(role)) continue;
      const targetId = this.killChoiceOf(s.nightActions[id]);
      if (!targetId) continue;
      playerVotes.push({ role, targetId, first: s.nightOrder.indexOf(id) });
    }

    if (mode === 'godfather') {
      // سقط العراب: تصويت جميع أفراد المافيا، صوت لكل لاعب.
      return finish(this.tallyVotes(playerVotes));
    }

    // وضع الأدوار: لكل دور مافيا صوت واحد فقط، حتى لو تعدد أفراده.
    // صوت الدور الداخلي يُحسم بأغلبية أفراده، والتعادل بالأسرع إرسالاً.
    const roleVotes: { targetId: string; first: number }[] = [];
    for (const role of DEFAULT_KILL_ORDER) {
      const group = playerVotes.filter((v) => v.role === role);
      if (group.length === 0) continue;
      const targetId = this.tallyVotes(group);
      if (!targetId) continue;
      const first = Math.min(...group.filter((v) => v.targetId === targetId).map((v) => v.first));
      roleVotes.push({ targetId, first });
    }
    return finish(this.tallyVotes(roleVotes));
  }

  private visitorsMap(killTargetId?: string): Map<string, string[]> {
    const s = this.state;
    const map = new Map<string, string[]>();
    const add = (targetId: string, name: string) => {
      const list = map.get(targetId) || [];
      list.push(name);
      map.set(targetId, list);
    };
    for (const p of this.alivePlayers()) {
      const action = s.nightActions[p.id];
      if (!action) continue;
      const killVisit = action.kind === 'kill' ? action.targetId : action.killTargetId;
      const baseVisit = action.kind !== 'kill' && action.kind !== 'none' && action.kind !== 'bet'
        ? action.targetId
        : undefined;
      if (killVisit && killTargetId && killVisit === killTargetId) add(killVisit, p.name);
      if (baseVisit) add(baseVisit, p.name);
    }
    return map;
  }

  private addNote(playerId: string, kind: 'detective' | 'spy' | 'gambler' | 'system', text: string): void {
    const p = this.player(playerId);
    if (!p) return;
    p.notes.unshift({
      id: nowId(),
      day: this.state.nightNumber,
      kind,
      text,
      ts: Date.now(),
    });
    if (p.notes.length > 40) p.notes = p.notes.slice(0, 40);
  }

  private resolveNight(): void {
    const s = this.state;
    if (s.phase !== 'night') return;
    const alive = this.alivePlayers();
    const report: NightReport = {
      night: s.nightNumber,
      deaths: [],
      saved: false,
      peaceful: false,
      extra: [],
    };

    const killTargetId = this.effectiveKillTarget();
    const killTarget = this.player(killTargetId);
    const doctorTargets = new Set<string>();
    for (const p of alive) {
      if (p.role === 'doctor') {
        const a = s.nightActions[p.id];
        if (a?.kind === 'protect' && a.targetId) {
          doctorTargets.add(a.targetId);
          p.lastProtected = a.targetId;
        }
      }
    }
    const bodyguard = alive.find((p) => {
      if (p.role !== 'bodyguard') return false;
      const a = s.nightActions[p.id];
      return a?.kind === 'bodyguard' && !!a.targetId;
    });
    const bodyguardTargetId = bodyguard ? s.nightActions[bodyguard.id]?.targetId : undefined;
    if (bodyguard && bodyguardTargetId) bodyguard.lastProtected = bodyguardTargetId;

    let muteTarget: Player | undefined;
    const muteMafia = alive.find((p) => p.role === 'mute_mafia');
    if (muteMafia) {
      const a = s.nightActions[muteMafia.id];
      if (a?.kind === 'mute' && a.targetId) muteTarget = this.player(a.targetId);
    }

    const visitors = this.visitorsMap(killTargetId);

    const addDeath = (p: Player, cause: DeathInfo['cause']) => {
      this.killPlayer(p.id, cause);
      report.deaths.push({ playerId: p.id, name: p.name, role: p.role, cause });
    };

    if (!killTarget) {
      report.peaceful = true;
    } else if (doctorTargets.has(killTarget.id)) {
      report.saved = true;
    } else if (bodyguard && bodyguardTargetId === killTarget.id) {
      if (doctorTargets.has(bodyguard.id)) {
        report.saved = true;
      } else {
        addDeath(bodyguard, 'bodyguard');
        report.extra.push('الحارس ضحّى بنفسه لإنقاذ أحد اللاعبين.');
      }
    } else {
      addDeath(killTarget, 'mafia');
    }

    if (muteTarget && muteTarget.alive) {
      s.pendingMute = muteTarget.id;
      report.mutedPlayerId = muteTarget.id;
    }

    for (const p of this.alivePlayers()) {
      if (p.role === 'detective') {
        const a = s.nightActions[p.id];
        if (a?.kind === 'investigate' && a.targetId) {
          const t = this.player(a.targetId);
          if (t) {
            const guilty = isMafiaRole(t.role) && t.role !== 'mafia_leader';
            this.addNote(p.id, 'detective', `تحقيق الليلة ${s.nightNumber}: ${t.name} — ${guilty ? 'من المافيا' : 'ليس من المافيا'}.`);
          }
        }
      }
      if (p.role === 'spy') {
        const a = s.nightActions[p.id];
        if (a?.kind === 'watch' && a.targetId) {
          const t = this.player(a.targetId);
          if (t) {
            const list = (visitors.get(t.id) || []).filter((name) => name !== p.name);
            const text = list.length
              ? `مراقبة الليلة ${s.nightNumber}: زار ${t.name} — ${list.join('، ')}.`
              : `مراقبة الليلة ${s.nightNumber}: لم يزر ${t.name} أحد.`;
            this.addNote(p.id, 'spy', text);
          }
        }
      }
    }

    s.pendingMute = muteTarget?.alive ? muteTarget.id : undefined;
    s.lastNight = report;
    if (report.deaths.length === 0 && !report.saved) report.peaceful = true;
    if (report.saved) this.log('نجحت الحماية هذه الليلة؛ لا وفيات.', 'night');
    if (report.peaceful && !report.saved) this.log('مرّت الليلة بسلام؛ لا وفيات.', 'night');

    if (s.revengeQueue.length > 0) {
      s.phase = 'revenge';
      s.postRevengePhase = 'day';
      this.log('هناك انتقام أخير قبل شروق الشمس...', 'death');
      this.changed();
      return;
    }
    this.afterNightResolved();
  }

  private afterNightResolved(): void {
    const winner = this.evaluateWin();
    if (winner) {
      this.endGame(winner, winner === 'mafia' ? 'سيطرت المافيا على المدينة.' : 'تم القضاء على المافيا.');
      return;
    }
    this.beginDay();
  }

  private beginDay(): void {
    const s = this.state;
    s.phase = 'day';
    s.dayNumber += 1;
    s.dayReady = [];
    s.votes = {};
    s.previewVotes = {};
    s.voteRound = 0;
    s.defense = undefined;
    s.defenseReady = [];
    s.resultReady = [];
    s.timer = s.settings.discussionSeconds > 0
      ? {
        endsAt: Date.now() + s.settings.discussionSeconds * 1000,
        totalMs: s.settings.discussionSeconds * 1000,
        label: 'وقت النقاش',
        kind: 'discussion',
      }
      : undefined;
    for (const p of s.players) p.muted = false;
    s.mutedPlayerId = undefined;
    const mutedId = s.pendingMute;
    s.pendingMute = undefined;
    if (mutedId) {
      const target = this.player(mutedId);
      if (target && target.alive) {
        target.muted = true;
        s.mutedPlayerId = target.id;
        this.log(`تم تسكيت ${target.name} طوال نهار اليوم ${s.dayNumber}.`, 'role');
      }
    }
    this.log(`حلّ نهار اليوم ${s.dayNumber}. ناقشوا وحدّدوا المشتبه بهم.`, 'phase');
    this.autoFillOfflinePhase();
    this.changed();
    this.checkDay();
  }

  markDayReady(playerId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'day') return { ok: false, error: 'لسنا في مرحلة النقاش.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (!s.dayReady.includes(playerId)) s.dayReady.push(playerId);
    this.changed();
    this.checkDay();
    return { ok: true };
  }

  /** شيخ الصالحين يكشف دوره علناً ليصبح صوته ×3. */
  revealElder(playerId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'day' && s.phase !== 'voting' && s.phase !== 'defense') {
      return { ok: false, error: 'كشف الدور متاح في النهار فقط.' };
    }
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (p.role !== 'elder') return { ok: false, error: 'هذا الإجراء لشيخ الصالحين فقط.' };
    if (p.revealed) return { ok: false, error: 'كشفت دورك بالفعل.' };
    p.revealed = true;
    const notice = `كشف ${p.name} عن نفسه: شيخ الصالحين — صوته يُحسب 3 أصوات من الآن.`;
    this.log(notice, 'role');
    this.systemChat(notice);
    this.changed();
    return { ok: true };
  }

  private checkDay(): void {
    if (this.state.phase !== 'day') return;
    const alive = this.alivePlayers();
    if (alive.length > 0 && alive.every((p) => this.state.dayReady.includes(p.id))) {
      this.beginVoting();
    }
  }

  beginVoting(): void {
    const s = this.state;
    if (s.phase !== 'day') return;
    this.startVoteRound(1, {});
  }

  /** بدء جولة تصويت — الأولى في اليوم أو إعادة تصويت بعد الدفاع. */
  private startVoteRound(round: number, carry: Record<string, string>): void {
    const s = this.state;
    s.phase = 'voting';
    s.voteRound = round;
    s.votes = {};
    s.previewVotes = {};
    s.dayReady = [];
    s.defenseReady = [];
    if (round === 1) s.defense = undefined;
    for (const [voterId, targetId] of Object.entries(carry)) {
      const voter = this.player(voterId);
      if (!voter || !voter.alive || voter.left) continue;
      if (targetId === 'skip') {
        s.previewVotes[voterId] = 'skip';
        continue;
      }
      const target = this.player(targetId);
      if (!target || !target.alive) continue;
      if (target.id === voterId && !s.settings.allowSelfVote) continue;
      s.previewVotes[voterId] = target.id;
    }
    s.timer = s.settings.votingSeconds > 0
      ? {
        endsAt: Date.now() + s.settings.votingSeconds * 1000,
        totalMs: s.settings.votingSeconds * 1000,
        label: round === 1 ? 'وقت التصويت' : 'وقت إعادة التصويت',
        kind: 'voting',
      }
      : undefined;
    this.log(
      round === 1
        ? 'بدأ التصويت. اختاروا المشتبه به — صوت الشيخ يساوي 3.'
        : 'بدأت إعادة التصويت. اختياراتكم السابقة محددة مبدئياً ويمكن تغييرها قبل التأكيد.',
      'vote',
    );
    this.autoFillOfflinePhase();
    this.changed();
    this.checkVotes();
  }

  private validVoteTarget(playerId: string, targetId: string): ActionResult<string> {
    const s = this.state;
    if (targetId === 'skip') return { ok: true, data: 'skip' };
    const target = this.player(targetId);
    if (!target || !target.alive) return { ok: false, error: 'الهدف غير متاح.' };
    if (target.id === playerId && !s.settings.allowSelfVote) {
      return { ok: false, error: 'التصويت للنفس غير مسموح في هذه الغرفة.' };
    }
    return { ok: true, data: target.id };
  }

  /** اختيار مبدئي يظهر للجميع كمعاينة حية، ويمكن تغييره حتى التأكيد. */
  previewVote(playerId: string, targetId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'voting') return { ok: false, error: 'التصويت غير مفتوح.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (s.votes[playerId]) return { ok: false, error: 'صوتك مؤكد ولا يمكن تغييره.' };
    const valid = this.validVoteTarget(playerId, targetId);
    if (!valid.ok || !valid.data) return { ok: false, error: valid.error };
    s.previewVotes[playerId] = valid.data;
    this.changed();
    return { ok: true };
  }

  castVote(playerId: string, targetId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'voting') return { ok: false, error: 'التصويت غير مفتوح.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (s.votes[playerId]) return { ok: false, error: 'سجّلت صوتك بالفعل.' };
    const valid = this.validVoteTarget(playerId, targetId);
    if (!valid.ok || !valid.data) return { ok: false, error: valid.error };
    s.votes[playerId] = valid.data;
    delete s.previewVotes[playerId];
    this.changed();
    this.checkVotes();
    return { ok: true };
  }

  private checkVotes(): void {
    if (this.state.phase !== 'voting') return;
    const alive = this.alivePlayers();
    if (alive.length > 0 && alive.every((p) => !!this.state.votes[p.id])) {
      this.resolveVotes();
    }
  }

  private resolveVotes(): void {
    const s = this.state;
    if (s.phase !== 'voting') return;
    const tallies = new Map<string, { votes: number; voters: string[] }>();
    const skipped: string[] = [];
    for (const p of this.alivePlayers()) {
      const targetId = s.votes[p.id];
      if (!targetId || targetId === 'skip') {
        skipped.push(p.name);
        continue;
      }
      const weight = this.voteWeightOf(p);
      const cur = tallies.get(targetId) || { votes: 0, voters: [] };
      cur.votes += weight;
      cur.voters.push(p.name);
      tallies.set(targetId, cur);
    }

    const tally = [...tallies.entries()]
      .map(([targetId, val]) => ({ targetId, votes: val.votes, voters: val.voters }))
      .sort((a, b) => b.votes - a.votes);
    const topVotes = tally[0]?.votes || 0;
    const leaders = tally.filter((t) => t.votes === topVotes && topVotes > 0);
    const revote = s.voteRound > 1;
    const previousTop = s.defense?.topIds || [];
    s.timer = undefined;

    if (leaders.length === 0) {
      const report: VoteReport = {
        day: s.dayNumber,
        round: s.voteRound,
        tally,
        skipped,
        tie: false,
        noElimination: true,
        revote,
      };
      this.log('كل الأصوات كانت امتناعاً — لا إقصاء اليوم.', 'vote');
      this.finishVote(report);
      return;
    }

    // نفس الشخص بقي صاحب أعلى الأصوات بعد الدفاع وإعادة التصويت → يُقصى.
    const repeatsTop = leaders.length === 1 && previousTop.includes(leaders[0].targetId);
    if (!repeatsTop) {
      this.beginDefense(leaders, tally, skipped);
      return;
    }

    const eliminated = this.player(leaders[0].targetId);
    if (!eliminated) {
      this.beginDefense(leaders, tally, skipped);
      return;
    }

    const report: VoteReport = {
      day: s.dayNumber,
      round: s.voteRound,
      tally,
      skipped,
      eliminatedId: eliminated.id,
      tie: false,
      noElimination: false,
      revote,
    };
    s.lastVote = report;
    s.defense = undefined;
    s.defenseReady = [];

    if (eliminated.role === 'jester') {
      this.killPlayer(eliminated.id, 'vote');
      this.endGame('jester', `${eliminated.name} كان المهرج — ونجح في إقناع المدينة بإقصائه!`);
      return;
    }

    const winningGambler = s.players.find(
      (p) => p.alive && !p.left && p.role === 'gambler'
        && p.id !== eliminated.id
        && p.betTargetId === eliminated.id,
    );
    if (winningGambler) {
      this.killPlayer(eliminated.id, 'vote');
      this.log(`أُقصي ${eliminated.name} بتصويت المدينة — رهان ${winningGambler.name} السري صحيح!`, 'vote');
      this.endGame(
        'gambler',
        `أُقصي ${eliminated.name} بالتصويت — نجح رهان ${winningGambler.name} السري وتنتهي اللعبة فوراً.`,
      );
      return;
    }

    this.killPlayer(eliminated.id, 'vote');
    this.log(`أُقصي ${eliminated.name} بتصويت المدينة بعد دفاعه.`, 'vote');

    if (s.revengeQueue.length > 0) {
      s.phase = 'revenge';
      s.postRevengePhase = 'vote_result';
      s.votes = {};
      s.previewVotes = {};
      this.changed();
      return;
    }
    this.finishVote(report);
  }

  /** يبدأ مرحلة دفاع لأصحاب أعلى الأصوات بعد تصويت لم يحسم الإقصاء. */
  private beginDefense(
    leaders: { targetId: string; votes: number; voters: string[] }[],
    tally: { targetId: string; votes: number; voters: string[] }[],
    skipped: string[],
  ): void {
    const s = this.state;
    const topIds = leaders.map((t) => t.targetId);
    const priorRound = s.defense?.round || 0;
    s.defense = {
      day: s.dayNumber,
      round: priorRound + 1,
      candidates: topIds.slice(),
      topIds: topIds.slice(),
      tally: tally.map((row) => ({ ...row, voters: row.voters.slice() })),
      skipped: skipped.slice(),
      previousVotes: { ...s.votes },
    };
    s.phase = 'defense';
    s.timer = undefined;
    s.votes = {};
    s.previewVotes = {};
    s.defenseReady = [];
    s.resultReady = [];
    const names = topIds.map((id) => this.player(id)?.name || '—').join('، ');
    const notice = topIds.length > 1
      ? `تعادل أعلى الأصوات بين ${names}. عليهم الدفاع عن أنفسهم ثم تُعاد جولة التصويت — وإذا تكرر التعادل تستمر جولات الدفاع.`
      : `أعلى الأصوات: ${names}. عليه الدفاع عن نفسه ثم تُعاد جولة التصويت — وإذا بقي الأعلى مرة أخرى يُقصى.`;
    this.log(notice, 'vote');
    this.systemChat(notice);
    this.autoFillOfflinePhase();
    this.changed();
    this.checkDefense();
  }

  private checkDefense(): void {
    if (this.state.phase !== 'defense') return;
    const alive = this.alivePlayers();
    if (alive.length > 0 && alive.every((p) => this.state.defenseReady.includes(p.id))) {
      this.beginRevote();
    }
  }

  /** يعيد التصويت مع جعل تصويت كل لاعب السابق اختياراً افتراضياً قابلاً للتغيير. */
  private beginRevote(): void {
    const s = this.state;
    if (s.phase !== 'defense' || !s.defense) return;
    this.startVoteRound(s.voteRound + 1, s.defense.previousVotes);
  }

  markDefenseReady(playerId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'defense') return { ok: false, error: 'لسنا في مرحلة الدفاع.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (!s.defenseReady.includes(playerId)) s.defenseReady.push(playerId);
    this.changed();
    this.checkDefense();
    return { ok: true };
  }

  /** إذا خرج أحد المدافعين بالطرد أو المغادرة أثناء الدفاع. */
  private checkDefenseAfterRemoval(): void {
    const s = this.state;
    if (s.phase !== 'defense' || !s.defense) return;
    const alive = this.alivePlayers();
    if (alive.length === 0) return;
    const aliveIds = new Set(alive.map((p) => p.id));
    s.defense.candidates = s.defense.candidates.filter((id) => aliveIds.has(id));
    s.defense.topIds = s.defense.topIds.filter((id) => aliveIds.has(id));
    s.defenseReady = s.defenseReady.filter((id) => aliveIds.has(id));
    if (s.defense.candidates.length === 0) {
      const notice = 'خرج صاحب أعلى الأصوات من الغرفة — تُستأنف جولة التصويت.';
      this.log(notice, 'vote');
      this.systemChat(notice);
      this.beginRevote();
      return;
    }
    this.changed();
    this.checkDefense();
  }

  private finishVote(report: VoteReport): void {
    const s = this.state;
    s.lastVote = report;
    s.defense = undefined;
    s.defenseReady = [];
    s.previewVotes = {};
    const winner = this.evaluateWin();
    if (winner) {
      this.endGame(winner, winner === 'mafia' ? 'سيطرت المافيا على المدينة.' : 'تم القضاء على المافيا.');
      return;
    }
    this.state.phase = 'vote_result';
    this.state.resultReady = [];
    this.state.timer = undefined;
    this.autoFillOfflinePhase();
    this.changed();
    this.checkResultReady();
  }

  markResultReady(playerId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'vote_result') return { ok: false, error: 'لسنا في مرحلة النتيجة.' };
    const p = this.player(playerId);
    if (!p || !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (!s.resultReady.includes(playerId)) s.resultReady.push(playerId);
    this.changed();
    this.checkResultReady();
    return { ok: true };
  }

  private checkResultReady(): void {
    if (this.state.phase !== 'vote_result') return;
    const alive = this.alivePlayers();
    if (alive.length > 0 && alive.every((p) => this.state.resultReady.includes(p.id))) {
      this.beginNight();
    }
  }

  submitRevenge(playerId: string, targetId: string): ActionResult {
    const s = this.state;
    if (s.phase !== 'revenge') return { ok: false, error: 'لا يوجد انتقام مطلوب الآن.' };
    const current = s.revengeQueue[0];
    if (!current || current.playerId !== playerId) return { ok: false, error: 'ليس دورك للانتقام.' };
    const target = this.player(targetId);
    if (!target || !target.alive) return { ok: false, error: 'الهدف غير متاح.' };
    if (target.id === playerId) return { ok: false, error: 'اختر لاعباً آخر.' };
    this.log(`${this.player(playerId)?.name || 'المنتقم'} اختار ${target.name} للانتقام.`, 'death');
    this.killPlayer(target.id, 'revenge');
    s.revengeQueue.shift();
    if (s.revengeQueue.length > 0) {
      this.changed();
      return { ok: true };
    }
    this.finishRevenge();
    return { ok: true };
  }

  private finishRevenge(): void {
    const s = this.state;
    s.timer = undefined;
    const winner = this.evaluateWin();
    if (winner) {
      this.endGame(winner, winner === 'mafia' ? 'سيطرت المافيا على المدينة.' : 'تم القضاء على المافيا.');
      return;
    }
    if (s.postRevengePhase === 'vote_result') {
      s.phase = 'vote_result';
      s.resultReady = [];
      s.postRevengePhase = undefined;
      this.autoFillOfflinePhase();
      this.changed();
      this.checkResultReady();
      return;
    }
    s.postRevengePhase = undefined;
    this.beginDay();
  }

  private killPlayer(playerId: string, cause: DeathInfo['cause']): Player | undefined {
    const p = this.player(playerId);
    if (!p || !p.alive) return undefined;
    p.alive = false;
    p.muted = false;
    if (cause === 'mafia') this.log(`اغتيل ${p.name} في الليل.`, 'death');
    else if (cause === 'vote') this.log(`أُقصي ${p.name} بتصويت المدينة.`, 'death');
    else if (cause === 'bodyguard') this.log(`مات ${p.name} دفاعاً عن أحد اللاعبين.`, 'death');
    else this.log(`قتل ${p.name} انتقاماً.`, 'death');

    if (p.role === 'hunter') {
      if (!this.state.revengeQueue.some((r) => r.playerId === p.id)) {
        this.state.revengeQueue.push({ playerId: p.id, kind: 'hunter' });
        this.log(`${p.name} كان الصياد — له رصاصة أخيرة!`, 'role');
      }
    }
    return p;
  }

  private evaluateWin(): Winner | null {
    const alive = this.alivePlayers();
    const mafia = alive.filter((p) => isMafiaRole(p.role)).length;
    const others = alive.length - mafia;
    if (mafia === 0) return 'town';
    if (mafia >= others) return 'mafia';
    return null;
  }

  private endGame(winner: Winner, reason: string): void {
    const s = this.state;
    s.phase = 'over';
    s.winner = winner;
    s.endReason = reason;
    s.timer = undefined;
    s.defense = undefined;
    s.defenseReady = [];
    s.revengeQueue = [];
    s.postRevengePhase = undefined;
    const label = winner === 'mafia'
      ? 'فازت المافيا'
      : winner === 'jester'
        ? 'فاز المهرج'
        : winner === 'gambler'
          ? 'فاز المراهن'
          : 'فازت المدينة';
    this.log(`${label} — ${reason}`, 'phase');
    this.changed();
  }

  private systemChat(text: string): void {
    const s = this.state;
    s.chat.push({ id: nowId(), playerId: 'system', name: 'النظام', text, ts: Date.now(), kind: 'system' });
    if (s.chat.length > 250) s.chat = s.chat.slice(-250);
  }

  sendChat(playerId: string, rawText: string): ActionResult {
    const s = this.state;
    if (!['lobby', 'day', 'voting', 'defense', 'vote_result', 'over'].includes(s.phase)) {
      return { ok: false, error: 'الدردشة متاحة في النهار فقط.' };
    }
    const p = this.player(playerId);
    if (!p) return { ok: false, error: 'اللاعب غير موجود.' };
    if (s.phase !== 'over' && !p.alive) return { ok: false, error: 'أنت خارج اللعبة.' };
    if (p.muted && (s.phase === 'day' || s.phase === 'voting' || s.phase === 'defense' || s.phase === 'vote_result')) {
      return { ok: false, error: 'أنت مُسكَّت اليوم — لا يمكنك الكلام.' };
    }
    const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, 240);
    if (!text) return { ok: false, error: 'اكتب رسالة أولاً.' };
    const msg: ChatMessage = { id: nowId(), playerId, name: p.name, text, ts: Date.now() };
    s.chat.push(msg);
    if (s.chat.length > 250) s.chat = s.chat.slice(-250);
    this.changed();
    return { ok: true };
  }

  resetToLobby(): void {
    const s = this.state;
    s.phase = 'lobby';
    s.dayNumber = 0;
    s.nightNumber = 0;
    s.roleConfirmed = [];
    s.nightActions = {};
    s.nightDone = [];
    s.nightOrder = [];
    s.dayReady = [];
    s.votes = {};
    s.previewVotes = {};
    s.voteRound = 0;
    s.defense = undefined;
    s.defenseReady = [];
    s.resultReady = [];
    s.timer = undefined;
    s.pendingMute = undefined;
    s.mutedPlayerId = undefined;
    s.revengeQueue = [];
    s.postRevengePhase = undefined;
    s.lastNight = undefined;
    s.lastVote = undefined;
    s.winner = undefined;
    s.endReason = undefined;
    s.startedAt = undefined;
    s.chat = [];
    for (const p of s.players) {
      p.role = null;
      p.alive = true;
      p.muted = false;
      p.betTargetId = undefined;
      p.revealed = false;
      p.left = false;
      p.lastProtected = undefined;
      p.notes = [];
    }
    this.log('عادت الغرفة إلى اللوبي. جاهزون لجولة جديدة؟', 'phase');
    this.changed();
  }

  /** إعادة الجولة فوراً من البداية بنفس اللاعبين وتوزيع أدوار جديد. */
  restartRound(actorId: string): ActionResult {
    const s = this.state;
    if (!s.hostId || actorId !== s.hostId) {
      return { ok: false, error: 'المضيف فقط يمكنه إعادة الجولة.' };
    }
    if (s.phase === 'lobby') return { ok: false, error: 'اللعبة لم تبدأ بعد.' };
    const count = s.players.length;
    if (count < 5) return { ok: false, error: 'تحتاج 5 لاعبين على الأقل لإعادة الجولة.' };
    if (count > 15) return { ok: false, error: 'الحد الأقصى 15 لاعباً.' };
    if (this.mafiaCount() < 1) return { ok: false, error: 'أضف مافيا واحدة على الأقل.' };
    if (this.mafiaCount() >= count) return { ok: false, error: 'لا يمكن أن تكون كل الأدوار مافيا.' };
    if (this.specialCount() > count) {
      return { ok: false, error: 'عدد الأدوار المختارة أكبر من عدد اللاعبين.' };
    }
    this.resetToLobby();
    const res = this.startGame();
    if (!res.ok) return res;
    const notice = 'أعاد المضيف الجولة من البداية — توزيع أدوار جديد.';
    this.log(notice, 'phase');
    this.systemChat(notice);
    this.changed();
    return { ok: true };
  }

  private nightTargets(p: Player): NightTargetView[] {
    const alive = this.alivePlayers();
    const action = this.effectiveAction(p);
    if (action === 'none') return [];
    return alive
      .filter((t) => {
        if (action === 'kill') return !isMafiaRole(t.role);
        if (action === 'bodyguard') return t.id !== p.id;
        if (action === 'investigate' || action === 'watch' || action === 'bet' || action === 'mute') {
          return t.id !== p.id;
        }
        return true;
      })
      .map((t) => {
        let disabled = false;
        let reason: string | undefined;
        if ((action === 'protect' || action === 'bodyguard') && p.lastProtected === t.id) {
          disabled = true;
          reason = 'حميته الليلة الماضية';
        }
        return { id: t.id, name: t.name, disabled, reason };
      });
  }

  private promptFor(p: Player): NightPromptView | null {
    const s = this.state;
    if (s.phase !== 'night' || !p.alive || !p.role) return null;
    const action = this.effectiveAction(p);
    const done = s.nightDone.length;
    const total = this.alivePlayers().length;
    const submitted = s.nightDone.includes(p.id);
    const base = {
      kind: action,
      targets: this.nightTargets(p),
      submitted,
      done,
      total,
    };
    const killCopy: { title: string; hint: string } =
      s.settings.killMode === 'godfather' && p.role === 'mafia_leader'
        ? {
            title: 'قرار الاغتيال',
            hint: 'أنت العراب — القرار بيدك وحدك ما دمت حياً. يمكنك اختيار عدم القتل هذه الليلة.',
          }
        : p.role === 'mafia'
          ? {
              title: 'قرار الاغتيال',
              hint: 'أنت صاحب قرار القتل. إن كنتم أكثر من مافيا عادية يُعتمد اختيار الأغلبية، وعند التعادل يُحسب الأسرع إرسالاً. يمكنك اختيار عدم القتل.',
            }
          : p.role === 'mafia_leader'
            ? {
                title: 'قرار الاغتيال النهائي',
                hint: 'المافيا العادية لم تعد حيّة — القرار انتقل إليك، واختيارك نهائي. يمكنك اختيار عدم القتل.',
              }
            : p.role === 'spy'
              ? {
                  title: 'أنت تنفّذ الاغتيال الليلة',
                  hint: 'تسلسل القيادة وصل إليك. يمكنك اختيار هدف الاغتيال أو عدم القتل هذه الليلة.',
                }
              : p.role === 'mute_mafia'
                ? {
                    title: 'أنت تنفّذ الاغتيال الليلة',
                    hint: 'تسلسل القيادة وصل إليك. يمكنك اختيار هدف الاغتيال أو عدم القتل هذه الليلة.',
                  }
                : {
                    title: 'اختر هدف الاغتيال',
                    hint: 'اختر هدفاً من المدينة لفريق المافيا، أو اختر عدم القتل هذه الليلة.',
                  };
    const titles: Record<ActionKind, { title: string; hint: string }> = {
      kill: killCopy,
      mute: {
        title: 'اختر من تسكّته غداً',
        hint: 'سيمنع اللاعب المختار من الكلام والدردشة طوال نهار اليوم التالي فقط.',
      },
      protect: {
        title: 'اختر من تحميه الليلة',
        hint: 'يمكنك حماية نفسك، لكن لا يمكنك حماية نفس اللاعب ليلتين متتاليتين.',
      },
      investigate: {
        title: 'اختر من تحقق فيه',
        hint: 'ستعرف إن كان من المافيا. العراب يظهر بريئاً. النتيجة سرية لك فقط.',
      },
      watch: {
        title: 'اختر من تراقبه',
        hint: 'ستعرف في الصباح كل من زار ذلك اللاعب هذه الليلة.',
      },
      bodyguard: {
        title: 'اختر من تحرسه',
        hint: 'إذا هوجم المحمي، ستموت أنت بدلاً منه. لا يمكنك حماية نفسك.',
      },
      bet: {
        title: 'ضع رهانك السري',
        hint: 'اختر لاعباً. إذا أُقصي هذا اللاعب بتصويت المدينة وأنت حي، تفوز فوراً. يمكنك أيضاً تأجيل الرهان إلى ليلة أخرى.',
      },
      none: {
        title: 'لا إجراء لك هذه الليلة',
        hint: 'أنهِ الليل عندما تكون جاهزاً. يمكنك متابعة اللاعبين الآخرين وانتظار الصباح.',
      },
    };
    let t = titles[action];
    const voteMode = this.killByVote();
    const needsKill = this.needsKillChoice(p);
    const gfAlive = s.settings.killMode === 'godfather' && this.godfatherAlive();
    if (voteMode && action === 'none' && isMafiaRole(p.role)) {
      t = s.settings.killMode === 'roles'
        ? {
            title: 'صوّت باسم دورك',
            hint: 'لكل دور مافيا صوت واحد. اختر هدفاً أدناه أو اختر عدم القتل.',
          }
        : {
            title: 'صوّت لهدف الاغتيال',
            hint: 'سقط العراب — القرار الآن بتصويت أفراد المافيا، ويمكنك اختيار عدم القتل.',
          };
    } else if (gfAlive && action === 'none' && p.role === 'mafia') {
      t = {
        title: 'لا إجراء لك هذه الليلة',
        hint: 'العراب يتولى قرار الاغتيال. قدرتك الخاصة تبقى فعّالة.',
      };
    } else if (action === 'none' && p.role === 'mafia_leader' && !needsKill) {
      t = {
        title: 'دور آخر يتولى قرار القتل',
        hint: 'قرار الاغتيال بيد أول دور حيّ في تسلسل القيادة. أكّد جاهزيتك وانتظر الصباح.',
      };
    }
    if (p.role === 'gambler' && p.betTargetId) {
      const target = this.player(p.betTargetId);
      t = {
        title: 'رهانك محفوظ',
        hint: `رهنت على ${target?.name || '—'}. إذا أُقصي بالتصويت وأنت حي، تفوز فوراً. ليس لديك إجراء آخر هذه الليلة.`,
      };
    }
    const prompt: NightPromptView = {
      ...base,
      title: t.title,
      hint: t.hint,
    };
    if (needsKill) {
      const chainInheritance = s.settings.killMode === 'chain';
      prompt.killVote = {
        title: chainInheritance
          ? 'قرار الاغتيال — إضافة إلى دورك'
          : s.settings.killMode === 'roles'
            ? 'صوت دورك في الاغتيال'
            : 'صوتك في قرار الاغتيال',
        hint:
          chainInheritance
            ? 'تسلسل القيادة وصل إليك، لكنك تحتفظ بقدرتك الأساسية. اختر هدف الاغتيال أو عدم القتل هذه الليلة.'
            : s.settings.killMode === 'roles'
              ? 'صوت واحد لكل دور مافيا. عند تعدد أفراد الدور يُحسم صوتهم بالأغلبية، والتعادل بالأسرع إرسالاً. قدرتك الخاصة تبقى فعّالة، ويمكنك اختيار عدم القتل.'
              : 'العراب لم يعد حياً، والقرار انتقل إليكم جميعاً. الأغلبية تحدد الهدف، والتعادل بالأسرع إرسالاً. قدرتك الخاصة تبقى فعّالة، ويمكنك اختيار عدم القتل.',
        targets: this.killTargets(),
      };
    }
    if (p.role && isMafiaRole(p.role)) {
      prompt.teammates = s.players
        .filter((x) => x.id !== p.id && isMafiaRole(x.role))
        .map((x) => ({
          id: x.id,
          name: x.name,
          role: x.role as RoleId,
          roleName: roleName(x.role),
          alive: x.alive,
        }));
    }
    return prompt;
  }

  private publicNightReport(): NightReportView | null {
    const s = this.state;
    if (!s.lastNight) return null;
    const reveal = s.settings.revealRoleOnDeath || s.phase === 'over';
    const r = s.lastNight;
    return {
      night: r.night,
      deaths: r.deaths.map((d) => ({
        playerId: d.playerId,
        name: d.name,
        role: reveal ? d.role || undefined : undefined,
        cause: d.cause,
      })),
      saved: r.saved,
      peaceful: r.peaceful,
      mutedPlayerId: r.mutedPlayerId,
      mutedName: r.mutedPlayerId ? this.player(r.mutedPlayerId)?.name : undefined,
      extra: r.extra,
    };
  }

  private publicVoteReport(): VoteReportView | null {
    const s = this.state;
    if (!s.lastVote) return null;
    const reveal = s.settings.revealRoleOnDeath || s.phase === 'over';
    const hidden = this.voteIsHidden();
    const r = s.lastVote;
    const elim = r.eliminatedId ? this.player(r.eliminatedId) : undefined;
    return {
      day: r.day,
      round: r.round || 1,
      tally: r.tally.map((t) => {
        const row = {
          targetId: t.targetId,
          name: this.player(t.targetId)?.name || '—',
          votes: t.votes,
        };
        return hidden ? row : { ...row, voters: t.voters.slice() };
      }),
      skipped: r.skipped.length,
      ...(hidden ? {} : { skippedNames: r.skipped.slice() }),
      eliminated: elim
        ? { id: elim.id, name: elim.name, role: reveal ? elim.role || undefined : undefined }
        : undefined,
      tie: r.tie,
      noElimination: r.noElimination,
      revote: !!r.revote,
    };
  }

  private publicDefense(): DefenseView | null {
    const s = this.state;
    const r = s.defense;
    if (s.phase !== 'defense' || !r) return null;
    const hidden = this.voteIsHidden();
    return {
      day: r.day,
      round: r.round,
      candidates: r.candidates.map((id) => ({
        id,
        name: this.player(id)?.name || '—',
      })),
      tally: r.tally.map((t) => {
        const row = {
          targetId: t.targetId,
          name: this.player(t.targetId)?.name || '—',
          votes: t.votes,
        };
        return hidden ? row : { ...row, voters: t.voters.slice() };
      }),
      skipped: r.skipped.length,
      ...(hidden ? {} : { skippedNames: r.skipped.slice() }),
      topVotes: r.tally[0]?.votes || 0,
    };
  }

  /** معاينة حية بالأعداد فقط في التصويت المخفي، وبأسماء المصوّتين في الظاهر. */
  private liveVoteList(): LiveVoteView[] {
    const s = this.state;
    if (s.phase !== 'voting' && s.phase !== 'vote_result') return [];
    const hidden = this.voteIsHidden();
    const rows = new Map<string, LiveVoteView>();
    const add = (targetId: string, locked: boolean, voterName: string) => {
      const row = rows.get(targetId) || {
        targetId,
        name: targetId === 'skip' ? 'امتناع' : this.player(targetId)?.name || '—',
        locked: 0,
        provisional: 0,
        total: 0,
      };
      if (locked) row.locked += 1;
      else row.provisional += 1;
      row.total += 1;
      if (!hidden) {
        if (locked) row.voters = [...(row.voters || []), voterName];
        else row.previewers = [...(row.previewers || []), voterName];
      }
      rows.set(targetId, row);
    };
    for (const p of this.alivePlayers()) {
      const lockedTarget = s.votes[p.id];
      const previewTarget = s.previewVotes[p.id];
      if (lockedTarget) add(lockedTarget, true, p.name);
      else if (previewTarget) add(previewTarget, false, p.name);
    }
    return [...rows.values()].sort((a, b) => {
      if (a.targetId === 'skip') return 1;
      if (b.targetId === 'skip') return -1;
      return b.total - a.total || a.name.localeCompare(b.name, 'ar');
    });
  }

  viewFor(viewerId: string): GameView | null {
    const s = this.state;
    const viewer = this.player(viewerId);
    if (!viewer) return null;
    const rolesRevealed = s.phase === 'over';
    const viewerMafia = isMafiaRole(viewer.role);

    const players: PlayerView[] = s.players.map((p) => {
      const reveal =
        p.id === viewer.id ||
        rolesRevealed ||
        (viewerMafia && isMafiaRole(p.role)) ||
        !!p.revealed ||
        (!p.alive && !p.left && s.settings.revealRoleOnDeath);
      const weight = this.voteWeightOf(p);
      const secretDouble = p.role === 'mafia_leader' && weight > 1
        && !rolesRevealed && p.id !== viewer.id && !viewerMafia;
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        seat: p.seat,
        alive: p.alive,
        connected: p.connected,
        isHost: p.isHost,
        muted: p.muted && p.alive && (s.phase === 'day' || s.phase === 'voting' || s.phase === 'defense' || s.phase === 'vote_result'),
        voteWeight: secretDouble ? 1 : weight,
        revealed: !!p.revealed,
        left: !!p.left,
        role: reveal ? p.role || undefined : undefined,
        team: reveal && p.role ? ROLES[p.role].team : undefined,
      };
    });

    const alive = this.alivePlayers();
    let hasActed = false;
    if (s.phase === 'reveal') hasActed = s.roleConfirmed.includes(viewer.id);
    else if (s.phase === 'night') hasActed = s.nightDone.includes(viewer.id);
    else if (s.phase === 'day') hasActed = s.dayReady.includes(viewer.id);
    else if (s.phase === 'voting') hasActed = !!s.votes[viewer.id];
    else if (s.phase === 'defense') hasActed = s.defenseReady.includes(viewer.id);
    else if (s.phase === 'vote_result') hasActed = s.resultReady.includes(viewer.id);

    const currentRevenge = s.revengeQueue[0];
    const meMuted = viewer.muted && viewer.alive &&
      (s.phase === 'day' || s.phase === 'voting' || s.phase === 'defense' || s.phase === 'vote_result');

    return {
      phase: s.phase,
      day: s.dayNumber,
      night: s.nightNumber,
      code: s.code,
      hostId: s.hostId,
      hostName: s.hostName,
      settings: s.settings,
      roleCounts: s.roleCounts,
      me: {
        id: viewer.id,
        name: viewer.name,
        avatar: viewer.avatar,
        seat: viewer.seat,
        role: viewer.role,
        roleName: viewer.role ? roleName(viewer.role) : '',
        team: viewer.role ? ROLES[viewer.role].team : null,
        alive: viewer.alive,
        connected: viewer.connected,
        isHost: viewer.isHost,
        muted: meMuted,
        betTarget: viewer.role === 'gambler' && viewer.betTargetId
          ? (() => {
            const target = this.player(viewer.betTargetId!);
            return target ? { id: target.id, name: target.name } : undefined;
          })()
          : undefined,
        revealed: !!viewer.revealed,
        left: !!viewer.left,
        canReveal:
          viewer.role === 'elder' &&
          viewer.alive &&
          !viewer.revealed &&
          (s.phase === 'day' || s.phase === 'voting' || s.phase === 'defense'),
        voteWeight: this.voteWeightOf(viewer),
        notes: viewer.notes.slice(0, 40),
        hasActed,
      },
      players,
      counts: {
        total: s.players.length,
        alive: alive.length,
        roleConfirmed: s.roleConfirmed.filter((id) => {
          const p = s.players.find((x) => x.id === id);
          return !!p && !p.left;
        }).length,
        revealTotal: s.players.filter((p) => !p.left).length,
        nightDone: alive.filter((p) => s.nightDone.includes(p.id)).length,
        nightTotal: alive.length,
        dayReady: alive.filter((p) => s.dayReady.includes(p.id)).length,
        dayTotal: alive.length,
        votes: alive.filter((p) => !!s.votes[p.id]).length,
        voteTotal: alive.length,
        previewVotes: alive.filter((p) => !s.votes[p.id] && !!s.previewVotes[p.id]).length,
        defenseReady: alive.filter((p) => s.defenseReady.includes(p.id)).length,
        defenseTotal: alive.length,
        resultReady: alive.filter((p) => s.resultReady.includes(p.id)).length,
        resultTotal: alive.length,
      },
      timer: s.timer ? { ...s.timer, serverNow: Date.now() } : null,
      prompt: this.promptFor(viewer),
      voteSubmitted: !!s.votes[viewer.id],
      myVote: s.votes[viewer.id],
      myPreviewVote: s.votes[viewer.id] ? undefined : s.previewVotes[viewer.id],
      liveVotes: this.liveVoteList(),
      voteHidden: this.voteIsHidden(),
      voteRound: s.voteRound,
      defense: this.publicDefense(),
      voteReport: this.publicVoteReport(),
      nightReport: this.publicNightReport(),
      revenge: currentRevenge
        ? {
          actorId: currentRevenge.playerId,
          actorName: this.player(currentRevenge.playerId)?.name || '—',
          kind: currentRevenge.kind,
          youAreActor: currentRevenge.playerId === viewer.id,
          targets: currentRevenge.playerId === viewer.id
            ? alive.filter((p) => p.id !== viewer.id).map((p) => ({ id: p.id, name: p.name }))
            : [],
        }
        : null,
      chat: s.chat.slice(-200),
      log: s.log.slice(-120),
      winner: s.winner || null,
      endReason: s.endReason,
      rolesRevealed,
      startedAt: s.startedAt,
    };
  }
}

export { GAME_KEY_VERSION };
