import type { User } from '@/types';

const pilotEnabledByDefault = true;
const pilotOverride = process.env.EXPO_PUBLIC_PDR_PILOT;
const isPilotMode = pilotOverride === undefined ? pilotEnabledByDefault : pilotOverride === '1';

type PilotUser = Pick<User, 'role' | 'teamName' | 'active' | 'employmentStatus'>;

export function hasPilotRestrictions(user: PilotUser | null, isPreviewing = false): boolean {
  if (!isPilotMode || user?.role === 'admin' || isPreviewing) return false;
  const isFenix = user?.active && user.employmentStatus === 'active' &&
    (user.role === 'seller' || user.role === 'coordinator') &&
    /^f[eé]nix$/i.test(user.teamName?.trim() ?? '');
  return !isFenix;
}

export function landingTab(user: PilotUser, isPreviewing = false) {
  if (user.role === 'audiovisual') return '/(tabs)/news';
  return hasPilotRestrictions(user, isPreviewing) ? '/(tabs)/ranking' : '/(tabs)/home';
}
