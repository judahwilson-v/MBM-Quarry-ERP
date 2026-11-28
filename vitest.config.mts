import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    include: [
      'tests/schema-consistency.test.ts',
      'tests/sync-completeness.test.ts',
      'tests/fleet/*.test.ts',
      'tests/inventory/bootstrap.test.ts',
      'tests/inventory/weighbridge-guards.test.ts',
      'tests/inventory/party-summary.test.ts',
      'tests/inventory/r5-phase3-policies.test.ts',
      'tests/inventory/dpapi-bootstrap.test.ts',
      'tests/inventory/p36-p37-gates.test.ts',
      'tests/inventory/migration-001-to-009.test.ts',
      'tests/restricted-sync/*.test.ts',
      'tests/caller-pin-forwarding/*.test.ts',
      'tests/inline-honesty-retention/*.test.ts',
      'tests/transfer-draft-restore/*.test.ts',
    ],
    globals: true,
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
});
