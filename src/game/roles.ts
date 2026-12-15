import type { ActionKind, RoleId, Team } from './types';

import citizenCard from '../assets/cards/citizen.jpg';
import mafiaCard from '../assets/cards/mafia.jpg';
import leaderCard from '../assets/cards/mafia_leader.jpg';
import muteCard from '../assets/cards/mute_mafia.jpg';
import doctorCard from '../assets/cards/doctor.jpg';
import detectiveCard from '../assets/cards/detective.jpg';
import bodyguardCard from '../assets/cards/bodyguard.jpg';
import hunterCard from '../assets/cards/hunter.jpg';
import jesterCard from '../assets/cards/jester.jpg';
import spyCard from '../assets/cards/spy.jpg';
import gamblerCard from '../assets/cards/gambler.jpg';
import elderCard from '../assets/cards/elder.jpg';

export interface RoleDef {
  id: RoleId;
  name: string;
  team: Team | 'neutral';
  action: ActionKind;
  unique: boolean;
  weight: number;
  card: string;
  tagline: string;
  description: string;
  detail: string;
  nightOrder?: number;
}

export const DEFAULT_KILL_ORDER: RoleId[] = ['mafia', 'mafia_leader', 'spy', 'mute_mafia'];

export function sanitizeKillOrder(order: unknown): RoleId[] {
  const allowed = new Set<RoleId>(DEFAULT_KILL_ORDER);
  const result: RoleId[] = [];
  if (Array.isArray(order)) {
    for (const raw of order) {
      const id = raw as RoleId;
      if (allowed.has(id) && !result.includes(id)) result.push(id);
    }
  }
  for (const id of DEFAULT_KILL_ORDER) {
    if (!result.includes(id)) result.push(id);
  }
  return result;
}

