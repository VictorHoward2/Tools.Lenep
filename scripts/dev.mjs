import { spawn } from 'node:child_process'

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const children = ['dev:api', 'dev:web'].map(script =>
  spawn(npm, ['run', script], { stdio: 'inherit' }),
)

function stop(code) {
  for (const child of children) child.kill()
  process.exitCode = code
}

for (const child of children) child.on('exit', code => stop(code ?? 0))
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
