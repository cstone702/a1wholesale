import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

// Simple in-memory storage fallback for local dev
// On Vercel/Claude.ai this is replaced by the real persistent storage
if (typeof window !== 'undefined' && !window.storage) {
  const _store = {};
  window.storage = {
    async get(key) {
      const val = localStorage.getItem(key);
      return val ? { key, value: val } : null;
    },
    async set(key, value) {
      localStorage.setItem(key, value);
      return { key, value };
    },
    async delete(key) {
      localStorage.removeItem(key);
      return { key, deleted: true };
    },
    async list(prefix) {
      const keys = Object.keys(localStorage).filter(k => !prefix || k.startsWith(prefix));
      return { keys };
    }
  };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
