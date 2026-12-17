import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';
import { registerOfflineServiceWorker } from './utils/offlineCacheStrategy';

registerOfflineServiceWorker();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary variant="root">
    <App />
  </AppErrorBoundary>
);
