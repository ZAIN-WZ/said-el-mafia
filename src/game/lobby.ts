import type { GameView, RoleId } from './types';
import { ROLES, ROLE_LIST } from './roles';

export function specialTotal(counts: Record<RoleId, number>): number {
  return ROLE_LIST.reduce((sum, def) => {
    if (def.id === 'citizen') return sum;
    return sum + (counts[def.id] || 0);
  }, 0);
}

export function mafiaTotal(counts: Record<RoleId, number>): number {
  return ROLE_LIST.reduce((sum, def) => {
    return def.team === 'mafia' ? sum + (counts[def.id] || 0) : sum;
  }, 0);
}

export function citizenTotal(playerCount: number, counts: Record<RoleId, number>): number {
  return Math.max(0, playerCount - specialTotal(counts));
}

export function townTotal(playerCount: number, counts: Record<RoleId, number>): number {
  const specialTown = ROLE_LIST.reduce((sum, def) => {
    if (def.id === 'citizen') return sum;
    return def.team === 'town' ? sum + (counts[def.id] || 0) : sum;
  }, 0);
  return specialTown + citizenTotal(playerCount, counts);
}

export function startProblem(view: GameView): string | null {
  const count = view.players.length;
  if (count < 5) return 'تحتاج 5 لاعبين على الأقل.';
  if (count > 15) return 'الحد الأقصى 15 لاعباً.';
  const mafia = mafiaTotal(view.roleCounts);
  if (mafia < 1) return 'أضف مافيا واحدة على الأقل.';
  if (mafia >= count) return 'لا يمكن أن تكون كل الأدوار مافيا.';
  if (specialTotal(view.roleCounts) > count) return 'الأدوار المختارة أكثر من عدد اللاعبين.';
  return null;
}

export function teamCounts(view: GameView): { mafia: number; town: number; neutral: number; citizens: number } {
  let mafia = 0;
  let town = 0;
  let neutral = 0;
  for (const def of ROLE_LIST) {
    if (def.id === 'citizen') continue;
    const n = view.roleCounts[def.id] || 0;
    if (def.team === 'mafia') mafia += n;
    else if (def.team === 'town') town += n;
    else neutral += n;
  }
  return { mafia, town, neutral, citizens: citizenTotal(view.players.length, view.roleCounts) };
}

export function roleSummary(view: GameView): { role: RoleId; count: number; name: string }[] {
  return ROLE_LIST
    .filter((def) => def.id !== 'citizen' && (view.roleCounts[def.id] || 0) > 0)
    .map((def) => ({ role: def.id, count: view.roleCounts[def.id] || 0, name: ROLES[def.id].name }));
}
