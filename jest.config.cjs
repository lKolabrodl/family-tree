/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  testMatch: ['<rootDir>/src/**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  collectCoverageFrom: ['src/App.tsx', 'src/components/**/*.tsx', '!src/components/**/*.test.tsx'],
  coverageProvider: 'v8',
  restoreMocks: true,
  clearMocks: true,
  maxWorkers: 4,
  moduleNameMapper: {
    '\\.(scss|css|svg|geojson\\?url)$': '<rootDir>/jest.asset.cjs',
  },
  transform: {
    '^.+\\.[jt]sx?$': ['@swc/jest', {
      jsc: {parser: {syntax: 'typescript', tsx: true}, transform: {react: {runtime: 'automatic'}}},
    }],
  },
  // react-markdown и его зависимости поставляются в формате ESM.
  transformIgnorePatterns: [],
};
