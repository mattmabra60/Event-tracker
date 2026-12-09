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

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatTimeValue(value) {
  if (!value) return '';
  const [hours, minutes] = String(value).split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return '';
  const date = new Date(2000, 0, 1, hours, minutes);
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

function formatTimeRange(event) {
  const open = formatTimeValue(event.open_time);
  const close = formatTimeValue(event.close_time);
  if (open && close) return `${open}\u2013${close}`;
  return open || close || '';
}

function formatWeekdays(days = []) {
  const names = days
    .map(Number)
    .filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
    .sort((first, second) => first - second)
    .map(day => WEEKDAY_NAMES[day]);
  if (!names.length) return '';
  if (names.length === 1) return names[0];
  return names.length === 2
    ? `${names[0]} and ${names[1]}`
    : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

function formatDateOnly(value) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(date);
}

// Describe one-time, ongoing, and recurring schedules consistently across the UI.
export function formatEventSchedule(event) {
  const scheduleType = event.schedule_type || 'one_time';
  if (scheduleType === 'ongoing') {
    const days = formatWeekdays(event.recurrence_days);
    const hours = formatTimeRange(event);
    const window = [event.availability_start && formatDateOnly(event.availability_start), event.availability_end && formatDateOnly(event.availability_end)]
      .filter(Boolean)
      .join(' \u2013 ');
    return [days && `Open ${days}`, hours, window && `through ${window}`]
      .filter(Boolean)
      .join(' \u00b7 ') || 'Open during posted hours';
  }

  if (scheduleType === 'recurring') {
    const frequency = event.recurrence_frequency || 'week';
    let recurrence = `Every ${frequency}`;
    if (frequency === 'week') recurrence = `Every week${formatWeekdays(event.recurrence_days) ? ` \u00b7 ${formatWeekdays(event.recurrence_days)}` : ''}`;
    if (frequency === 'month' && event.recurrence_day_of_month) recurrence = `Every month \u00b7 Day ${event.recurrence_day_of_month}`;
    if (frequency === 'year' && event.recurrence_month && event.recurrence_day_of_month) {
      const date = new Date(2000, Number(event.recurrence_month) - 1, Number(event.recurrence_day_of_month));
      recurrence = `Every year \u00b7 ${new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric' }).format(date)}`;
    }
    const hours = formatTimeRange(event);
    const window = event.availability_end ? `through ${formatDateOnly(event.availability_end)}` : '';
    return [recurrence, hours, window].filter(Boolean).join(' \u00b7 ');
  }

  return formatEventDate(event.starts_at);
}

// Return whether a schedule has a current or future occurrence.
export function eventHasFutureOccurrence(event, now = new Date()) {
  const scheduleType = event.schedule_type || 'one_time';
  if (scheduleType === 'one_time') return new Date(event.starts_at).getTime() >= now.getTime();
  if (event.availability_end) {
    const end = new Date(`${event.availability_end}T23:59:59`);
    if (end < now) return false;
  }
  return true;
}

// Match the date-based search filters against ongoing and recurring schedules.
export function eventOccursOnDate(event, date = new Date()) {
  const scheduleType = event.schedule_type || 'one_time';
  if (scheduleType === 'one_time') {
    const starts = new Date(event.starts_at);
    const ends = event.ends_at ? new Date(event.ends_at) : starts;
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const startsDay = new Date(starts);
    startsDay.setHours(0, 0, 0, 0);
    const endsDay = new Date(ends);
    endsDay.setHours(23, 59, 59, 999);
    return dayStart >= startsDay && dayStart <= endsDay;
  }

  if (event.availability_start && date < new Date(`${event.availability_start}T00:00:00`)) return false;
  if (event.availability_end && date > new Date(`${event.availability_end}T23:59:59`)) return false;

  if (scheduleType === 'ongoing') {
    return !event.recurrence_days?.length || event.recurrence_days.map(Number).includes(date.getDay());
  }

  const frequency = event.recurrence_frequency || 'week';
  if (frequency === 'week') return (event.recurrence_days || []).map(Number).includes(date.getDay());
  if (frequency === 'month') return Number(event.recurrence_day_of_month) === date.getDate();
  return Number(event.recurrence_month) === date.getMonth() + 1
    && Number(event.recurrence_day_of_month) === date.getDate();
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
    event.city,
    formatEventSchedule(event)
  ].filter(Boolean).join(' ').toLowerCase();
}

export function themeClass(event) {
  const theme = String(event.image_theme || 'sunset')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return theme === 'none' ? 'no-theme' : theme;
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
