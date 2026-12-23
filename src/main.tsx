import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './ui/App';
import {initTelegram} from './lib/telegram';
import './style.css';
import './motion.css';
initTelegram();
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
