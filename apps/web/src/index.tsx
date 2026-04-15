import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import '@douyinfe/semi-ui/lib/es/_base/base.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
