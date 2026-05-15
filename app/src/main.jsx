import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/medievalsharp/400.css';
import '@fontsource/unifrakturmaguntia/400.css';
import App from './App.jsx';
import { installUpdateGuard } from './lib/updateGuard.js';
import './index.css';
import './styles/medieval-theme.css';

// Make sure a freshly-installed build replaces any stale precache the
// previous service worker may be holding. See updateGuard.js for the
// full rationale — short version: standalone --app= windows don't fire
// the focus events vite-plugin-pwa normally listens for, so we trigger
// the update check ourselves and reload once the new SW takes over.
installUpdateGuard();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
