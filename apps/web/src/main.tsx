import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import '@fontsource-variable/inter';
import './modules/knowledge/knowledge.css';
import './modules/knowledge/facilities.css';
import './modules/health/statistics.css';
import './modules/health/profile.css';
import './modules/health/metrics.css';
import './modules/lifestyle/lifestyle.css';
import './modules/safety/rules.css';
import './modules/customer/customer.css';
import './modules/accounts/account-management.css';
import './modules/chat/chat.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import './modules/customer/welcome.css';
import './modules/customer/navigation.css';
