export const demoUsers = {
  'atlas-amine': 'Org1MSP',
  'atlas-salma': 'Org1MSP',
  'jadida-youssef': 'Org2MSP',
  'jadida-hiba': 'Org2MSP',
} as const;
export type UserId = keyof typeof demoUsers;
export type MspId = (typeof demoUsers)[UserId];
export function isUserId(value: unknown): value is UserId {
  return typeof value === 'string' && Object.hasOwn(demoUsers, value);
}
export function profile(userId: UserId) {
  const orgId = demoUsers[userId];
  return { userId, orgId, organizationName: orgId === 'Org1MSP' ? 'Atlas Construction' : 'Jadida Bâtiment' };
}
