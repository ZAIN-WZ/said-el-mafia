#!/usr/bin/env node
/*
 * اختبارات محرك صيد المافيا — تعمل بدون بناء مسبق.
 * تنسخ types/roles/engine من src إلى مجلد مؤقت، تضيف تعريفاً لبطاقات JPG،
 * تترجمها إلى CommonJS عبر tsc المحلي، ثم تشغّل سيناريوهات اللعبة.
 *
 * التشغيل: node tests/engine-tests.cjs
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const GAME_DIR = path.join(ROOT, 'src', 'game');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mafia-engine-tests-'));
const SRC = path.join(TMP, 'src');
const OUT = path.join(TMP, 'out');

fs.mkdirSync(SRC, { recursive: true });
for (const name of ['types', 'roles', 'engine']) {
  fs.copyFileSync(path.join(GAME_DIR, name + '.ts'), path.join(SRC, name + '.ts'));
}
fs.writeFileSync(
  path.join(SRC, 'cards.d.ts'),
  'declare module "*.jpg" { const src: string; export default src; }\n'
  + 'declare module "*.png" { const src: string; export default src; }\n'
  + 'declare module "*.webp" { const src: string; export default src; }\n'
);
fs.writeFileSync(path.join(TMP, 'tsconfig.json'), JSON.stringify({
  compilerOptions: {
    module: 'commonjs',
    target: 'ES2020',
    rootDir: 'src',
    skipLibCheck: true,
    outDir: 'out',
    noEmitOnError: false,
  },
  include: ['src/*.ts'],
}));

const tscBin = path.join(ROOT, 'node_modules', '.bin', 'tsc');
execFileSync(tscBin, ['-p', path.join(TMP, 'tsconfig.json')], {
  stdio: 'pipe',
  encoding: 'utf8',
});
if (!fs.existsSync(path.join(OUT, 'engine.js'))) {
  throw new Error('فشل ترميز المحرك إلى JavaScript للاختبار.');
}

// استيرادات بطاقات الأدوار في Node مجرد مسارات نصية — ننشئ ملفات صور وهمية
// ونعلّم Node كيف يقرأها، بدل نسخ أصول الويب إلى مجلد الاختبار.
for (const ext of ['.jpg', '.jpeg', '.png', '.webp']) {
  require.extensions[ext] = (module, filename) => {
    module.exports = filename;
  };
}
for (const file of fs.readdirSync(OUT)) {
  if (!file.endsWith('.js')) continue;
  const code = fs.readFileSync(path.join(OUT, file), 'utf8');
  for (const match of code.matchAll(/require\("([^"]+\.(?:jpg|jpeg|png|webp))"\)/g)) {
    const asset = path.resolve(OUT, match[1]);
    if (!fs.existsSync(asset)) {
      fs.mkdirSync(path.dirname(asset), { recursive: true });
      fs.writeFileSync(asset, '');
    }
  }
}

const { MafiaGame } = require(path.join(OUT, 'engine.js'));
const roles = require(path.join(OUT, 'roles.js'));

const AVATAR = 'data:image/jpeg;base64,' + 'A'.repeat(64);
const OTHER_AVATAR = 'data:image/png;base64,' + 'B'.repeat(64);

const SETTINGS = {
  allowSelfVote: false,
  startAtNight: true,
  revealRoleOnDeath: true,
  discussionSeconds: 0,
  votingSeconds: 0,
  killMode: 'chain',
  killOrder: roles.DEFAULT_KILL_ORDER.slice(),
  godfatherVariant: 'current',
  voteVisibility: 'hidden',
};

function makeGame(roleList, options = {}) {
  const players = roleList.map((role, index) => ({
    id: 'p' + (index + 1),
    token: 't' + index,
    name: 'لاعب ' + (index + 1),
    seat: index + 1,
    role,
    alive: true,
    connected: true,
    isHost: index === 0,
    muted: false,
    notes: [],
  }));
  if (options.betTargetId) players[0].betTargetId = options.betTargetId;
  if (options.deadGambler) players[0].alive = false;
  if (options.avatar) players[0].avatar = options.avatar;

  const counts = roles.emptyRoleCounts();
  for (const role of roleList) counts[role] = (counts[role] || 0) + 1;

  return new MafiaGame({
    version: 1,
    code: 'TEST01',
    hostId: players[0].id,
    hostName: players[0].name,
    phase: 'voting',
    dayNumber: 1,
    nightNumber: 1,
    players,
    settings: { ...SETTINGS, ...(options.settings || {}) },
    roleCounts: counts,
    roleConfirmed: players.map((p) => p.id),
    nightActions: {},
    nightDone: [],
    nightOrder: [],
    dayReady: [],
    votes: {},
    previewVotes: {},
    voteRound: 1,
    defenseReady: [],
    resultReady: [],
    chat: [],
    log: [],
    revengeQueue: options.revengeQueue || [],
  });
}

function voteAll(game, targetId) {
  for (const p of game.state.players.filter((x) => x.alive)) {
    const choice = p.id === targetId && !game.state.settings.allowSelfVote ? 'skip' : targetId;
    const res = game.castVote(p.id, choice);
    assert.equal(res.ok, true, `castVote ${p.id}: ${res.error || ''}`);
  }
}

function eliminateByVote(game, targetId) {
  assert.equal(game.state.phase, 'voting');
  voteAll(game, targetId);
  assert.equal(game.state.phase, 'defense', 'أول تصويت يجب أن ينتقل إلى الدفاع');
  for (const p of game.state.players.filter((x) => x.alive)) {
    assert.equal(game.markDefenseReady(p.id).ok, true);
  }
  assert.equal(game.state.phase, 'voting', 'بعد الدفاع تبدأ إعادة التصويت');
  voteAll(game, targetId);
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// ---------------------------------------------------------------- data model
test('الولد الصالح محذوف من الأنواع والقوائم والعدادات', () => {
  assert.equal(roles.ROLES.good_boy, undefined);
  assert.equal(roles.ROLE_LIST.some((role) => role.id === 'good_boy'), false);
  assert.equal('good_boy' in roles.emptyRoleCounts(), false);
});

test('المراهن هو الدور المحايد الجديد بفوز خاص', () => {
  const gambler = roles.ROLES.gambler;
  assert.equal(gambler.team, 'neutral');
  assert.equal(gambler.action, 'bet');
  assert.match(gambler.detail, /أُقصي/);
  assert.equal(roles.ROLE_LIST.filter((role) => role.id === 'gambler').length, 1);
});

test('ترحيل اللعبة المحفوظة: good_boy يصبح مواطناً ويُحذف الدرع والانتقام القديم', () => {
  const saved = JSON.parse(JSON.stringify({
    version: 1,
    code: 'OLD001',
    hostId: 'p1',
    hostName: 'المضيف',
    phase: 'day',
    dayNumber: 2,
    nightNumber: 2,
    settings: SETTINGS,
    roleCounts: { ...roles.emptyRoleCounts(), good_boy: 2, citizen: 3 },
    players: [
      {
        id: 'p1', token: 'a', name: 'المضيف', seat: 1, role: 'good_boy',
        alive: true, connected: true, isHost: true, muted: false, shield: true, notes: [],
      },
      {
        id: 'p2', token: 'b', name: 'مراهن', seat: 2, role: 'gambler',
        alive: true, connected: true, isHost: false, muted: false, shield: true,
        betTargetId: 'p1', notes: [],
      },
      {
        id: 'p3', token: 'c', name: 'مواطن', seat: 3, role: 'citizen',
        alive: true, connected: true, isHost: false, muted: false, shield: false, notes: [],
      },
    ],
    roleConfirmed: [], nightActions: {}, nightDone: [], nightOrder: [],
    dayReady: [], votes: {}, previewVotes: {}, voteRound: 0,
    defenseReady: [], resultReady: [], chat: [], log: [],
    revengeQueue: [
      { playerId: 'p1', kind: 'good_boy' },
      { playerId: 'p2', kind: 'hunter' },
    ],
  }));
  const game = MafiaGame.fromJSON(JSON.stringify(saved));
  assert.ok(game);
  const host = game.state.players.find((p) => p.id === 'p1');
  assert.equal(host.role, 'citizen');
  assert.equal(host.shield, undefined);
  assert.equal(game.state.roleCounts.good_boy, undefined);
  assert.equal(game.state.roleCounts.citizen, 3);
  assert.deepEqual(game.state.revengeQueue, [{ playerId: 'p2', kind: 'hunter' }]);
  assert.equal(game.state.players.find((p) => p.id === 'p2').betTargetId, 'p1');
});

test('اللعبة المحفوظة غير الصالحة تُرفض بدون انفجار', () => {
  assert.equal(MafiaGame.fromJSON('{'), null);
  assert.equal(MafiaGame.fromJSON(JSON.stringify({ hello: 'world' })), null);
  assert.equal(MafiaGame.fromJSON(JSON.stringify({ version: 1, players: [] })), null);
});

test('setRoleCount يرفض الولد الصالح', () => {
  const game = new MafiaGame();
  const res = game.setRoleCount('good_boy', 1);
  assert.equal(res.ok, false);
});

// ---------------------------------------------------------------- profiles
test('الصورة تُقبل وتُرفض وتُحفظ مع الاسم', () => {
  const game = new MafiaGame();
  const created = game.createRoom('المضيف', AVATAR);
  assert.equal(created.ok, true);
  assert.equal(game.state.players[0].avatar, AVATAR);
  const guest = game.addPlayer('ضيف', false, OTHER_AVATAR);
  assert.equal(guest.ok, true);
  assert.equal(guest.data.avatar, OTHER_AVATAR);

  const bad = game.addPlayer('سيء', false, 'javascript:alert(1)');
  assert.equal(bad.ok, true);
  assert.equal(bad.data.avatar, undefined);
  const huge = game.addPlayer('ضخم', false, 'data:image/jpeg;base64,' + 'A'.repeat(70000));
  assert.equal(huge.ok, true);
  assert.equal(huge.data.avatar, undefined);

  const renamed = game.updateProfile(game.state.hostId, 'قائد جديد', OTHER_AVATAR);
  assert.equal(renamed.ok, true);
  assert.equal(game.state.hostName, 'قائد جديد');
  assert.equal(game.state.players[0].avatar, OTHER_AVATAR);

  const duplicate = game.updateProfile(game.state.hostId, 'ضيف', OTHER_AVATAR);
  assert.equal(duplicate.ok, false);

  const removed = game.updateProfile(game.state.hostId, 'قائد جديد', null);
  assert.equal(removed.ok, true);
  assert.equal(game.state.players[0].avatar, undefined);
});

test('الصورة تظهر في عرض اللاعب وفي viewFor', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia'], { avatar: AVATAR, betTargetId: 'p2' });
  const view = game.viewFor('p1');
  assert.ok(view);
  assert.equal(view.me.avatar, AVATAR);
  assert.deepEqual(view.me.betTarget, { id: 'p2', name: 'لاعب 2' });
  assert.equal(view.players[0].avatar, AVATAR);
});

// ---------------------------------------------------------------- gambler
test('المراهن يفوز فوراً عند إقصاء هدفه بالتصويت وهو حي', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia', 'doctor', 'citizen'], {
    betTargetId: 'p2',
  });
  eliminateByVote(game, 'p2');
  assert.equal(game.state.phase, 'over');
  assert.equal(game.state.winner, 'gambler');
  assert.equal(game.state.players.find((p) => p.id === 'p2').alive, false);
  assert.equal(game.state.players.find((p) => p.id === 'p1').alive, true);
  assert.match(game.state.endReason, /رهان/);
});

test('المراهن لا يفوز إذا كان ميتاً قبل إقصاء هدفه', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia', 'doctor', 'citizen'], {
    betTargetId: 'p2',
    deadGambler: true,
  });
  eliminateByVote(game, 'p2');
  assert.notEqual(game.state.winner, 'gambler');
  assert.equal(game.state.phase, 'vote_result');
});

test('المراهن لا يفوز بدون رهان', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia', 'doctor', 'citizen']);
  eliminateByVote(game, 'p2');
  assert.notEqual(game.state.winner, 'gambler');
  assert.equal(game.state.phase, 'vote_result');
});

test('أولوية المهرج تسبق المراهن عند إقصاء المهرج', () => {
  const game = makeGame(['gambler', 'jester', 'mafia', 'doctor', 'citizen'], {
    betTargetId: 'p2',
  });
  eliminateByVote(game, 'p2');
  assert.equal(game.state.winner, 'jester');
});

test('المراهن يؤجل الرهان ثم يضعه في ليلة لاحقة', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia', 'doctor', 'citizen']);
  game.state.phase = 'night';
  game.state.nightDone = [];
  game.state.nightOrder = [];
  game.state.nightActions = {};

  const postpone = game.submitNightAction('p1', { kind: 'none' });
  assert.equal(postpone.ok, true);
  assert.equal(game.state.players[0].betTargetId, undefined);
  assert.equal(game.state.nightActions.p1.kind, 'none');

  const promptAgain = game.viewFor('p1').prompt;
  assert.equal(promptAgain.kind, 'bet');

  game.state.nightDone = [];
  game.state.nightOrder = [];
  const self = game.submitNightAction('p1', { kind: 'bet', targetId: 'p1' });
  assert.equal(self.ok, false);

  const bet = game.submitNightAction('p1', { kind: 'bet', targetId: 'p2' });
  assert.equal(bet.ok, true);
  assert.equal(game.state.players[0].betTargetId, 'p2');
  assert.equal(game.state.players[0].notes.some((n) => n.kind === 'gambler'), true);

  const locked = game.viewFor('p1').prompt;
  assert.equal(locked.kind, 'none');
  assert.match(locked.title, /محفوظ/);
});

test('المراهن لا يغيّر رهانه بعد تثبيته ولا يملك إجراء آخر', () => {
  const game = makeGame(['gambler', 'citizen', 'mafia', 'doctor', 'citizen'], {
    betTargetId: 'p2',
  });
  game.state.phase = 'night';
  game.state.nightDone = [];
  game.state.nightOrder = [];
  const action = game.effectiveAction(game.state.players[0]);
  assert.equal(action, 'none');
  const attempt = game.submitNightAction('p1', { kind: 'bet', targetId: 'p3' });
  assert.equal(attempt.ok, false);
});

test('فوز المراهن يعمل في وجود الصياد من دون سلسلة انتقام', () => {
  const game = makeGame(['gambler', 'citizen', 'hunter', 'mafia', 'doctor'], {
    betTargetId: 'p2',
  });
  eliminateByVote(game, 'p2');
  assert.equal(game.state.winner, 'gambler');
  assert.equal(game.state.revengeQueue.length, 0);
});

// ---------------------------------------------------------------- run
let passed = 0;
let failed = 0;

for (const { name, fn } of tests) {
  try {
    fn();
    passed += 1;
    console.log('✓ ' + name);
  } catch (error) {
    failed += 1;
    console.error('✗ ' + name);
    console.error('  ' + (error && error.stack ? error.stack.split('\n').slice(0, 4).join('\n  ') : error));
  }
}

try {
  fs.rmSync(TMP, { recursive: true, force: true });
} catch { /* ignore */ }

console.log('');
console.log(`النتيجة: ${passed} نجحت، ${failed} فشلت`);
if (failed > 0) process.exit(1);
