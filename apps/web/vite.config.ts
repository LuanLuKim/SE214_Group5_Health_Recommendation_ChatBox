import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { resolveTermsVersion } from './src/modules/accounts/terms-version.ts';

export default defineConfig(({ mode }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url));
  const env = loadEnv(mode, envDir, '');
  const termsVersion = resolveTermsVersion(env.TERMS_VERSION);

  return {
    envDir,
    define: {
      'import.meta.env.VITE_TERMS_VERSION': JSON.stringify(termsVersion),
    },
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': 'http://127.0.0.1:4000', '/healthz': 'http://127.0.0.1:4000' },
    },
  };
});
