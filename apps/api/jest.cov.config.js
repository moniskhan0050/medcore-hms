/**
 * Combined unit + integration coverage (the PRD's coverage-report deliverable).
 * `pnpm --filter api test:cov` → apps/api/coverage/index.html
 */
module.exports = {
  projects: ['<rootDir>/jest.config.js', '<rootDir>/test/jest-int.config.js'],
  collectCoverageFrom: ['<rootDir>/src/**/*.ts', '!<rootDir>/src/**/*.spec.ts', '!<rootDir>/src/main.ts', '!<rootDir>/src/instrument.ts'],
  coverageDirectory: '<rootDir>/coverage',
  coverageReporters: ['html', 'text-summary', 'json-summary'],
  coverageThreshold: { global: { lines: 70, statements: 70 } },
  // Global-only option: the integration project's own testTimeout is ignored under `projects`.
  testTimeout: 120000,
};
