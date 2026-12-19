export const databasePolicy = {
  lockTimeoutMs: 3000,
  statementTimeoutMs: 10000,
  idleTransactionTimeoutMs: 5000,
  transactionTimeoutMs: 15000,
  transactionWaitMs: 10000,
} as const;
