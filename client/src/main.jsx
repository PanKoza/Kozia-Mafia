import { Analytics } from '@vercel/analytics/react';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ToastProvider } from './components/ui.jsx';
import { redactEvent } from './lib/analytics.js';
import { registerSW } from './lib/push.js';
import './fonts.css';
import './index.css';

registerSW();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <App />
      </ToastProvider>
    </BrowserRouter>
    {import.meta.env.PROD && <Analytics beforeSend={redactEvent} />}
  </React.StrictMode>
);
