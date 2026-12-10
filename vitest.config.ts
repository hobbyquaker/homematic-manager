import {defineConfig} from 'vitest/config';

export default defineConfig({
    test: {
        // Every workspace brings its own vitest.config.ts (node, or a real chromium for the
        // components, D-23). `scripts` is not a workspace at all; it has its own config and is listed
        // by name. The device data and its tests moved to homematic-device-config (2026-12-10).
        projects: ['packages/*', 'apps/*', 'scripts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html', 'lcov'],
            reportsDirectory: './coverage',
            include: ['packages/*/src/**/*.{ts,svelte}', 'apps/*/src/**/*.ts'],
            exclude: ['**/*.test.ts', '**/*.d.ts'],
            // D-12: coverage is reported, never enforced - no `thresholds` key here, on purpose.
            // The targets are reviewed by hand: core 100 %, backend 95 %, ui 95 %.
        },
    },
});