export const ROLES: Record<RoleId, RoleDef> = {
  citizen: {
    id: 'citizen',
    name: 'مواطن',
    team: 'town',
    action: 'none',
    unique: false,
    weight: 1,
    card: citizenCard,
    tagline: 'عينٌ ساهرة وصوتٌ حر',
    description: 'لا يملك قدرة ليلية. صوتك في النقاش والتصويت هو سلاحك.',
    detail:
      'المواطن لا يقوم بأي إجراء في الليل. مهمته الاستماع، تحليل كلام اللاعبين، وكشف المافيا بالتصويت نهاراً. يُملأ به العدد المتبقي من اللاعبين تلقائياً.',
  },
  mafia: {
    id: 'mafia',
    name: 'مافيا',
    team: 'mafia',
    action: 'kill',
    unique: false,
    weight: 1,
    card: mafiaCard,
    tagline: 'الظل الذي يضرب في الصمت',
    description: 'تتولى قرار الاغتيال كل ليلة. إن غابت ينتقل القرار للعراب ثم الجاسوس ثم مافيا التسكيت.',
    detail:
      'كل ليلة تتولى المافيا العادية قرار اغتيال لاعب من المدينة. إذا كنتم أكثر من مافيا عادية، يُعتمد الهدف الذي يحظى بأغلبية أصواتكم، وعند التعادل يُحسب الأسرع إرسالاً. إذا لم تبقَ مافيا عادية حيّة، ينتقل قرار القتل إلى العراب، ثم الجاسوس، ثم مافيا التسكيت. تتعرف على teammates فور بدء اللعبة.',
    nightOrder: 1,
  },
  mafia_leader: {
    id: 'mafia_leader',
    name: 'العراب',
    team: 'mafia',
    action: 'kill',
    unique: true,
    weight: 1,
    card: leaderCard,
    tagline: 'الكلمة الأخيرة في غرفة الظلام',
    description: 'زعيم المافيا. يتولى قرار الاغتيال حسب نمط القتل، ويظهر بريئاً للمحقق.',
    detail:
      'العراب هو قائد المافيا، لكن قرار القتل يختلف حسب نمط الغرفة. في «العراب أولاً» يقتل وحده، وفي «تسلسل القيادة» يقتل عندما يصبح الأول في الترتيب، وفي «أغلبية الأدوار» تصوّت المافيا كلها. يظهر "ليس من المافيا" عند تحقيق المحقق فيه. لا يمكن تكرار دور العراب.',
    nightOrder: 1,
  },
  mute_mafia: {
    id: 'mute_mafia',
    name: 'مافيا التسكيت',
    team: 'mafia',
    action: 'mute',
    unique: true,
    weight: 1,
    card: muteCard,
    tagline: 'لا صوت بعد اليوم',
    description: 'يسكّت لاعباً طوال نهار اليوم التالي. وإن وصل إليه تسلسل القتل، يحتفظ بالتسكيت ويقرر الاغتيال منفصلاً.',
    detail:
      'كل ليلة يختار مافيا التسكيت لاعباً. في النهار التالي فقط، يُمنع ذلك اللاعب من الكلام في النقاش ومن الكتابة في الدردشة، ويظهر للجميع أنه مُسكَّت. يعود قادراً على الكلام مع حلول الليل. لا يمكنه تسكيت نفسه. إذا كانت المافيا العادية والعراب والجاسوس خارج اللعبة، ينتقل إليه قرار الاغتيال في تلك الليلة مع احتفاظه بقدرة التسكيت.',
    nightOrder: 2,
  },
  doctor: {
    id: 'doctor',
    name: 'الدكتور',
    team: 'town',
    action: 'protect',
    unique: true,
    weight: 1,
    card: doctorCard,
    tagline: 'دواءٌ في زمن الطاعون',
    description: 'يحمي لاعباً من الاغتيال كل ليلة. لا يكرر نفس الهدف ليلتين متتاليتين.',
    detail:
      'كل ليلة يختار الدكتور لاعباً لحمايته من اغتيال المافيا. يمكنه حماية نفسه، لكن لا يمكنه حماية نفس اللاعب في ليلتين متتاليتين. إذا هاجمت المافيا لاعباً محمياً، تُلغى الجريمة ويُعلن أن الليلة كانت هادئة.',
    nightOrder: 3,
  },
  detective: {
    id: 'detective',
    name: 'المحقق',
    team: 'town',
    action: 'investigate',
    unique: true,
    weight: 1,
    card: detectiveCard,
    tagline: 'الحقيقة تحت العدسة',
    description: 'يحقق في لاعب كل ليلة ويعرف إن كان من المافيا. العراب يظهر بريئاً.',
    detail:
      'كل ليلة يختار المحقق لاعباً ويعرف نتيجته: "من المافيا" أو "ليس من المافيا". العراب يظهر بريئاً. النتيجة سرية وتظهر في دفتر ملاحظاتك الخاص فقط.',
    nightOrder: 4,
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'الحارس',
    team: 'town',
    action: 'bodyguard',
    unique: true,
    weight: 1,
    card: bodyguardCard,
    tagline: 'درعٌ بشري في وجه الرصاص',
    description: 'يحمي لاعباً؛ إذا هوجم المحمي يموت الحارس بدلاً منه.',
    detail:
      'كل ليلة يقف الحارس أمام منزل لاعب. إذا اختارت المافيا اغتيال ذلك اللاعب، يموت الحارس بدلاً منه. لا يمكنه حماية نفسه، ولا تكرار نفس الهدف ليلتين متتاليتين.',
    nightOrder: 3,
  },
  hunter: {
    id: 'hunter',
    name: 'الصياد',
    team: 'town',
    action: 'none',
    unique: true,
    weight: 1,
    card: hunterCard,
    tagline: 'آخر رصاصة قبل الرحيل',
    description: 'إذا مات — ليلاً أو بالتصويت — يختار لاعباً ليصطاده قبل أن يخرج.',
    detail:
      'الصياد لا يملك إجراءً ليلياً، لكنه ينتقم عند موته: يختار لاعباً حياً ليموت معه. تنطبق القدرة سواء قُتل ليلاً أو أُقصي بالتصويت.',
  },
  jester: {
    id: 'jester',
    name: 'المهرج',
    team: 'neutral',
    action: 'none',
    unique: true,
    weight: 1,
    card: jesterCard,
    tagline: 'الفوضى هي اللعبة',
    description: 'يفوز فوراً إذا أُقصي بالتصويت نهاراً. موته ليلاً لا يحقّق فوزه.',
    detail:
      'المهرج يلعب لنفسه. هدفه أن يصوّت الجميع لإقصائه، وعندها يفوز فوراً وتنتهي اللعبة. إذا قُتل ليلاً فلا يفوز. يمكنه التصويت والتحدث كأي لاعب، لكنه ليس ضمن المافيا ولا المدينة.',
  },
  spy: {
    id: 'spy',
    name: 'الجاسوس',
    team: 'mafia',
    action: 'watch',
    unique: true,
    weight: 1,
    card: spyCard,
    tagline: 'من زار بيتك الليلة؟',
    description: 'جاسوس المافيا. يراقب لاعباً كل ليلة، وإن وصل إليه تسلسل القتل يحتفظ بالمراقبة ويقرر الاغتيال منفصلاً.',
    detail:
      'الجاسوس عضو في المافيا لكنه يعمل في الظل: كل ليلة يختار لاعباً يراقبه، وفي الصباح يعرف أسماء كل من زار ذلك اللاعب أثناء الليل. النتيجة سرية في دفتر ملاحظاتك، ويمكنك مشاركتها مع فريق المافيا. المحقق سيعرف أنك من المافيا. إذا لم تبقَ مافيا عادية ولا عراب، ينتقل إليك قرار الاغتيال في تلك الليلة مع احتفاظك بالمراقبة.',
    nightOrder: 5,
  },
  gambler: {
    id: 'gambler',
    name: 'المراهن',
    team: 'neutral',
    action: 'bet',
    unique: true,
    weight: 1,
    card: gamblerCard,
    tagline: 'رهانٌ واحد.. ومدينةٌ على المحك',
    description: 'محايد يراهن سراً على لاعب. إذا أُقصي هذا اللاعب بالتصويت وأنت حي، تفوز فوراً.',
    detail:
      'المراهن يلعب لنفسه. في أي ليلة يمكنه أن يختار لاعباً ويراهن عليه سراً، أو يؤجل الرهان. إذا أُقصي هدف الرهان بتصويت المدينة بينما المراهن حي، يفوز فوراً وتنتهي اللعبة. إذا مات المراهن قبل إقصاء هدفه، أو انتهت اللعبة دون إقصاء الهدف بالتصويت، أو انتهت دون أن يضع رهاناً، فلا يفوز. لا يملك أي قدرة ليلية أخرى، ورهانه لا يُكشف لأحد.',
    nightOrder: 5,
  },
  elder: {
    id: 'elder',
    name: 'شيخ الصالحين',
    team: 'town',
    action: 'none',
    unique: true,
    weight: 1,
    card: elderCard,
    tagline: 'صوتٌ يزن ثلاثة بعد الكشف',
    description: 'يبدأ بصوت واحد. إذا كشف دوره علناً في النهار أصبح صوته ثلاثة أصوات.',
    detail:
      'شيخ الصالحين لا يملك قدرة ليلية. يبدأ تصويته بصوت واحد، ويمكنه خلال النقاش أو التصويت الكشف عن دوره علناً ليصبح صوته 3 أصوات. الكشف نهائي ولا يمكن التراجع عنه، ويظهر للجميع. إذا أُقصي أو قُتل يختفي هذا الوزن.',
  },
};

