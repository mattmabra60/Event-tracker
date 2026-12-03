// Application bootstrap for auth and event discovery pages.

import { initAuth } from './auth.js';
import { initAdminTools } from './admin.js';
import { initAmbientBackground } from './ambient.js';
import { initEventDetails } from './event-details.js';
import { loadEvents, loadManagedEvents, loadUserData, loadWeather } from './data.js';
import { wireInteractions } from './interactions.js';
import { renderMap } from './map.js';
import {
  renderFeed,
  renderAdminEvents,
  renderProfile,
  renderSaved,
  renderSearch,
  renderWeather,
  renderSharedShell,
  updateNavigation
} from './render.js';
import { appState } from './state.js';

// Load shared data before rendering the page-specific view.
async function initApp() {
  await loadUserData();
  appState.events = appState.pageName === 'admin-events' && appState.currentProfile?.is_admin
    ? await loadManagedEvents()
    : await loadEvents();
  renderSharedShell();
  renderWeather(await loadWeather());
  updateNavigation();
  initAdminTools();
  initEventDetails();
  renderFeed();
  renderSearch();
  renderSaved();
  renderProfile();
  renderAdminEvents();
  renderMap();
  wireInteractions();
}

// Select the correct application entry point for the current document.
export async function bootstrap() {
  initAmbientBackground();

  if (appState.pageName === 'auth') {
    initAuth();
    return;
  }

  try {
    await initApp();
  } catch (error) {
    console.error('Unable to initialize WTM:', error);
  }
}
