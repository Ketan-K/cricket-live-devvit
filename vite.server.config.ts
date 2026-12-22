import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cricApiKey = env.CRICAPI_KEY || process.env.CRICAPI_KEY || '';
  const cricApiBaseUrl =
    env.CRICAPI_BASE_URL || process.env.CRICAPI_BASE_URL || 'https://api.cricapi.com/v1';

  return {
    define: {
      'process.env.CRICAPI_KEY': JSON.stringify(cricApiKey),
      'process.env.CRICAPI_BASE_URL': JSON.stringify(cricApiBaseUrl),
    },
    ssr: {
      noExternal: true,
    },
    build: {
      ssr: 'src/server/index.ts',
      outDir: 'dist/server',
      emptyOutDir: true,
      target: 'node22',
      sourcemap: true,
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: 'index.cjs',
        },
      },
    },
  };
});
