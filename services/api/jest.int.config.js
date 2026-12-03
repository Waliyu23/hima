// Integration tests: run against a real PostgreSQL database (DATABASE_URL) with all
// migrations applied. Files named *.int-spec.ts in test/.
const swcConfig = require('./.swcrc.jest.json');

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/test/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': ['@swc/jest', swcConfig] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  // Let TypeScript-style './file.js' import paths resolve to the .ts source files.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  setupFiles: ['<rootDir>/test/load-env.ts'],
  testTimeout: 30000,
};
