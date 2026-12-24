import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Site verification for AdSense: a <meta> tag and /ads.txt, both generated from ADSENSE_CLIENT.
const adsense = (client) => ({
  name: 'adsense',
  transformIndexHtml: () => (client ? [{ tag: 'meta', attrs: { name: 'google-adsense-account', content: client }, injectTo: 'head' }] : []),
  generateBundle() {
    if (client) this.emitFile({ type: 'asset', fileName: 'ads.txt', source: `google.com, ${client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n` });
  },
});

export default defineConfig(({ mode }) => {
  // Reads .env files AND process.env (Vercel build env). Only SERVER_URL is exposed to the client.
  const env = loadEnv(mode, process.cwd(), '');
  const serverUrl = env.SERVER_URL || env.VITE_SERVER_URL || '';
  const adsenseClient = (env.ADSENSE_CLIENT || '').trim();
  if (adsenseClient && !/^ca-pub-\d{16}$/.test(adsenseClient)) throw new Error('ADSENSE_CLIENT musi mieć postać ca-pub- i 16 cyfr');
  const privacyAdmin = (env.PRIVACY_ADMIN || 'WebGoat Jakub Kuzakowski').trim();
  const privacyEmail = (env.PRIVACY_EMAIL || 'jakub.kuzakowski@gmail.com').trim();
  return {
    plugins: [react(), adsense(adsenseClient)],
    server: { port: 5173 },
    define: {
      __SERVER_URL__: JSON.stringify(serverUrl),
      __ADSENSE_CLIENT__: JSON.stringify(adsenseClient),
      __PRIVACY_ADMIN__: JSON.stringify(privacyAdmin),
      __PRIVACY_EMAIL__: JSON.stringify(privacyEmail),
      __ADS_TEST__: JSON.stringify(env.ADS_TEST === 'on'),
    },
  };
});
