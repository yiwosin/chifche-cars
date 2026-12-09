-- Chifche Cars: run this once in Supabase (SQL Editor > New query > Run).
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
  price bigint not null check (price > 0),
  descr text not null default '',
  photos text[] not null default '{}',
  video_url text,
  show_phone boolean not null default false,
  negotiable boolean not null default true,   -- false = fixed price, buyers request at the asking price
  status text not null default 'pending',   -- pending | approved | rejected | sold | removed
  reject_reason text,
  featured boolean not null default false,
  tested boolean not null default false,    -- "Inspected by Chifche" (passed our mechanic check)
  tested_note text,
  msg_id bigint,                            -- channel post id
  views integer not null default 0,
  sold_price bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  sold_at timestamptz
);
create index if not exists listings_status_idx on listings (status, approved_at desc);
create index if not exists listings_seller_idx on listings (seller_id);
create index if not exists listings_brand_model_idx on listings (lower(brand), lower(model), year);
create index if not exists listings_price_idx on listings (status, price);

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

create table if not exists wanted (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  title text not null,
  category text,
  keywords text not null default '',
  make text not null default '',
  model text not null default '',
  year_min integer,
  year_max integer,
  max_mileage integer,
  max_price bigint,
  area text not null default '',
  status text not null default 'open',      -- open | closed
  created_at timestamptz not null default now()
);

create table if not exists inspections (
  id bigserial primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  seller_id bigint not null references users(id) on delete cascade,
  status text not null default 'requested', -- requested | scheduled | done | cancelled
  preferred text not null default '',
  note text not null default '',
  scheduled_at timestamptz,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
alter table wanted enable row level security;
alter table inspections enable row level security;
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

-- Comments on listings (public questions and answers) and the community forum.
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

create table if not exists forum_posts (
  id bigserial primary key,
  user_id bigint not null references users(id) on delete cascade,
  topic text not null,
  title text not null,
  body text not null default '',
  photos text[] not null default '{}',
  listing_id bigint references listings(id) on delete set null, -- gear this post is about (optional)
  pinned boolean not null default false,
  locked boolean not null default false,                          -- no new replies
  hidden boolean not null default false,
  reply_count integer not null default 0,
  like_count integer not null default 0,
  bumped_at timestamptz not null default now(),                   -- last activity, for sorting
  created_at timestamptz not null default now()
);
create index if not exists forum_posts_feed_idx on forum_posts (hidden, pinned desc, bumped_at desc);
create index if not exists forum_posts_user_idx on forum_posts (user_id, created_at desc);

create table if not exists forum_replies (
  id bigserial primary key,
  post_id bigint not null references forum_posts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  body text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists forum_replies_post_idx on forum_replies (post_id, created_at);
create index if not exists forum_replies_user_idx on forum_replies (user_id, created_at desc);

create table if not exists forum_likes (
  post_id bigint not null references forum_posts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- Reports on comments, forum posts and replies (listing reports stay in "reports")
create table if not exists flags (
  id bigserial primary key,
  kind text not null,                 -- comment | post | reply
  target_id bigint not null,
  reporter_id bigint not null references users(id) on delete cascade,
  reason text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (kind, target_id, reporter_id)
);
create index if not exists flags_open_idx on flags (resolved, created_at desc);

alter table comments enable row level security;
alter table forum_posts enable row level security;
alter table forum_replies enable row level security;
alter table forum_likes enable row level security;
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
