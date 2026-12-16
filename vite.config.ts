import { execSync } from 'node:child_process'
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

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  build: {
    rollupOptions: {
      // index.html is the rebuilt shell, shipped since the swap; legacy.html keeps
      // the previous app available at /legacy.html for one release, then goes.
      input: { main: 'index.html', legacy: 'legacy.html' }
    }
  }
})
