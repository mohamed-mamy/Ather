import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { MotionEffects } from './components/v2/MotionEffects.jsx';
import './styles/index.css';
import './styles/v2.css';
import './styles/motion.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <MotionEffects />
  </StrictMode>
);
