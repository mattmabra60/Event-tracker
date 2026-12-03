# WTM - What's the move?

WTM is a static event discovery app for finding local events, saving events, viewing nearby activity on a map, and managing a profile.

## Pages

- `index.html` - personalized event feed
- `search.html` - event search and filters
- `map.html` - Leaflet event map
- `saved.html` - authenticated saved-event list
- `profile.html` - profile and account settings
- `events.html` - administrator-owned event manager
- `login.html` - sign-in and account creation
- `terms.html` - Terms of Service

## Front-end structure

- `javascript.js` is the stable browser entry point.
- `js/config.js` contains application configuration and shared display constants.
- `js/state.js` contains shared runtime state.
- `js/data.js` contains Supabase and weather API calls.
- `js/templates.js` contains HTML templates for dynamic event content.
- `js/render.js` updates shared chrome and page content.
- `js/map.js` contains Leaflet-specific behavior.
- `js/auth.js` contains sign-in and account creation behavior.
- `js/admin.js` contains administrator event creation behavior.
- `js/ambient.js` contains pointer and scroll-driven background motion.
- `js/event-details.js` contains the shared event details dialog.
- `js/icons.js` contains the shared SVG icon set.
- `js/interactions.js` contains delegated click handlers, search controls, and profile editing.
- `js/utils.js` contains formatting, escaping, URL validation, and profile helpers.
- `index.css` contains the shared design system and responsive styles.
- `supabase.sql` creates the required tables, ownership policies, grants, and event cleanup job.

## Running locally

Serve this directory with a static web server. Opening the HTML files directly may prevent browser modules, API requests, or map assets from loading correctly.

The application uses the publishable Supabase key in `js/config.js`. Database setup is documented in `supabase.sql` and can be run in the Supabase SQL editor.

## Event lifecycle

The application no longer ships or inserts demo events. Events shown in the feed, search page, map, and saved events page come from `public.events` in Supabase.

To clear the temporary events from the current database, run
[`reset_events.sql`](reset_events.sql) once in the Supabase SQL editor. It removes
all events and their saved/attendance relationships. This is a destructive reset,
so run it only before adding the real event catalog.

The schema defines `public.delete_expired_events()`. It removes an event after its
`ends_at` value has been more than 30 days in the past; when `ends_at` is empty,
`starts_at` is used. The schema also schedules this cleanup daily at 03:00 UTC
through Supabase Cron. Enable the `pg_cron` extension in the Supabase dashboard
before running `supabase.sql`; if it was enabled afterward, run the schema again
so the cleanup schedule can be created.

## Administrator access

Run the schema migration in `supabase.sql`, then promote a trusted account from the Supabase SQL editor:

```sql
update public.profiles
set is_admin = true
where id = 'AUTH_USER_UUID';
```

Administrators see `Add event` and `Event manager` beneath `Profile`. The form
leaves `created_at` out of the request so the database default sets it
automatically. The migration adds `created_by`; row-level security restricts
event creation, updates, and deletes to administrator-owned events.
