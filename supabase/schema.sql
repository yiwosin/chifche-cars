-- Mekina360: run this once in Supabase (SQL Editor > New query > Run).
-- The app talks to the database only through its own server (service key),
-- so row level security is on with no policies: the public anon key can read nothing.

create table if not exists users (
  id bigint primary key,                 -- Telegram user id
  username text,
  name text,
  phone text,
  verified boolean not null default false,
  banned boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  visits integer not null default 1,
  channel_ok_at timestamptz             -- last time we confirmed they're in the channel
);

create table if not exists listings (
  id bigserial primary key,
  seller_id bigint not null references users(id) on delete cascade,
  kind text not null default 'sale',         -- sale | rent
  title text not null,                       -- e.g. "2015 Toyota Vitz" (built from year, make and model if left empty)
  category text not null,
  brand text not null default '',            -- the car's make (Toyota, Suzuki, Hyundai…)
  model text not null default '',
  year integer check (year is null or (year between 1950 and 2100)),
  mileage integer check (mileage is null or mileage >= 0),   -- km
  transmission text,                         -- manual | automatic
  fuel text,                                 -- petrol | diesel | hybrid | electric
  body_type text,                            -- Sedan, SUV, Pickup… (see BODY_TYPES in the code)
  engine_size text not null default '',      -- e.g. 1.5L, 2.8L, 150cc
  color text not null default '',
  drive text,                                -- 2wd | 4wd
  owners integer check (owners is null or owners between 0 and 50),
  plate_region text not null default '',     -- plate region code, e.g. AA, OR, AM
  duty text,                                 -- paid | free (duty-free cars carry transfer restrictions)
  libre text,                                -- yes (available, in the seller's name) | not_in_name | no
  accident text,                             -- none | minor | major
  service_history text,                      -- full | partial | none
  city text not null default '',
  area text not null default '',
  price bigint not null check (price > 0),   -- sale price, or the daily rate for rentals
  -- rentals
  rent_weekly bigint,                        -- price for 7 days (optional)
  rent_monthly bigint,                       -- price for 30 days (optional)
  rent_mode text,                            -- self | driver | both
  driver_fee bigint,                         -- extra per day with a driver, when rent_mode = both
  delivery boolean not null default false,   -- owner can deliver the car
  delivery_fee bigint,
  airport boolean not null default false,    -- owner meets renters at Bole airport
  min_days integer not null default 1,
  deposit bigint,                            -- refundable deposit the owner asks for (information only)
  rent_terms text not null default '',       -- e.g. driving licence and ID needed, no out-of-town trips
  -- electric cars
  battery_health integer check (battery_health is null or battery_health between 1 and 100),  -- % of original capacity
  range_km integer,                          -- real range on a full charge
  charging text,                             -- gbt | ccs2 | chademo | ac
  battery_warranty text not null default '',
  descr text not null default '',
  photos text[] not null default '{}',
  video_url text,
  show_phone boolean not null default false,
  negotiable boolean not null default true,   -- false = fixed price, buyers request at the asking price
  status text not null default 'pending',   -- pending | approved | rejected | sold | removed | paused (rentals)
  reject_reason text,
  featured boolean not null default false,
  msg_id bigint,                            -- channel post id
  views integer not null default 0,
  sold_price bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  sold_at timestamptz
);
-- Upgrading a database made with an earlier version of this file: add the newer columns.
-- (Safe to run again: each line does nothing if the column already exists.)
alter table listings add column if not exists kind text not null default 'sale';
alter table listings add column if not exists rent_weekly bigint;
alter table listings add column if not exists rent_monthly bigint;
alter table listings add column if not exists rent_mode text;
alter table listings add column if not exists driver_fee bigint;
alter table listings add column if not exists delivery boolean not null default false;
alter table listings add column if not exists delivery_fee bigint;
alter table listings add column if not exists airport boolean not null default false;
alter table listings add column if not exists min_days integer not null default 1;
alter table listings add column if not exists deposit bigint;
alter table listings add column if not exists rent_terms text not null default '';
alter table listings add column if not exists battery_health integer check (battery_health is null or battery_health between 1 and 100);
alter table listings add column if not exists range_km integer;
alter table listings add column if not exists charging text;
alter table listings add column if not exists battery_warranty text not null default '';
alter table listings alter column price type bigint;

-- Broker listings (cars sold on behalf of their owners).
alter table listings add column if not exists broker boolean not null default false;

create index if not exists listings_status_idx on listings (status, approved_at desc);
create index if not exists listings_seller_idx on listings (seller_id);
create index if not exists listings_brand_model_idx on listings (lower(brand), lower(model), year);
create index if not exists listings_price_idx on listings (status, price);
create index if not exists listings_kind_idx on listings (kind, status, approved_at desc);

create table if not exists favs (
  user_id bigint not null references users(id) on delete cascade,
  listing_id bigint not null references listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

create table if not exists reports (
  id bigserial primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  reason text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (listing_id, user_id)
);

create table if not exists offers (
  id bigserial primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  buyer_id bigint not null references users(id) on delete cascade,
  seller_id bigint not null references users(id) on delete cascade,
  amount bigint not null check (amount > 0),
  counter_amount bigint,
  message text not null default '',
  status text not null default 'pending',   -- pending | countered | accepted | declined | withdrawn | closed
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists offers_seller_idx on offers (seller_id, created_at desc);
create index if not exists offers_buyer_idx on offers (buyer_id, created_at desc);



-- Rental booking requests: the renter picks dates, the owner accepts or declines. Payment is arranged between them.
create table if not exists bookings (
  id bigserial primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  renter_id bigint not null references users(id) on delete cascade,
  owner_id bigint not null references users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  with_driver boolean not null default false,
  delivery boolean not null default false,
  airport boolean not null default false,
  note text not null default '',
  quote bigint,                              -- estimated total in birr when requested
  status text not null default 'requested',  -- requested | accepted | declined | cancelled
  owner_note text not null default '',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (end_date >= start_date)
);
create index if not exists bookings_listing_idx on bookings (listing_id, status, start_date);
create index if not exists bookings_owner_idx on bookings (owner_id, created_at desc);
create index if not exists bookings_renter_idx on bookings (renter_id, created_at desc);

-- Garages that admins list, e.g. the few that can repair electric cars.
create table if not exists garages (
  id bigserial primary key,
  name text not null,
  city text not null default 'Addis Ababa',
  area text not null default '',
  phone text not null default '',
  telegram text not null default '',
  map_url text not null default '',
  ev boolean not null default false,         -- repairs electric cars
  hybrid boolean not null default false,
  services text not null default '',         -- e.g. battery, motors, diagnostics, body work
  makes text not null default '',            -- e.g. BYD, Toyota, Changan
  note text not null default '',
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- Car loan requests that admins pass to partner banks or microfinance.
create table if not exists finance_requests (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  listing_id bigint references listings(id) on delete set null,
  price bigint not null,
  down_payment bigint not null,
  months integer not null,
  monthly_income bigint,
  employment text not null default '',
  note text not null default '',
  status text not null default 'new',        -- new | contacted | sent | closed
  admin_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists finance_status_idx on finance_requests (status, created_at desc);

create table if not exists price_guide (
  id bigserial primary key,
  category text not null default '',
  brand text not null,                    -- make
  model text not null default '',
  year_from integer,                      -- empty = any year
  year_to integer,
  low bigint not null,
  high bigint not null,
  note text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,
  value jsonb not null
);

create table if not exists admin_log (
  id bigserial primary key,
  admin_id bigint references users(id) on delete set null,
  action text not null,
  target text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);

create or replace function bump_views(lid bigint) returns void
language sql as $$ update listings set views = views + 1 where id = lid $$;

alter table users enable row level security;
alter table listings enable row level security;
alter table favs enable row level security;
alter table reports enable row level security;
alter table offers enable row level security;
alter table bookings enable row level security;
alter table garages enable row level security;
alter table finance_requests enable row level security;
alter table price_guide enable row level security;
alter table settings enable row level security;
alter table admin_log enable row level security;

-- Public bucket for listing photos (served to the app and to Telegram)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 1500000, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Bot-only version: remembers where each user is in a chat flow (selling, searching)
create table if not exists bot_sessions (
  user_id bigint primary key references users(id) on delete cascade,
  state jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table bot_sessions enable row level security;

-- Comments on listings (public questions and answers).
create table if not exists comments (
  id bigserial primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  parent_id bigint references comments(id) on delete cascade,   -- one level of replies
  body text not null,
  hidden boolean not null default false,                         -- hidden by an admin
  created_at timestamptz not null default now()
);
create index if not exists comments_listing_idx on comments (listing_id, created_at);
create index if not exists comments_user_idx on comments (user_id, created_at desc);

-- Reports on listing comments (listing reports stay in "reports")
create table if not exists flags (
  id bigserial primary key,
  kind text not null,                 -- comment
  target_id bigint not null,
  reporter_id bigint not null references users(id) on delete cascade,
  reason text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (kind, target_id, reporter_id)
);
create index if not exists flags_open_idx on flags (resolved, created_at desc);

alter table comments enable row level security;
alter table flags enable row level security;

-- Signals for the personalised "For you" feed: views, long looks, saves, offers, comments, shares,
-- searches and category taps. Kept 120 days (the daily cron removes older rows).
create table if not exists events (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  listing_id bigint references listings(id) on delete cascade,
  kind text not null,
  weight real not null default 1,
  q text,
  created_at timestamptz not null default now()
);
create index if not exists events_user_idx on events (user_id, created_at desc);
create index if not exists events_old_idx on events (created_at);
alter table events enable row level security;

-- Website / installed-app login: a short-lived token the person confirms in the bot.
create table if not exists login_tokens (
  token text primary key,
  user_id bigint references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
alter table login_tokens enable row level security;

-- Where a broker listing was imported from. Kept apart from listings so the link is never sent to buyers.
create table if not exists listing_sources (
  listing_id bigint primary key references listings(id) on delete cascade,
  url text not null unique,
  imported_at timestamptz not null default now(),
  owner_note text not null default ''
);
alter table listing_sources enable row level security;

-- ===================== Growth and trust features (Admin → Features) =====================
-- Safe to run again: every statement checks before it adds.
alter table listings add column if not exists chassis text;
alter table listings add column if not exists plate_no text;
alter table listings add column if not exists export_km integer;
alter table listings add column if not exists export_doc text;
alter table listings add column if not exists libre_photo text;
alter table listings add column if not exists mileage_flag text;
alter table listings add column if not exists photo_hashes text[] not null default '{}';
alter table listings add column if not exists group_id bigint;
alter table listings add column if not exists battery_kwh numeric;
alter table listings add column if not exists battery_check jsonb;
alter table listings add column if not exists proof_photo text;
alter table listings add column if not exists proof_code text;
alter table listings add column if not exists proof_ok boolean not null default false;
alter table listings add column if not exists reserved_until timestamptz;
alter table listings add column if not exists for_drivers boolean not null default false;
alter table listings add column if not exists rent_to_own boolean not null default false;
alter table listings add column if not exists own_months integer;
alter table listings add column if not exists own_price bigint;
alter table listings add column if not exists boost_until timestamptz;
alter table listings add column if not exists share_boosted boolean not null default false;
alter table listings add column if not exists channel_src text;
create index if not exists listings_chassis_idx on listings (chassis);
create index if not exists listings_group_idx on listings (group_id);

alter table users add column if not exists delala_verified boolean not null default false;
alter table users add column if not exists business_verified boolean not null default false;
alter table users add column if not exists org_name text not null default '';
alter table users add column if not exists tin text not null default '';
alter table users add column if not exists garage_id bigint;
alter table users add column if not exists pro_until timestamptz;
alter table users add column if not exists proof_code text;
alter table users add column if not exists proof_code_at timestamptz;

alter table garages add column if not exists ev_partner boolean not null default false;
alter table garages add column if not exists check_partner boolean not null default false;
alter table garages add column if not exists check_price bigint;

-- Every time a chassis number is listed: the mileage history behind Mileage Memory.
create table if not exists mileage_log (
  id bigserial primary key,
  chassis text not null,
  listing_id bigint references listings(id) on delete set null,
  mileage integer not null,
  seen_at timestamptz not null default now()
);
create index if not exists mileage_log_chassis_idx on mileage_log (chassis, seen_at);

-- Requests handled by the team, partner garages, owners or brokers (see REQUEST_TYPES in lib/featureList.js).
create table if not exists requests (
  id bigserial primary key,
  type text not null,
  user_id bigint not null references users(id) on delete cascade,
  listing_id bigint references listings(id) on delete set null,
  garage_id bigint references garages(id) on delete set null,
  target_id bigint references users(id) on delete set null,   -- the other side: seller, broker or owner
  status text not null default 'new',
  details jsonb not null default '{}',
  result jsonb not null default '{}',
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists requests_type_idx on requests (type, status, created_at desc);
create index if not exists requests_user_idx on requests (user_id, created_at desc);
create index if not exists requests_target_idx on requests (target_id, created_at desc);

create table if not exists parts_scores (
  id bigserial primary key,
  make text not null,
  model text not null,
  garage_id bigint references garages(id) on delete cascade,
  user_id bigint references users(id) on delete set null,
  score integer not null check (score between 1 and 5),
  updated_at timestamptz not null default now(),
  unique (make, model, garage_id)
);

create table if not exists chargers (
  id bigserial primary key,
  name text not null,
  operator text not null default '',
  city text not null default 'Addis Ababa',
  area text not null default '',
  map_url text not null default '',
  power_kw integer,
  plugs text not null default '',
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists charger_reports (
  id bigserial primary key,
  charger_id bigint not null references chargers(id) on delete cascade,
  user_id bigint references users(id) on delete set null,
  status text not null,   -- working | queue | down
  created_at timestamptz not null default now()
);
create index if not exists charger_reports_idx on charger_reports (charger_id, created_at desc);

-- Brokers' Telegram channels where the bot is an admin (Channel Bot).
create table if not exists partner_channels (
  chat_id bigint primary key,
  title text not null default '',
  username text not null default '',
  owner_id bigint references users(id) on delete cascade,
  active boolean not null default true,
  imported integer not null default 0,
  added_at timestamptz not null default now()
);

create table if not exists payments (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  purpose text not null,           -- pro | boost
  listing_id bigint references listings(id) on delete set null,
  amount bigint not null,
  status text not null default 'pending',   -- pending | paid | failed | cancelled
  method text not null default 'manual',    -- chapa | manual
  tx_ref text unique not null,
  reference text not null default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists api_keys (
  id bigserial primary key,
  name text not null,
  key_hash text unique not null,
  active boolean not null default true,
  calls integer not null default 0,
  last_used timestamptz,
  created_at timestamptz not null default now()
);

alter table mileage_log enable row level security;
alter table requests enable row level security;
alter table parts_scores enable row level security;
alter table chargers enable row level security;
alter table charger_reports enable row level security;
alter table partner_channels enable row level security;
alter table payments enable row level security;
alter table api_keys enable row level security;

-- Forward to import (admins): photos of a forwarded post (albums arrive one photo at a time).
create table if not exists forward_photos (
  id bigserial primary key,
  src text not null,
  url text not null,
  msg_id bigint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists forward_photos_src_idx on forward_photos (src, msg_id);
alter table forward_photos enable row level security;
create unique index if not exists listings_channel_src_uq on listings (channel_src);

-- Market prices from the web (Admin → Features → Market prices).
create table if not exists market_sources (
  id bigserial primary key,
  kind text not null,                  -- telegram | web | dealer
  name text not null,
  url text not null default '',        -- telegram: @channel or t.me link; web: one or more page URLs separated by spaces
  link_re text not null default '',    -- web: pattern of listing links on the page (optional)
  active boolean not null default true,
  note text not null default '',
  last_run timestamptz,
  last_found integer,
  last_error text,
  created_at timestamptz not null default now()
);
create unique index if not exists market_sources_name_uq on market_sources (name);
create table if not exists market_prices (
  id bigserial primary key,
  source_id bigint references market_sources(id) on delete cascade,
  ext_id text not null,
  brand text not null,
  model text not null,
  year integer,
  price bigint not null,
  mileage integer,
  fuel text,
  condition text not null default 'used',   -- used | new | dealer
  posted_at timestamptz,
  seen_at timestamptz not null default now()
);
create unique index if not exists market_prices_ext_uq on market_prices (ext_id);
create index if not exists market_prices_model_idx on market_prices (brand, model, year, seen_at desc);
alter table market_sources enable row level security;
alter table market_prices enable row level security;
-- Starting sources. Public Telegram car channels are on; the two big websites start off (turn them on in the admin
-- if you're comfortable with their terms of use — the job also skips any page their robots.txt disallows).
insert into market_sources (kind, name, url, link_re, active, note) values
  ('telegram', 'Car Market Solution (Telegram)', '@Carmarketsolution', '', true, ''),
  ('telegram', 'YD Car Sell (Telegram)', '@YDCARSELL', '', true, ''),
  ('web', 'Jiji Ethiopia: cars', 'https://jiji.com.et/cars https://jiji.com.et/29-electric-vehicles', '/cars/[^"#?]+\.html', false, 'Check Jiji’s terms of use before turning on.'),
  ('web', 'mekina.net: cars', 'https://www.mekina.net/electric-cars', '/cars/[a-z0-9-]+', false, 'Check mekina.net’s terms of use before turning on.')
on conflict (name) do nothing;
-- More public Ethiopian car-sale Telegram channels (found Dec 2026). Safe to run again.
-- Channels that stop existing or go private just show an error on their source in the admin.
insert into market_sources (kind, name, url, active, note) values
  ('telegram', 'Car Express Dealership (Telegram)', '@CarExpress21', true, ''),
  ('telegram', 'Best Online Car Market Ethiopia (Telegram)', '@bestonlinecarmarket1', true, ''),
  ('telegram', 'Best Online Car Market, second channel (Telegram)', '@bestonlincarmarket', true, 'Linked from Best Online Car Market posts; may be a spelling variant.'),
  ('telegram', 'በሥራ ታማኝ / ostrch (Telegram)', '@ostrch', true, ''),
  ('telegram', 'Poppy Car Market (Telegram)', '@Poppycarmarket', true, ''),
  ('telegram', 'Amirdula (Telegram)', '@Amirdula', true, ''),
  ('telegram', 'chemkt (Telegram)', '@chemkt', true, ''),
  ('telegram', 'Ethio Car (ethio_car, Telegram)', '@ethio_car', true, ''),
  ('telegram', 'Ethio Car Sells (Telegram)', '@ethio_car_sells', true, ''),
  ('telegram', 'Ethio Car (ethiocar, Telegram)', '@ethiocar', true, 'Mostly car news and reviews; few prices.'),
  ('telegram', 'Solagent (Telegram)', '@Solagent', true, 'Cars and property; only car posts with a birr price are counted.')
on conflict (name) do nothing;
-- More Ethiopian car-listing websites (found Dec 2026). Added switched off: check each site's terms of use,
-- then turn it on in Admin → Features → Market prices. The job also skips pages a site's robots.txt disallows.
-- If a site shows 0 prices after a run, set its "listing link pattern" to the part every ad link has.
insert into market_sources (kind, name, url, link_re, active, note) values
  ('web', 'Engocha: cars for sale', 'https://engocha.com/cars-for-sale', '/classifieds/\d+-[^"]+', false, 'Classifieds site; car ads link to /classifieds/<number>-<name>.'),
  ('web', 'Megebeya: car listings', 'https://megebeya.com/ad_category/ https://megebeya.com/ad_condition/used-cars/', '/ad/[^"/]+/?', false, 'Car marketplace (~1,500 listings). Rentals are skipped.'),
  ('web', 'Hulu Market: cars', 'https://hulumarket.com.et/car', '', false, 'Classifieds site; adjust the link pattern if it finds 0.'),
  ('web', 'Boss Car Network: used cars', 'https://app.bosscarnetwork.com/cars/used', '/cars/[^"]*\d', false, 'Car dealer network listings.'),
  ('web', 'Addiyon: all listings', 'https://addiyon.com/', '', false, 'General classifieds; only posts that read as a car with a birr price are counted.'),
  ('web', 'CarGebeya', 'https://www.cargebeya.com/', '', false, 'Older car marketplace; may no longer be active.'),
  ('telegram', 'Rama/z car (Telegram)', '@bellsoll13', '', true, 'Found through Engocha ads that link it.')
on conflict (name) do nothing;

-- Bot UI: the city a user picked on their first /start ('-' = skipped).
alter table users add column if not exists home_city text;

-- Language chosen in the bot or the app: 'am' (Amharic) or 'en'. Empty = not chosen yet.
alter table users add column if not exists lang text;

-- Manual payments: the screenshot people upload, which of your accounts they paid to, and the review.
alter table payments add column if not exists receipt text;          -- path in the private "receipts" bucket
alter table payments add column if not exists account text not null default '';
alter table payments add column if not exists note text not null default '';      -- reason shown when rejected
alter table payments add column if not exists request_id bigint references requests(id) on delete set null;
alter table payments add column if not exists reviewed_by bigint;
create index if not exists payments_status on payments (status, created_at desc);
-- Private bucket for payment screenshots: never public; admins see them through links that expire in an hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false;

-- Staff: people the admin lets into parts of the dashboard (see lib/staff.js).
-- staff_role is a preset (support, moderator, marketing, finance, pricing, partnerships, manager, custom);
-- staff_perms is the list of permissions actually given.
alter table users add column if not exists staff_role text;
alter table users add column if not exists staff_perms jsonb;
alter table users add column if not exists staff_since timestamptz;
create index if not exists users_staff on users (staff_role) where staff_role is not null;
