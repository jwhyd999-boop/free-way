import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// stamped into the bundle so the app can tell which build it is running
function buildId(): string {
  try {
    const rev = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() ? '+'
      : ''
    return rev + dirty
  } catch {
    return 'nogit'
  }
}

// the one place the version lives is android/app/build.gradle; the app reads it from there
function appVersion(): string {
  const gradle = readFileSync(new URL('./android/app/build.gradle', import.meta.url), 'utf8')
  const m = gradle.match(/versionName\s+"([^"]+)"/)
  if (!m) throw new Error('versionName not found in android/app/build.gradle')
  return m[1]
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD_ID__: JSON.stringify(buildId()), __APP_VERSION__: JSON.stringify(appVersion()) },
  build: {
    rollupOptions: {
      // index.html is the rebuilt shell, shipped since the swap; legacy.html keeps
      // the previous app available at /legacy.html for one release, then goes.
      input: { main: 'index.html', legacy: 'legacy.html' }
    }
  }
})
