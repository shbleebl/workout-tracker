import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { requestPersistentStorage } from './lib/storage';
import { watchTheme } from './lib/theme';
import '@fontsource-variable/sora/index.css'; // the lettering, bundled so it works offline
import './schemes.css';
import './styles.css';

// Ask the browser to keep our data even when the iPad runs low on space.
void requestPersistentStorage();

// Light or dark, as chosen in Settings.
watchTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
