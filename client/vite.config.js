import { defineConfig } from 'vite'

// Development proxy so that requests to /api are forwarded to the backend
// running on localhost:4000. This avoids the dev server returning index.html
// for unknown API routes and prevents the client from receiving HTML when it
// expects JSON.
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:4000'
    }
  }
})
