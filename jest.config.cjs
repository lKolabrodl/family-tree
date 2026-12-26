/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  testMatch: ['<rootDir>/tests/components/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/tests/components/setup.ts'],
  collectCoverageFrom: ['src/components/**/*.tsx'],
  coverageProvider: 'v8',
  restoreMocks: true,
  clearMocks: true,
  maxWorkers: 4,
  moduleNameMapper: {
    '\\.(scss|svg)$': '<rootDir>/tests/components/asset.cjs',
  },
  transform: {
    '^.+\\.[jt]sx?$': ['@swc/jest', {
      jsc: {parser: {syntax: 'typescript', tsx: true}, transform: {react: {runtime: 'automatic'}}},
    }],
  },
  // react-markdown и его зависимости поставляются в формате ESM.
  transformIgnorePatterns: [],
};
