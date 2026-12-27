import parser from '@babel/eslint-parser';

export default [
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {parserOpts: {plugins: ['typescript', 'jsx']}},
      },
    },
    rules: {
      'no-restricted-syntax': ['error', {
        selector: ':matches(TSInterfaceDeclaration, TSTypeAliasDeclaration):not([id.name=/^I[A-Z]/])',
        message: 'Начните имя интерфейса или типа с I и заглавной буквы, например IPerson.',
      }],
    },
  },
];