export const ROLE_LIST: RoleDef[] = [
  ROLES.mafia_leader,
  ROLES.mafia,
  ROLES.mute_mafia,
  ROLES.doctor,
  ROLES.detective,
  ROLES.bodyguard,
  ROLES.hunter,
  ROLES.spy,
  ROLES.gambler,
  ROLES.elder,
  ROLES.jester,
  ROLES.citizen,
];

export const MAFIA_ROLES: RoleId[] = ['mafia', 'mafia_leader', 'mute_mafia', 'spy'];
export const CONFIG_ROLES: RoleDef[] = ROLE_LIST.filter((r) => r.id !== 'citizen');
export const TOWN_ROLES: RoleDef[] = CONFIG_ROLES.filter((r) => r.team === 'town');
export const MAFIA_CONFIG_ROLES: RoleDef[] = DEFAULT_KILL_ORDER.map((id) => ROLES[id]);
export const NEUTRAL_ROLES: RoleDef[] = CONFIG_ROLES.filter((r) => r.team === 'neutral');

export function isMafiaRole(role: RoleId | null | undefined): boolean {
  return !!role && (MAFIA_ROLES as string[]).includes(role);
}

export function roleName(role: RoleId | null | undefined): string {
  return role ? ROLES[role].name : '—';
}

export function teamLabel(team: Team | 'neutral' | undefined): string {
  if (team === 'mafia') return 'المافيا';
  if (team === 'town') return 'المدينة';
  if (team === 'neutral') return 'محايد';
  return '—';
}

export function emptyRoleCounts(): Record<RoleId, number> {
  return {
    citizen: 0,
    mafia: 1,
    mafia_leader: 0,
    mute_mafia: 0,
    doctor: 1,
    detective: 1,
    bodyguard: 0,
    hunter: 0,
    jester: 0,
    spy: 0,
    gambler: 0,
    elder: 0,
  };
}
