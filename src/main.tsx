import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {CloudSyncBridge} from './components/CloudSyncBridge.tsx';
import {AuthProvider} from './context/AuthContext.tsx';
import './index.css';

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <CloudSyncBridge />
    <App />
  </AuthProvider>
);
