import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Create } from './components/Create';
import { listenForButtonTaps } from './lib/sound';

listenForButtonTaps();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Create />
    </StrictMode>
  );
}
