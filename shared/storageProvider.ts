import type { StorageProvider } from './planSchema.ts';

/** External array via CSI (verified for virt) or third-party SDS — not ODF/LVMS. */
export function isExternalCsiStyleStorage(provider: StorageProvider): boolean {
  return provider === 'verified-csi' || provider === 'external-csi';
}
