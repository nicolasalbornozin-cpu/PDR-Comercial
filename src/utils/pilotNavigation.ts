import type { User } from '@/types';

const pilotEnabledByDefault = true;
const pilotOverride = process.env.EXPO_PUBLIC_PDR_PILOT;
const isPilotMode = pilotOverride === undefined ? pilotEnabledByDefault : pilotOverride === '1';

type PilotUser = Pick<User, 'role' | 'teamName' | 'active' | 'employmentStatus'>;
const unlockedRoles = new Set<User['role']>(['sales_manager', 'commercial_manager', 'sales_director', 'audiovisual']);

export function hasPilotRestrictions(user: PilotUser | null, isPreviewing = false): boolean {
  if (!isPilotMode || user?.role === 'admin' || isPreviewing) return false;
  if (!user?.active || user.employmentStatus !== 'active') return true;
  if (unlockedRoles.has(user.role)) return false;
  return !/^f[eé]nix$/i.test(user.teamName?.trim() ?? '');
}

export function landingTab(user: PilotUser, isPreviewing = false) {
  if (user.role === 'audiovisual') return '/(tabs)/news';
  return hasPilotRestrictions(user, isPreviewing) ? '/(tabs)/ranking' : '/(tabs)/home';
}
