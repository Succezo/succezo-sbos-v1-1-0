import crypto from 'crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const HMR_HEALTH_ENDPOINT = '/__vite_hmr_health';

/**
 * Ensures Vite 8's `/@vite/client` WebSocket transport is resilient behind
 * proxies and never emits unhandled `Error: WebSocket closed without opened.`
 * promise rejections:
 * - Exposes `/__vite_hmr_health` returning the active `webSocketToken` and
 *   server `bootId` so clients can actively re-authenticate after a proxy
 *   force-close or server restart instead of retrying with a stale token.
 * - Responds to `vite:hmr:ping` messages with `vite:hmr:pong` heartbeats.
 * - When HMR is disabled (Cloud Run / AI Studio / DISABLE_HMR=true), skips
 *   the dead WebSocket connection while preserving CSS style injection (`updateStyle`).
 * - When HMR is enabled, runs an active ping-pong health check, intercepts
 *   proxy force-closes (`vite:ws:disconnect`), actively re-authenticates
 *   `wsToken` via `/__vite_hmr_health`, and reconnects with jittered
 *   exponential backoff.
 */
function resilientViteHmrClientPlugin(disableHmr: boolean): Plugin {
  const bootId = crypto.randomBytes(6).toString('hex');
  const targetCall = 'transport.connect(createHMRHandler(handleMessage));';
  const connectingPromisePattern =
    /connectingPromise\s*=\s*maybePromise;\s*await\s+connectingPromise;\s*connectingPromise\s*=\s*void 0;/;

  const replacement = disableHmr
    ? '/* [vite-hmr-guard] HMR WebSocket disabled in this environment; CSS style injection remains active. */'
    : `(() => {
  const HEALTH_ENDPOINT = ${JSON.stringify(HMR_HEALTH_ENDPOINT)};
  const PING_INTERVAL_MS = 15000;
  const PONG_TIMEOUT_MS = 4000;
  const MAX_MISSED_PONGS = 2;
  const MAX_REAUTH_ATTEMPTS = 10;

  let attempt = 0;
  let missedPongs = 0;
  let pingSeq = 0;
  let pendingPongNonce = null;
  let isSocketHealthy = false;
  let isReauthenticating = false;
  let activeBootId = null;
  let pingIntervalId = null;
  let pongTimeoutId = null;
  let retryTimeoutId = null;

  const clearTimers = () => {
    if (pingIntervalId !== null) {
      clearInterval(pingIntervalId);
      pingIntervalId = null;
    }
    if (pongTimeoutId !== null) {
      clearTimeout(pongTimeoutId);
      pongTimeoutId = null;
    }
    pendingPongNonce = null;
  };

  const stopAllTimers = () => {
    clearTimers();
    if (retryTimeoutId !== null) {
      clearTimeout(retryTimeoutId);
      retryTimeoutId = null;
    }
  };

  const scheduleReconnect = (reason) => {
    if (willUnload || attempt >= MAX_REAUTH_ATTEMPTS) return;
    if (retryTimeoutId !== null) {
      clearTimeout(retryTimeoutId);
      retryTimeoutId = null;
    }
    attempt += 1;
    const baseDelay = Math.min(30000, 1000 * Math.pow(2, attempt - 1));
    const jitter = Math.floor(Math.random() * 400);
    retryTimeoutId = setTimeout(() => {
      retryTimeoutId = null;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      void reauthenticateHmrSocket(reason);
    }, baseDelay + jitter);
  };

  const sendHealthPing = () => {
    if (willUnload || !isSocketHealthy || isReauthenticating) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (pendingPongNonce !== null) return;

    pingSeq += 1;
    const nonce = 'hmr-' + Date.now().toString(36) + '-' + pingSeq;
    pendingPongNonce = nonce;

    pongTimeoutId = setTimeout(() => {
      pongTimeoutId = null;
      if (pendingPongNonce !== nonce) return;
      pendingPongNonce = null;
      missedPongs += 1;
      if (missedPongs >= MAX_MISSED_PONGS) {
        isSocketHealthy = false;
        clearTimers();
        void reauthenticateHmrSocket('pong-timeout');
      }
    }, PONG_TIMEOUT_MS);

    Promise.resolve()
      .then(() =>
        transport.send({
          type: 'custom',
          event: 'vite:hmr:ping',
          data: { nonce, ts: Date.now() },
        })
      )
      .catch(() => {
        if (pongTimeoutId !== null) {
          clearTimeout(pongTimeoutId);
          pongTimeoutId = null;
        }
        pendingPongNonce = null;
        missedPongs += 1;
        if (missedPongs >= MAX_MISSED_PONGS) {
          isSocketHealthy = false;
          clearTimers();
          void reauthenticateHmrSocket('ping-send-failed');
        }
      });
  };

  const startPingPongHealthCheck = () => {
    clearTimers();
    missedPongs = 0;
    pingIntervalId = setInterval(sendHealthPing, PING_INTERVAL_MS);
  };

  const resilientHandleMessage = async (payload) => {
    if (payload && payload.type === 'custom') {
      if (payload.event === 'vite:hmr:pong') {
        const data = payload.data || {};
        if (!pendingPongNonce || !data.nonce || data.nonce === pendingPongNonce) {
          if (pongTimeoutId !== null) {
            clearTimeout(pongTimeoutId);
            pongTimeoutId = null;
          }
          pendingPongNonce = null;
          missedPongs = 0;
          if (data.bootId) {
            activeBootId = data.bootId;
          }
        }
        return;
      }

      if (payload.event === 'vite:ws:connect') {
        isSocketHealthy = true;
        attempt = 0;
        missedPongs = 0;
        startPingPongHealthCheck();
        return handleMessage(payload);
      }

      if (payload.event === 'vite:ws:disconnect') {
        isSocketHealthy = false;
        clearTimers();
        await hmrClient.notifyListeners(payload.event, payload.data);
        if (!willUnload) {
          void reauthenticateHmrSocket('proxy-close');
        }
        return;
      }
    }

    return handleMessage(payload);
  };

  const wrappedHmrHandler = createHMRHandler(resilientHandleMessage);

  const reauthenticateHmrSocket = async (reason) => {
    if (willUnload || isReauthenticating) return;
    isReauthenticating = true;
    clearTimers();

    try {
      await Promise.resolve()
        .then(() => transport.disconnect())
        .catch(() => {});

      const healthUrl =
        HEALTH_ENDPOINT + '?reason=' + encodeURIComponent(reason || 'reconnect') + '&t=' + Date.now();
      const response = await fetch(healthUrl, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error('HMR health check failed with status ' + response.status);
      }

      const health = await response.json();
      if (!health || health.ok !== true) {
        throw new Error('Invalid HMR health check payload');
      }
      if (health.hmrEnabled === false) {
        stopAllTimers();
        return;
      }
      if (typeof health.wsToken === 'string' && health.wsToken.length > 0) {
        wsToken = health.wsToken;
      }
      if (health.bootId) {
        activeBootId = health.bootId;
      }

      await transport.connect(wrappedHmrHandler);
      isSocketHealthy = true;
      attempt = 0;
      missedPongs = 0;
      startPingPongHealthCheck();
    } catch {
      isSocketHealthy = false;
      scheduleReconnect(reason || 'reauth-retry');
    } finally {
      isReauthenticating = false;
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (willUnload) return;
      if (isSocketHealthy) {
        sendHealthPing();
      } else {
        attempt = 0;
        void reauthenticateHmrSocket('network-online');
      }
    });
    window.addEventListener('beforeunload', stopAllTimers);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (willUnload || document.visibilityState !== 'visible') return;
      if (isSocketHealthy) {
        sendHealthPing();
      } else {
        attempt = 0;
        void reauthenticateHmrSocket('tab-visible');
      }
    });
  }

  Promise.resolve()
    .then(() => transport.connect(wrappedHmrHandler))
    .then(() => {
      isSocketHealthy = true;
      attempt = 0;
      startPingPongHealthCheck();
    })
    .catch(() => {
      isSocketHealthy = false;
      scheduleReconnect('initial-connect-failed');
    });
})();`;

  return {
    name: 'resilient-vite-hmr-client',
    apply: 'serve',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url || '').split('?')[0];
        if (reqPath !== HMR_HEALTH_ENDPOINT) {
          next();
          return;
        }
        const wsToken =
          !disableHmr &&
          typeof (server.config as {webSocketToken?: string}).webSocketToken === 'string'
            ? (server.config as {webSocketToken?: string}).webSocketToken
            : null;
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.end(
          JSON.stringify({
            ok: true,
            hmrEnabled: !disableHmr,
            wsToken,
            bootId,
            serverTime: Date.now(),
          })
        );
      });

      if (!disableHmr && server.ws && typeof server.ws.on === 'function') {
        server.ws.on(
          'vite:hmr:ping',
          (payload: {nonce?: string; ts?: number} | undefined, client) => {
            client.send('vite:hmr:pong', {
              nonce: payload?.nonce ?? null,
              clientTs: payload?.ts ?? null,
              serverTime: Date.now(),
              bootId,
            });
          }
        );
      }
    },
    transform(code, id) {
      if (
        (id.includes('/vite/dist/client/client.mjs') || id.includes('@vite/client')) &&
        code.includes(targetCall)
      ) {
        let transformed = code.replace(/\bconst\s+wsToken\s*=/, 'let wsToken =');
        if (connectingPromisePattern.test(transformed)) {
          transformed = transformed.replace(
            connectingPromisePattern,
            'connectingPromise = maybePromise; try { await connectingPromise; } finally { connectingPromise = void 0; }'
          );
        }
        transformed = transformed.replace(targetCall, replacement);
        return {
          code: transformed,
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig(() => {
  const disableHmr =
    process.env.DISABLE_HMR === 'true' ||
    (Boolean(process.env.K_SERVICE) && process.env.ENABLE_HMR !== 'true');

  return {
    plugins: [react(), tailwindcss(), resilientViteHmrClientPlugin(disableHmr)],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
            if (id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('recharts') || id.includes('/d3-')) return 'vendor-charts';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('lucide-react')) return 'vendor-icons';
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR & dev WebSocket are disabled in AI Studio / Cloud Run where standalone HMR sockets are not exposed.
      hmr: !disableHmr,
      ws: disableHmr ? (false as const) : undefined,
      watch: disableHmr ? null : {},
    },
  };
});
