process.env.NODE_ENV ||= 'production';
import('./dist-server/server.mjs').catch((error) => {
  console.error('Application startup failed:', error);
  process.exitCode = 1;
});
