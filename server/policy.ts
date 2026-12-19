export const roomPolicy = {
  lifetimeMs: 24 * 60 * 60 * 1000,
  participantGraceMs: 2 * 60 * 1000,
  presenceLeaseMs: 45 * 1000,
  maintenanceIntervalMs: 15 * 1000,
  chatHistoryLimit: 100,
  watchCommandHistoryLimit: 500,
  adapterAttachmentLifetimeMs: 2 * 60 * 1000,
} as const;
