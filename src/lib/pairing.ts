import type { ChildProfile } from '../types';
import { api } from './apiClient';

export async function attachServerPairingCode(
  child: ChildProfile,
  ownerId?: string
): Promise<Partial<ChildProfile>> {
  const registration = await api.registerChild({
    childId: child.id,
    name: child.name,
    ownerId,
    deviceName: child.deviceName,
    deviceModel: child.deviceModel,
    osVersion: child.osVersion,
    dailyLimitMinutes: child.dailyLimitMinutes,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  return {
    pairingCode: registration.pairingCode,
    pairingCodeExpiresAt: registration.expiresAt,
    pairingStatus: 'registered',
    pairingWarning: undefined,
  };
}
