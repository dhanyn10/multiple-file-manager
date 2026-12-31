import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'src/**/*.test.{ts,tsx}',
      'electron/**/*.test.ts',
      'tests/integration/**/*.test.{ts,tsx}',
    ],
    reporters: [
      'default',
      ['vitest-sonar-reporter', {
        outputFile: 'coverage/sonar-report.xml',
        onWritePath: (filePath: string) => filePath.replaceAll('\\', '/'),
      }],
    ],
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: 'coverage',
      include: [
        'src/**/*.{ts,tsx}',
        'electron/main/security.ts',
        'electron/main/trash.ts',
        'electron/main/operations.ts',
        'electron/main/file-operations.ts',
      ],
      exclude: [
        '**/*.test.{ts,tsx}',
        '**/*.d.ts',
        'src/vite-env.d.ts',
        'electron/electron-env.d.ts',
        'src/app/main.tsx',
      ],
    },
  },
});
