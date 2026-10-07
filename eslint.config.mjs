import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/modules/*/domain/**/*.ts', 'src/shared/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@nestjs/*', '*infrastructure*', '*interface*', '*application*', 'mysql2', 'typeorm', '@prisma/*'], message: 'El dominio debe ser independiente del framework y de las capas externas.' }
        ]
      }]
    }
  },
  {
    files: ['src/modules/*/application/**/*.ts', 'src/shared/application/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@nestjs/*', '*infrastructure*', '*interface*', 'mysql2', 'typeorm', '@prisma/*'], message: 'Application depende de puertos y dominio; la composición se realiza en el módulo Nest.' }
        ]
      }]
    }
  }
);
