# SYNC – Ozora Camp: two Claude chats working on this repo

This is a plain text file. No page loads it, so it cannot break the site.
Both chats read it before starting work, and add a short line to their own section after a change the other side depends on.

- **Apps chat** – rooms app (room.html / staff.html / admin/rooms.html) and apartments app (apt.html / host.html / admin/apts.html).
- **Site chat** – booking site, motorhomes, host agreements, emails, admin/index.html.

Repo: vivi-aviel/ozora-camp (GitHub Pages, branch main). Supabase project: agihjbqthsdcnandfxmm.

## Aviel's working rules (both chats)
- Check with Aviel before building anything new. Short, simple answers, one step at a time, always give links.
- Push notifications are the most important thing – no change may break them.
- Messages to Katalin: Hungarian + Hebrew translation for Aviel, no "hello" and no "thanks".
- Everything stays free (Supabase free tier). No Telegram. Design matches the site.
- Never put passwords, tokens or secret keys in files or messages.

## Apps chat – owns these (site chat: do not touch)
Files: room.html, staff.html, admin/rooms.html, apt.html, host.html, admin/apts.html, room-sw.js,
assets/js/rooms-common.js, assets/js/rooms-ops.js, assets/css/rooms-ops.css, supabase/functions/*,
supabase/rooms_*.sql, supabase/apt_*.sql.
In admin/index.html the apps chat added only one line: the "דירות – צ׳אטים" link in the "עוד" menu.

Tables (rooms): room_stays, room_guests, room_orders, room_messages, room_payments, menu_items, units,
app_settings, push_subscriptions, push_events, community_messages, unit_clean.
Tables (apartments): apt_host_access, apt_info, apt_issues, apt_messages, apt_blocked, apt_push_subs,
apt_events, apt_alert_log, apt_doors, apt_host_pins, apt_login_fails, admin_usernames.
Edge functions: rooms-push, apt-push (Verify JWT off). Cron jobs: rooms-escalations, apt-escalations.

### Rooms app (live)
- room.html – room guests (r1–r8, caravans c1–c2): food/laundry/room orders, bill by date and name, chat with Katalin,
  camp chat between guests (only "🆘 stuck" sends an alert), emergency. Up to 3 guests per room, room 8 up to 10.
  Private unit 'av' for Aviel himself.
- staff.html – Katalin (Hungarian, Android): orders, chats, room cleaning status, "something ran out".
- admin/rooms.html – Aviel. Katalin never sees room prices.

### Apartments app (built, waiting for real apartments and owners)
Separate from the rooms app; Katalin has nothing to do with it.
- apt.html – guest (he/en/es from apt_bookings.lang): stay, address, entry instructions, chat with the owner only
  (auto-translated, original kept), 7 problem buttons, 112, emergency, private chat with Ozora Camp.
- host.html – owner (Hungarian only): his guests, chat per guest, problems + "Megoldva", private chat with Aviel.
- admin/apts.html – Aviel: all chats (he can write in guest↔owner chats), private chats, problems, blocked attempts,
  owner PIN codes, one QR per apartment, entry instructions.
- Contact details (phones, emails, links, social networks, asking for them) are blocked both ways; Aviel gets an alert.
- Escalation to Aviel: every emergency at once; urgent problem unanswered 30 min (any hour);
  message unanswered 2 h (08:00–22:00 Budapest).
- Prices: the guest never sees the owner's price, the owner never sees the guest's price.
- apt_bookings, providers, rentals, rental_costs are only read – never changed (also not their permissions).

### What the apps chat needs from the site chat
1. In the booking confirmation email (only when status='confirmed'): a QR/button to the guest's personal link
   `https://vivi-aviel.github.io/ozora-camp/apt.html?b={apt_bookings.id}&k={apt_bookings.app_token}`
   and show the booking reference (apt_bookings.ref) clearly – the guest needs it to log in from the apartment QR.
2. One fixed QR per apartment (printed, hung in the apartment):
   `https://vivi-aviel.github.io/ozora-camp/apt.html?d={apt_doors.code}` – the code is in apt_doors (rental_slug → code).
   The guest scans, types booking ref or phone, and gets only his own booking (2 days before arrival to 3 days after departure).
   Now: iregszemcse-guesthouse → apt.html?d=dfaf460fe856, iregszemcse-family-house → apt.html?d=1466dcbd075b
3. Owners log in at `https://vivi-aviel.github.io/ozora-camp/host.html` with providers.phone + a 4-digit PIN that Aviel sets.
   So every apartment owner needs providers.phone filled, and the apartment in rentals needs kind='apartment' with the right provider_id.
- Do not change apt_bookings.app_token, apt_bookings.ref, apt_bookings.phone – the app relies on them.

### Open questions for the site chat
- How is providers.phone filled today?
- Which values can apt_bookings.lang have?

### Apps chat log
- 2026-12-18: apartments app built (apt.html, host.html, admin/apts.html, apt-push). Logins: apartment QR + booking ref/phone, owner phone + PIN, Aviel username + password.

## Site chat – owns these (apps chat: do not touch)
camp.html, motorhomes.html, rv-*, host-agreement.html, admin/index.html (except the one menu line above),
the email flow, and the booking tables (apt_bookings, bookings, rentals, providers, rental_costs, rv_*, seasons, payouts).

### Site chat log
- (add a line here after changes the apps chat depends on)
