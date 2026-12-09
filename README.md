# Chifche Cars

A used-car marketplace for Ethiopia: a Telegram Mini App, a bot, a Telegram channel and an admin dashboard.
It runs on the free plans of **Vercel** (app and API) and **Supabase** (database and photos).

Built from the Ahadu Audio marketplace, with the same stack and features, changed for cars.

## What's in it

**For buyers and sellers**
- Market with search ("vitz 2014" finds 2014 Vitzes), categories (Sedans, SUVs, Pickups, Hatchbacks, Minibuses & vans, Trucks, Motorcycles, Bajaj/three-wheelers, Electric, Parts & accessories) and filters: make, model, year range, price range, maximum mileage, gearbox, fuel, body type, city and area, duty paid only, Inspected by Chifche only, verified sellers only, negotiable only. Sort by For you, newest, price, newest cars (year) or lowest mileage
- Listings with: make, model, year, mileage (km), gearbox (manual/automatic), fuel (petrol/diesel/hybrid/electric), body type, engine size, colour, drive (2WD/4WD), number of owners, plate region code, customs duty (paid/free), libre (available and in the seller's name / available but not in their name / not available), accident history, service history, city and area, negotiable or fixed price, description, 4 to 15 photos and an optional video link
- Sell form with a photo checklist (front, back, left side, right side, interior, dashboard with mileage, engine), on-phone photo compression and a live price-guide hint for the make, model, year and mileage. The title is built automatically ("2015 Toyota Vitz"); sellers can add to it. Parts & accessories only need a title, a price and one photo
- Listing page: photos, key specs (km · gearbox · fuel), a details table, a Papers box (duty and libre), the price guide, seller profile, comments, Similar cars and the safety rules
- Offers: make, counter, accept, decline and withdraw, with Telegram notifications. Negotiable or fixed price per listing
- Personalised "For you" Market (default sort): learns from what each person views, looks at for long, saves, offers on, comments on, shares, searches and taps. It learns makes, models, body types, the model years they look at and their price range (both the centre and how wide), with recent activity counting most (14-day half-life). Mixes in fresh and popular cars, Inspected / Verified / Featured, a little daily variety, and avoids long runs of one category or seller. Also "Recently viewed", "Because you viewed…" and "Similar cars" (same make/model, then category and body type, close in year and price). Logic is in `lib/recommend.js`
- Comments (questions and answers) on listings, and a Community forum with topics, photos, replies, likes and share links
- Saved cars with price-drop alerts
- Wanted board: post what you're looking for by make, model, year range, maximum mileage, budget and keywords, and get a Telegram alert when a matching car is approved
- Seller profiles with levels (New, Rising, Trusted, Top seller), live and sold counts, inspected count and typical reply time. Verified sellers get a badge
- Price guide by make + model + year range (set by admins) and from real sales, grouped by make, model and 5-year band, with the median price for each mileage band (under 50,000 km, 50–100k, 100–150k, 150–200k, over 200k)
- **Inspected by Chifche**: sellers request a mechanic check; cars that pass get the badge and the mechanic's note
- Reports and moderation, phone registration, and a join-the-channel check from the second visit

**Channel posts** (Admin > Settings > Channel posts)
- **Detailed and fun** (default): 🚗 make/model/year headline, badges (Featured, Inspected by Chifche, Verified seller, Duty paid), the price with 🤝 Negotiable or 🔒 Fixed price and a deal rating against the price guide (Hot deal, Good price, Fair price, Premium price), the key specs line (year · km · gearbox · fuel), body type, engine, colour, owners and plate, location, libre and accident history, photo count, the inspection note, the seller's level, the description and hashtags. Buttons: **View & make an offer** (or View & buy for fixed prices) and **Share**
- **Short and simple**: headline, price, specs, location
- Sold posts change to "SOLD in N days!" with a **Sell your car** button

**Bot** (app-first by default)
- Every reply leads with buttons into the Mini App, with the chat marketplace as a fallback ("Sell here in the chat", "Browse here in the chat"). Switch the bot to work fully in the chat in **Admin > Settings > Bot**
- Sell in the chat: choose the category, send photos, then make, model, year, mileage, gearbox, fuel, duty, libre, price (with the typical price), negotiable or fixed, location and description; preview and send for review. Colour, engine, owners, plate and history can be added later in the app
- Search by typing (e.g. *toyota vitz 2014*), browse by category or Inspected only, My listings (mark sold or delete)
- Admins get every new listing with ✅ Approve and ❌ Reject buttons; `/pending` shows the queue
- Deep links: `?start=L123` (listing), `?start=F12` (forum post), `?start=sell`, `?start=forum`, and `startapp=` links straight into the Mini App

**Admin dashboard** (chart icon in the header)
- Overview, Listings (approve, reject, feature, mark inspected, edit, mark sold, remove, restore, repost), Reports, Community moderation, Users (search by name, @username, id or phone; verify, ban, make admin; **Export all to Telegram** as a CSV), Inspections (schedule, record pass or fail with the mechanic's note, cancel), Price guide (make, model, year range, low and high; suggestions from real sales), Settings, Broadcast with an image and up to 6 buttons, Post maker, Activity log
- Settings include categories, the makes suggested in forms, the plate region codes, safety rules, channel posting, auto-approve verified sellers, photo limits (default 4 to 15), daily listing limit, inspection text, watermark (on/off, position, size), forum topics, registration and the channel check
- **Post maker**: 13 branded 1080 × 1080 templates (Car school, Buyer's checklist, Myth vs fact, Term of the week, Classic of the week, Spotlight, Story of a car, How-to, This week's picks, Before and after, This or that, Guess the car, Ask the mechanic). Edit every text and photo with a live preview, post straight to the channel with an Open Chifche Cars button, send it to yourself, or download it

**Photo watermark**: every new photo, from the app or the bot, gets the Chifche Cars logo on the server. Change the position and size (10% to 60%) in **Admin > Settings > Photos**. To change the design, replace `lib/assets/watermark.png` (white on transparent) and `public/watermark.png`.

## Setup (about 20 minutes)

You need: a new bot from @BotFather, a new Telegram channel for Chifche Cars, a free Supabase account, and Vercel linked to your GitHub.

### 1. Supabase (database and photos)
1. At supabase.com, create a **New project** (for example "chifche-cars"). Pick the region closest to Ethiopia (Frankfurt).
2. Open **SQL Editor**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Project Settings > API keys**. Copy the **Project URL** and the **secret (service_role) key**. Keep the secret key private: it only goes into Vercel.

### 2. Vercel (the app)
1. In Vercel, click **Add New > Project** and import `yiwosin/chifche-cars`. Vercel detects Vite automatically.
2. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `BOT_TOKEN` | Your Chifche Cars bot token from @BotFather |
   | `BOT_USERNAME` | Bot username (optional: the app reads it from Telegram) |
   | `CHANNEL_ID` | Your channel, e.g. `@chifchecars` (or its numeric id) |
   | `APP_URL` | Your Vercel URL, e.g. `https://chifche-cars.vercel.app` (fill in after the first deploy if you don't know it yet) |
   | `ADMIN_USERNAMES` | `yiwosin` |
   | `WEBHOOK_SECRET` | Any long random string |
   | `SUPABASE_URL` | Project URL from step 1 |
   | `SUPABASE_SERVICE_KEY` | Secret key from step 1 |
   | `CRON_SECRET` | Any long random string (optional) |
   | `APP_SHORT_NAME` | If you created the Mini App with `/newapp`: its short name or the full `t.me/...` link. Otherwise leave empty |

3. Click **Deploy**. If you set `APP_URL` afterwards, redeploy once (Deployments > ... > Redeploy).

### 3. Telegram
1. In @BotFather: **/mybots > your bot > Bot Settings > Configure Mini App > Enable Mini App**, and set the URL to your `APP_URL`.
2. Set the bot's photo and description picture from the `brand` folder (`bot-profile-photo-640.png`, `bot-description-picture-640x360.png`), and the channel photo (`channel-photo-640.png`).
3. Add the bot to the Chifche Cars channel as an **admin** that can post, edit and delete messages.
4. Connect the bot by opening this link once in your browser:
   `https://YOUR-APP-URL/api/setup?secret=YOUR_WEBHOOK_SECRET`
   You should see the bot's username, an example listing link, and `"ok": true` for the webhook, menu button and commands.
5. Open the bot, send **/start**, share your phone number and open the app. Because your username is in `ADMIN_USERNAMES`, you'll see the admin dashboard.

### 4. First things to do as admin
- **Settings**: check the categories, makes, plate region codes and safety rules; set the inspection text (your inspection point's address and hours); add your support username.
- **Price guide**: add typical ranges for the 20 to 50 make/model/year groups you see most (e.g. Toyota Vitz 2012–2016, Suzuki Dzire 2018–2022, Toyota Hilux 2010–2015).
- **Post maker**: the footer shows `t.me/chifchecars`. If your channel's username is different, change `CHANNEL_HANDLE` at the top of `src/admin/postTemplates.js` (and `HANDLE` in `brand/make-graphics.py` for the brand images).
- Approve a test listing and check it appears in the channel.

## Channel links
Choose what the **View & make an offer** button opens in **Admin > Settings > Channel links**:
- **The Mini App** (default): opens the app straight on the listing (`t.me/YourBot/name?startapp=L123` with `APP_SHORT_NAME`, or `t.me/YourBot?startapp=L123` with the bot's main Mini App).
- **The bot chat**: `t.me/YourBot?start=L123`; the bot replies with the listing and an Open in app button.

Saving a change updates the buttons on posts already in the channel. **Fix links** does the same on demand.

## Phone registration and the channel check
Everyone registers with their Telegram phone number (in the app with Telegram's share prompt, or in the bot with **Share my number**). From a person's second visit, the app and the bot ask them to join the channel; membership is rechecked every 12 hours. Admins are never blocked, and if Telegram can't be reached people are let through. Both can be turned off in **Admin > Settings**.

## Free plan notes
- **Supabase free projects pause after a week with no activity.** The daily job (`/api/cron`, in `vercel.json`) touches the database to keep it awake. It also closes wanted requests older than 60 days and removes "For you" history older than 120 days.
- Supabase free gives 500 MB of database and 1 GB of file storage. Photos are compressed to about 150 to 300 KB; with 4 to 15 photos per car that's roughly 400 to 1,000 listings' photos. Videos are links (YouTube, TikTok, Telegram), not uploads.
- **Vercel's free Hobby plan is meant for non-commercial use.** It's fine to build and test on; once Chifche Cars earns money, plan to move to Vercel Pro or another host.

## How it works
- `api/index.js`: one serverless function for every `/api/*` route, the bot webhook (`/api/bot`), setup (`/api/setup`) and the daily job (`/api/cron`). Every request is checked against Telegram's signed login data.
- `lib/cars.js`: the car vocabulary (gearbox, fuel, body types, duty, libre, mileage bands, default makes and plate regions) shared by the server, the bot and the app.
- `lib/bot.js`: the bot, including the chat sell flow. `lib/recommend.js`: "For you" and "Similar cars". `lib/watermark.js`: the photo watermark.
- `supabase/schema.sql`: tables, indexes and the photo bucket. Row level security is on with no public policies, so only the server can read or write data.
- `src/`: the React app (Vite). Screens are in `src/screens`, the dashboard in `src/admin`.
- `brand/`: launch graphics and `make-graphics.py`, which redraws them and the watermark.

## Running locally
```
npm install
npx vercel dev
```
The app needs Telegram's login data, so test real flows inside Telegram, pointing a test bot's Mini App at a tunnel (for example `cloudflared tunnel --url http://localhost:3000`).

## Backups
Supabase free has no automatic backups. Once you have real users, export the database regularly with `pg_dump` (Supabase shows the connection string under **Connect**).
