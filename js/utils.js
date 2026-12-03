// Small, reusable helpers for formatting, safety, and profile values.

import { PAGE_ROUTES } from './config.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  "'": '&#39;',
  '"': '&quot;'
};

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, character => HTML_ESCAPE_MAP[character]);
}

// Accept only web URLs before placing user-provided links into the DOM.
export function safeExternalUrl(value = '') {
  try {
    const input = String(value ?? '').trim();
    if (!input) return '';

    const url = new URL(input, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function formatEventDate(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

// Format the database price consistently across event cards and details.
export function formatEventPrice(value) {
  const price = Number(value || 0);
  return price > 0 ? `$${price.toFixed(2)}` : 'Free';
}

export function formatCompactDate(value) {
  const date = new Date(value);
  return {
    day: date.getDate(),
    month: date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
    weekday: date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()
  };
}

// Format a profile creation date for the account overview.
export function formatMemberDate(value) {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    year: 'numeric'
  }).format(date);
}

export function eventLocation(event) {
  return [event.venue, event.address, event.city, event.state]
    .filter(Boolean)
    .join(' \u00b7 ');
}

export function eventSearchText(event) {
  return [
    event.title,
    event.description,
    event.category,
    event.venue,
    event.address,
    event.city
  ].filter(Boolean).join(' ').toLowerCase();
}

export function themeClass(event) {
  return String(event.image_theme || 'sunset')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function isFallbackEvent(eventId) {
  return String(eventId).startsWith('fallback-');
}

export function initialsFor(name = 'WT') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'WT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function firstNameForDisplay(name = 'WTM member') {
  return String(name).trim().split(/\s+/).filter(Boolean)[0] || 'WTM member';
}

export function handleFor(name = 'wtm_member') {
  const handle = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  return handle || 'wtm_member';
}

export function normalizeUsername(value, fallbackName = '') {
  const username = String(value || '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 30);
  return username || handleFor(fallbackName);
}

export function getReturnPath() {
  const requestedPath = new URLSearchParams(window.location.search).get('returnTo');
  return PAGE_ROUTES.has(requestedPath) ? requestedPath : 'index.html';
}

export function getCurrentPagePath() {
  return window.location.pathname.split('/').pop() || 'index.html';
}

export function getProfileName(profile, user) {
  return profile?.display_name
    || user?.user_metadata?.display_name
    || user?.email?.split('@')[0]
    || 'WTM member';
}
