// Mock service tests: start the app in memory and call it over HTTP with supertest.
const swcConfig = require('./.swcrc.jest.json');

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.spec.ts', '<rootDir>/test/**/*.spec.ts'],
  transform: { '^.+\\.ts$': ['@swc/jest', swcConfig] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  // Let TypeScript-style './file.js' import paths resolve to the .ts source files.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
