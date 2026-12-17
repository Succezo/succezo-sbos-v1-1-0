module.exports = {
  apps: [{
    name: 'succezo-business-os',
    cwd: __dirname,
    script: 'app.cjs',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: 3000 },
  }],
};
