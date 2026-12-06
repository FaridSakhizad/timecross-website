import './index.css';

import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';

import { listenForClientErrors, reportClientError } from './analytics';
import App from './App.tsx';
import { preloadPageWidgets } from './components/lazyWidgets';
import { I18nProvider } from './i18n';
import { loadDictionary } from './i18n/dictionaries';
import { getInitialLanguage } from './i18n/initialLanguage';

// A chunk can disappear after a deploy while an old page is still open: reload to get the new
// build instead of breaking. Once per 10 seconds at most, so a missing chunk cannot cause a reload loop.
window.addEventListener('vite:preloadError', (event) => {
  const reloadKey = 'timecross:chunkReloadAt';

  try {
    if (Date.now() - Number(sessionStorage.getItem(reloadKey)) < 10_000) {
      return;
    }

    sessionStorage.setItem(reloadKey, String(Date.now()));
  } catch {
    return;
  }

  event.preventDefault();
  window.location.reload();
});

listenForClientErrors();

/** React's own report of an error it recovered from, sent along with the console's. */
function onRecoverableError(error: unknown) {
  console.error(error);
  reportClientError({ kind: 'recoverable', error });
}

async function start() {
  const rootElement = document.getElementById('root')!;
  const initialLanguage = getInitialLanguage();

  preloadPageWidgets(window.location.pathname);

  try {
    // The server rendered the page in this language: load it first so hydration matches.
    await loadDictionary(initialLanguage);
  } catch (error) {
    console.error(`Failed to load the "${initialLanguage}" translations:`, error);
  }

  const app = (
    <StrictMode>
      <I18nProvider initialLanguage={initialLanguage}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </I18nProvider>
    </StrictMode>
  );

  if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, app, { onRecoverableError });
  } else {
    createRoot(rootElement, { onRecoverableError }).render(app);
  }
}

void start();
