// ESLint 9.x 配置文件 (Flat Config 格式)
import js from '@eslint/js'
import globals from 'globals'
import prettier from 'eslint-plugin-prettier'

export default [
  // 忽略文件和目录
  {
    ignores: [
      '**/dist/**',
      '**/release/**',
      '**/build/**',
      '**/node_modules/**',
      '**/data/**',
      '**/.userData/**',
      '*.config.js',
      '.eslintrc.js',
      '.prettierrc.js',
      'prettier.config.js',
      '.gitignore',
      'eslint.config.js',
      'eslint.config.mjs',
    ],
  },

  // 基础配置
  js.configs.recommended,

  // Node.js 环境配置 (src/**/*.js 和其他非 renderer 目录)
  {
    files: ['src/**/*.js', '!src/renderer/**/*.js'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'no-console': 'off',
    },
  },

  // 浏览器环境配置 (src/renderer/**/*.js)
  {
    files: ['src/renderer/**/*.js'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'script',
      globals: {
        ...globals.browser,
        console: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'no-console': 'off',
      'no-undef': 'error',
    },
  },

  // Prettier 集成
  {
    plugins: {
      prettier,
    },
    rules: {
      ...prettier.configs.recommended.rules,
      'prettier/prettier': [
        'warn',
        {
          printWidth: 100,
          tabWidth: 2,
          useTabs: false,
          semi: false,
          singleQuote: true,
          trailingComma: 'es5',
          bracketSpacing: true,
          arrowParens: 'avoid',
          endOfLine: 'lf',
        },
      ],
    },
  },
]
