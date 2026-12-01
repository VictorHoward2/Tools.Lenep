module.exports = {
  apps: [
    {
      name: 'lenep',
      cwd: __dirname,
      script: 'src/server/main.ts',
      args: '--serve-web',
      interpreter: 'node',
      interpreter_args: '--env-file-if-exists=.env.production',
      env: {
        NODE_ENV: 'production',
      },
      instances: 1,
      exec_mode: 'fork',
    },
  ],
}
