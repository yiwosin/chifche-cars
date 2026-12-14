# Mekina360

A marketplace to **buy, sell and rent cars in Ethiopia**: a Telegram Mini App, a bot, a Telegram channel, an admin dashboard, and the same app as a **website** (https://mekina360.vercel.app) that people can **install on Android and iPhone**.
It runs on the free plans of **Vercel** (app and API) and **Supabase** (database and photos).

Built from the Ahadu Audio marketplace, with the same stack, changed for cars.

## What's in it

The bottom bar is **Buy, Rent, List, Saved, Me**. Offers and rental bookings are behind the tag icon in the top bar.

**Buying and selling**
- Buy tab with search ("vitz 2014" finds 2014 Vitzes), categories (Sedans, SUVs, Pickups, Hatchbacks, Minibuses & vans, Trucks, Motorcycles, Bajaj/three-wheelers, Electric, Parts & accessories) and filters: make, model, year range, price range, maximum mileage, gearbox, fuel, body type, battery health and range (electric cars), city and area, duty paid only, verified sellers only, negotiable only. Sort by For you, newest, price, newest cars (year) or lowest mileage
- Listings with: make, model, year, mileage, gearbox, fuel, body type, engine size, colour, drive, number of owners, plate region, customs duty, libre, accident and service history, city and area, negotiable or fixed price, description, 4 to 15 photos and an optional video link
- **Electric cars** also have battery health (%), real range (km), fast-charging type (GB/T, CCS2, CHAdeMO, AC only) and battery warranty left, shown on the listing and in the channel post
- **Mileage check**: cars 3 or more years old that average under 8,000 km a year (changeable in Settings) get a "check the mileage" warning for buyers, the seller (when listing) and admins (in review)
- Offers: make, counter, accept, decline and withdraw, with Telegram notifications
- **What's my car worth?**: enter make, model, year and mileage for an instant estimate from real sales, the price guide or current asking prices, with a "List it for sale at this price" button
- **Price guide** by make + model + year range (set by admins) and from real sales, with the median for each mileage band
- **Price trends**: a 12-month chart of asking and selling prices for the model on every sale listing and on the valuation screen
- **Car loan calculator** on every sale listing (down payment, length, rate) with a **Request financing** form. Requests go to Admin > Car loans for you to pass to partner banks or microfinance
- **Running-cost calculator**: monthly fuel or charging cost from the km per month, consumption and current prices, compared with an electric (or petrol) car
- **Garages**: a directory of garages that repair electric and hybrid cars, linked from every electric listing

**Renting**
- Rent tab with rental categories (Economy cars, Sedans, SUVs & 4x4, Minibuses & vans, Pickups & trucks, Luxury cars, Wedding & event cars, Electric) and filters: with driver or self-drive, delivery, airport pickup, make, year, daily price, gearbox, fuel, body type, area, verified owners
- Anyone can rent out a car (reviewed by admins like sale listings): price per day, plus optional prices per week and per month; self-drive, with driver, or both (with an extra daily price for the driver); delivery (with a fee) and Bole airport pickup; minimum days; deposit; rules for renters
- **Booking requests**: the renter picks dates and options and sees an estimated total (the cheapest mix of months, weeks and days). The owner gets a Telegram message with **Accept** and **Decline** buttons (or answers in the app). Accepted dates show as booked and can't be requested again; other requests for the same dates are declined automatically. Payment and the deposit are arranged between the renter and the owner
- Owners can **pause** a rental (hidden from the Rent tab, the channel post shows "Not available right now") and resume it
- Rental channel posts: 🔑 FOR RENT headline, day/week/month prices, driver options, delivery and airport, minimum days and deposit, a **View & book** button

**For everyone**
- Personalised "For you" feed (`lib/recommend.js`), Recently viewed, Because you viewed, Similar cars
- Comments (questions and answers) on listings, saved cars with price-drop alerts, seller profiles and levels, verified sellers, reports
- Phone registration, and a join-the-channel check from the second visit

**Channel posts** (Admin > Settings > Channel posts)
- Sale posts: make/model/year headline, badges, price with negotiable/fixed and a deal rating against the price guide (Hot deal, Good price, Fair price, Premium price), key specs (year · km · gearbox · fuel), papers, battery and range for electric cars, location, seller level, hashtags, and **View & make an offer** and **Share** buttons. SOLD posts get a **Sell your car** button
- Rental posts as above
- **Mekina360 Price Index**: every Monday (when on in Settings) the channel gets the typical asking price of the most-listed models, last 30 days against the 30 before, with arrows. Preview it or post it now in Admin > Price guide
- Short-and-simple style for all posts if you prefer

**Bot** (app-first by default)
- Buttons into the Mini App: Buy a car, Rent a car, Sell or rent out, What is my car worth?, Price guide, Saved cars. Commands /rent and /worth
- Chat fallback for selling and browsing cars for sale (rentals are listed in the app)
- Rental owners accept or decline booking requests straight from the bot message
- Admins get every new listing with Approve and Reject buttons, with a warning when the mileage looks low

**Admin dashboard** (chart icon in the header)
- Overview, Listings (sale and rent filters), **Rentals** (all booking requests), **Car loans** (requests: mark contacted, sent to partner, closed; the customer is told when it's sent), **Garages** (add, edit, hide), Reports, Comments, Users (export), Price guide (with the price index), Settings, Broadcast, Post maker, Activity log
- Settings include categories and rental categories, makes, plate regions, safety rules for buying and for renting, fuel and electricity prices, loan rate, minimum down payment and longest loan, finance partner names, the low-mileage threshold, the weekly price index, photo limits, watermark, channel posting and registration
- **Post maker**: 13 branded templates (Car school, Buyer's checklist, Myth vs fact, Term of the week, Classic of the week, Spotlight, Story of a car, How-to, This week's picks, Before and after, This or that, Guess the car, Ask the mechanic)

**Brand**: deep navy #0E1525 and bright blue #2563EB on cool white, rounded cards with soft shadows, Plus Jakarta Sans. The logo is an "M" inside a full-turn (360°) arrow. The full rules are in `design-system/mekina360/MASTER.md`. Launch images are in `brand/`; `brand/make-graphics.py` redraws them and the watermark, and `brand/make-app-icons.sh` the app icons.

**Photo watermark**: every new photo gets the Mekina360 logo on the server. Change the position and size in **Admin > Settings > Photos**. To change the design, replace `lib/assets/watermark.png` (white on transparent) and `public/watermark.png`.

## Setup (about 20 minutes)

You need: a new bot from @BotFather, a new Telegram channel for Mekina360, a free Supabase account, and Vercel linked to your GitHub.

### 1. Supabase (database and photos)
1. At supabase.com, create a **New project** (for example "mekina360"). Pick the region closest to Ethiopia (Frankfurt).
2. Open **SQL Editor**, paste everything from `supabase/schema.sql`, and click **Run**.
3. Open **Project Settings > API keys**. Copy the **Project URL** and the **secret (service_role) key**. Keep the secret key private: it only goes into Vercel.

### 2. Vercel (the app)
1. In Vercel, click **Add New > Project**, import `yiwosin/chifche-cars` and name the project `mekina360`. Vercel detects Vite automatically.
2. Under **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `BOT_TOKEN` | Your Mekina360 bot token from @BotFather |
   | `BOT_USERNAME` | `mekina360bot` |
   | `CHANNEL_ID` | `@mekina360` |
   | `APP_URL` | `https://mekina360.vercel.app` (check the exact address Vercel gives you after the first deploy) |
   | `ADMIN_USERNAMES` | `yiwosin` |
   | `WEBHOOK_SECRET` | Any long random string |
   | `SUPABASE_URL` | Project URL from step 1 |
   | `SUPABASE_SERVICE_KEY` | Secret key from step 1 |
   | `CRON_SECRET` | Any long random string (optional) |
   | `APP_SHORT_NAME` | If you created the Mini App with `/newapp`: its short name or the full `t.me/...` link. Otherwise leave empty |

3. Click **Deploy**. If you set `APP_URL` afterwards, redeploy once (Deployments > ... > Redeploy).

### 3. Telegram
1. In @BotFather: **/mybots > @mekina360bot > Bot Settings > Configure Mini App > Enable Mini App**, and set the URL to your `APP_URL`.
2. Set @mekina360bot's photo and description picture from the `brand` folder (`bot-profile-photo-640.png`, `bot-description-picture-640x360.png`), and the channel photo (`channel-photo-640.png`).
3. Add @mekina360bot to @mekina360 as an **admin** that can post, edit and delete messages.
4. Connect the bot by opening this link once in your browser:
   `https://mekina360.vercel.app/api/setup?secret=YOUR_WEBHOOK_SECRET`
   You should see the bot's username, an example listing link, and `"ok": true` for the webhook, menu button and commands.
5. Open the bot, send **/start**, share your phone number and open the app. Because your username is in `ADMIN_USERNAMES`, you'll see the admin dashboard.

### 4. First things to do as admin
- **Settings**: check the categories, rental categories, makes, plate region codes and both sets of safety rules; add your support username.
- **Price guide**: add typical ranges for the 20 to 50 make/model/year groups you see most (e.g. Toyota Vitz 2012–2016, Suzuki Dzire 2018–2022, Toyota Hilux 2010–2015). The valuation tool uses them until there are enough real sales.
- **Calculators**: check the fuel and electricity prices and the loan rate in Settings, and add your finance partners' names.
- **Garages**: add the garages you trust for electric cars.
- Listings are free. To promote a car, an admin taps **Feature** on it (no payments are built in).
- Approve a test listing and check it appears in the channel.

## Website and installable app
The same app works in any browser at **https://mekina360.vercel.app**, with nothing extra to set up.

- **Anyone can look around without an account**: cars for sale and for rent, listings, the price guide, "What's my car worth?", the calculators and garages. Sellers' usernames and phone numbers stay hidden.
- **Log in with Telegram** to save cars, contact sellers, make offers, book rentals and sell. The website shows a 4-digit code and opens @mekina360bot; the bot shows the same code and asks **Yes, log me in**. The website then continues by itself. The account is the person's Telegram account, so everything is shared with the Mini App.
  - The bot asks before logging in, so a login link someone forwards can't be used to get into another person's account.
  - A login link works once and for 15 minutes. A login on the website lasts 90 days on that device; **Me > Log out** ends it.
  - Phone registration and the channel check work the same as in Telegram.
- **Install the app**: on Android (Chrome), the download icon in the top bar or **Me > Install** adds Mekina360 to the home screen. On iPhone, open the site in Safari, tap **Share > Add to Home Screen**; the app shows these steps. It then opens full screen like any app and stays logged in.
- Listing links shared from the website open the website (`/?open=L123`); links shared in Telegram still open the Mini App.

### Your own domain (later)
Buy a domain (for example mekina360.com or mekina360.et), add it in **Vercel > Project > Settings > Domains**, then set `APP_URL` to it, redeploy, open `/api/setup?secret=...` again and update the Mini App URL in @BotFather.

## Store apps (later)
The `mobile` folder is ready for Google Play and the App Store when you want them. See [mobile/README.md](mobile/README.md). Short version:
- **Android test app, free, now**: GitHub > **Actions > Android test app > Run workflow**. Download the APK from the finished run and install it on any Android phone.
- **Google Play**: a one-time 25 USD developer account.
- **App Store**: 99 USD a year, and a Mac (or a paid cloud Mac) to build. Apple may refuse apps that only show a website, so the installable website is the free option for iPhone for now.

## Search engines (SEO)
The app itself is a single-page app, so search engines would first see an empty page. Mekina360 therefore sends real HTML for the pages people search for (`lib/seo.js`):
- **Car pages** at clean addresses such as `/cars/123-2014-toyota-vitz-addis-ababa`, with the title, price, specs, photos and description, a canonical link, link previews (Open Graph) and schema.org `Car` + `Offer` data (price in ETB, mileage in km, sold or available).
- **List pages**: `/cars`, `/cars/toyota`, `/cars/toyota/vitz`, `/rent` and `/rent/<type>`, linking to every live car, with breadcrumbs.
- `/sitemap.xml` (all live cars and list pages, with photos) and `/robots.txt`.
- **IndexNow**: approving, editing, selling or removing a car tells Bing, Yandex and the other IndexNow search engines straight away (key served at `/indexnow.txt`, nothing to set up). Google reads the sitemap instead.
- In the app, car cards are real links and the address bar shows the car's address, so shared links are clean and indexable.

**After going live (once):**
1. Set `APP_URL` in Vercel to the final address (your own domain is best for ranking), and redeploy.
2. Add the site to **Google Search Console** (search.google.com/search-console), verify it with the DNS or HTML-tag method, and submit `https://<your site>/sitemap.xml`.
3. Do the same in **Bing Webmaster Tools** (it can import from Search Console).
4. Test a car page with Google's **Rich Results Test** and **URL Inspection**.

Ranking also depends on things code can't do: many real listings, fresh content, and links from other sites (Telegram channel, Facebook page, partner garages and dealers).

## Broker listings
You can sell cars **for their owners** under your own account. `tools/import-ads.mjs` reads the ads on your computer (for example from mekina.net), removes the owners' phone numbers and sends the cars to your review queue. They only go live when you approve them, after the owner has agreed. Broker cars show a **Broker listing** badge, and only admins see the link to the original ad. To set it up, add `IMPORT_KEY` in Vercel, then follow [tools/IMPORT.md](tools/IMPORT.md).

## Growth and trust features (Admin → Features)
28 features (26 from the Mekina360 strategy, plus Forward to import and Market prices), each with its own on/off switch in **Admin → Features → Switches**. A feature that is off disappears from the app, the bot and the API. They are all on after this update; switch off what you're not ready for.

**After updating:** run `supabase/schema.sql` again in the Supabase SQL editor (it only adds what's missing), then open `https://<your-app>/api/setup?secret=<WEBHOOK_SECRET>` once so the bot receives channel posts.

| Group | Features |
|---|---|
| Trust | EV Battery Passport · Home charging check · Parts score · Mileage Memory (chassis number history) · One car, one listing · Live-proof photo · Safe handover (deposit paid straight to the seller, printable Amharic/English sale agreement) · Pre-purchase garage check |
| Rentals | EV trip check · Charger status (also `/chargers` in the bot) · Diaspora packages · Wedding convoy · NGO & embassy leasing (printable proposal) · Ride-hailing driver weekly rentals and rent-to-own |
| Growth | Market prices from the web (weekly) · Forward to import (admins) · Channel Bot for brokers · Verified broker programme with co-broker splits · Private buyer requests · Price index cards · Share to sell faster |
| Revenue | Broker Pro · Paid boost · Paperwork runner · Finance leads (CSV) · Insurance referral · Home charger install · Valuation API for banks |

What needs you before some features are useful:
- **Partner garages**: add them in Garages, mark them as Battery Passport or check partners in Features → Partner garages, and add their staff by garage ID in Features → Brokers & staff. Staff then get battery and garage checks in *My requests*.
- **Chargers**: add public chargers in Features → Chargers.
- **Brokers and businesses**: mark verified brokers and procurement-ready businesses in Features → Brokers & staff.
- **Payments**: Pro and boosts are confirmed by an admin in Features → Payments. To take payments online, add `CHAPA_SECRET_KEY` (from your Chapa dashboard) in Vercel; Chapa's callback is `/api/pay/callback`, and every payment is checked with Chapa before it counts. Mekina360 never holds deposits: buyers pay sellers directly.
- **Valuation API**: create a key per bank in Features → API & leads. Banks call `GET /api/v1/valuation?make=Toyota&model=Vitz&year=2014&mileage=98000` with the header `x-api-key`.
- Listings made in the bot chat and by the broker import tool skip the in-app-only steps (chassis number, live photo).

### Market prices from the web (automatic, weekly)
Admin → Features → **Market prices**. The daily cron reads every source that hasn't been read for 7 days, so each one updates weekly, within the function's time limit.
- **Telegram channels**: public car channels' web previews (`t.me/s/<channel>`), last ~60 posts each, read with the post reader. 13 Ethiopian car-sale channels are added to start with (Car Market Solution, YD Car Sell, Car Express, Best Online Car Market, ostrch, Poppy Car Market, Amirdula, chemkt, Ethio Car, Ethio Car Sells, Solagent and others); add more with **Add Telegram channel**.
- **Websites**: listing pages. Eight Ethiopian car-listing sites are added, all **switched off** until you check their terms of use: Jiji, mekina.net, Engocha, Megebeya, Hulu Market, Boss Car Network, Addiyon and CarGebeya. Cards next to each ad link are read, or schema.org data when the page has it.
- **Dealer prices**: new-car prices you type in (MOENCO, Hallel, GAC Juntu…).
- Before reading any page the job checks the site's robots.txt and skips what it disallows (shown as “Skipped” on the source). It identifies itself as `Mekina360PriceBot` and waits between pages.
- Only make, model, year, price, mileage, fuel and new/used are stored (`market_prices`), never post text, photos or contacts; they are deleted after 6 months. Rentals and “wanted” posts are ignored.
- The numbers feed the **price guide** (“Asking prices across Ethiopian listings”, “New from dealers”), **What's my car worth?** (“Across the market”), and the weekly **price index** post.
- Each source shows when it was last read and how many prices it found, or the error. **Update all now** runs it straight away.

Run `supabase/schema.sql` again after updating: it adds the two tables and the starting sources.

### Forward to import (admins)
Forward a car post from any Telegram channel or group to the bot. The bot reads the make, model, year, mileage, price, gearbox, fuel, duty, libre, colour, area and more (English and Amharic, including Ethiopian-calendar years and prices like “1.45 ሚሊዮን”), saves the photos (albums too) and replies with a preview:
- **Publish** puts it live as your broker listing and posts it to the channel. The seller's phone numbers, @usernames and links are removed from the description.
- **Edit in app** opens the draft to fix anything that's missing.
- **Discard** deletes it.

How posts are read (`lib/postParser.js`): “Label: value” lines first (Make, Model, Mileage, Range, Battery, Cash, Bank, ዋጋ, ሞዴል…), then a dictionary of about 300 models with their spellings (`lib/carModels.js`), covering the Chinese EVs sold in Ethiopia (BYD Seagull, Yuan Up, Song Plus, Sealion, Leopard; Changan BenBen, Q05, Deepal; GAC Aion and Hyptec; Dongfeng Nammi; Wuling; Geely Galaxy; Leapmotor; Xiaomi; and more), VW ID and Toyota bZ models, and common fuel cars. A model alone (“Yuan Up 2025”, even misspelt “Yunap”) is enough to fill in the make, body type and fuel. Every number is sorted by unit and context: mileage vs EV range vs top speed, battery kWh, Ethiopian-calendar years, prices in birr, millions (“7.7 Million”, “1.45 ሚሊዮን”, “Price 6.2”) or thousands (“450 ሺ”), and Cash + Bank loan splits. Admins can add models in Admin → Features → Extra car models. Tests: `node tests/post-parser.test.mjs`.

The original link and the seller's contact are kept in the listing's source, which only admins can see. Publish only after the owner has agreed. Optional: add `ANTHROPIC_API_KEY` in Vercel and Claude reads each post too (better with messy or mixed-language posts); without it the bot uses its built-in patterns.

## Channel links
Choose what the **View & make an offer** button opens in **Admin > Settings > Channel links**:
- **The Mini App** (default): opens the app straight on the listing (`t.me/YourBot/name?startapp=L123` with `APP_SHORT_NAME`, or `t.me/YourBot?startapp=L123` with the bot's main Mini App).
- **The bot chat**: `t.me/YourBot?start=L123`; the bot replies with the listing and an Open in app button.

Saving a change updates the buttons on posts already in the channel. **Fix links** does the same on demand.

## Phone registration and the channel check
Everyone registers with their Telegram phone number (in the app with Telegram's share prompt, or in the bot with **Share my number**). From a person's second visit, the app and the bot ask them to join the channel; membership is rechecked every 12 hours. Admins are never blocked, and if Telegram can't be reached people are let through. Both can be turned off in **Admin > Settings**.

## Free plan notes
- **Supabase free projects pause after a week with no activity.** The daily job (`/api/cron`, in `vercel.json`) touches the database to keep it awake. It also removes "For you" history older than 120 days, expires unanswered booking requests whose start date has passed, and posts the weekly price index on Mondays.
- Supabase free gives 500 MB of database and 1 GB of file storage. Photos are compressed to about 150 to 300 KB; with 4 to 15 photos per car that's roughly 400 to 1,000 listings' photos. Videos are links (YouTube, TikTok, Telegram), not uploads.
- **Vercel's free Hobby plan is meant for non-commercial use.** It's fine to build and test on; once Mekina360 earns money, plan to move to Vercel Pro or another host.

## How it works
- `api/index.js`: one serverless function for every `/api/*` route, the bot webhook (`/api/bot`), setup (`/api/setup`) and the daily job (`/api/cron`). Inside Telegram every request is checked against Telegram's signed login data; on the website, against a session the server signed after the bot confirmed the login. Visitors who aren't logged in can only read public pages.
- `lib/cars.js`: the car vocabulary (gearbox, fuel, body types, duty, libre, mileage bands, default makes and plate regions) shared by the server, the bot and the app.
- `lib/bot.js`: the bot, including the chat sell flow. `lib/recommend.js`: "For you" and "Similar cars". `lib/watermark.js`: the photo watermark.
- `supabase/schema.sql`: tables, indexes and the photo bucket. Row level security is on with no public policies, so only the server can read or write data.
- `src/`: the React app (Vite). Screens are in `src/screens`, the dashboard in `src/admin`.
- `brand/`: launch graphics and `make-graphics.py`, which redraws them and the watermark. `make-app-icons.sh` redraws the app icons in `public/icons`.
- `public/manifest.webmanifest` and `public/sw.js`: make the website installable and quick to open. The service worker never caches the API, so listings and prices are always current.
- `mobile/`: the Android and iPhone store-app project (Capacitor).
- `tools/import-ads.mjs`: the broker import tool (see `tools/IMPORT.md`).

## Running locally
```
npm install
npx vercel dev
```
Open http://localhost:3000 to use the website version; **Log in with Telegram** works against the bot named in your `.env`. To test inside Telegram, point a test bot's Mini App at a tunnel (for example `cloudflared tunnel --url http://localhost:3000`).

## Backups
Supabase free has no automatic backups. Once you have real users, export the database regularly with `pg_dump` (Supabase shows the connection string under **Connect**).

## Bot look (buttons inside the message)
- Every message the bot sends to a person goes out as a Telegram **rich message** (`sendRichMessage`, Bot API 10.3): a heading, the text, photos, and the buttons **inside** the message. This happens in one place, `richTransport()` in `lib/botUi.js`, which wraps the API's `tg()`; channel and group posts are not changed.
- Bottom-keyboard buttons (❌ Cancel, Skip, ✅ Done with photos, the old main menu) become in-message buttons; tapping one acts exactly like typing it. Only "📱 Share my number" stays on the bottom keyboard, because Telegram allows it only there.
- Edits (approve/reject, sold, page arrows, removing buttons) keep the message's photo and text.
- If Telegram refuses a rich message, the original message is sent instead. Admin › Settings › Bot › "Buttons inside the message" turns the whole thing off.
- `/start` and `/menu` show the welcome card: Buy, Rent, Sell, What's it worth, Help me find a car, Price guide, EV chargers, My listings, Help.
- `/find` (Help me find a car): make (with counts) → model → budget → results. `/city` sets the user's city (optional; not asked at start).
- Selling in the chat uses paginated pickers (‹ 1 / 4 ›) for make, model, year and area/city; typing still works.

## Amharic
- **Bot:** the first /start asks for the language with two big buttons (🇪🇹 አማርኛ / 🇬🇧 English). The welcome card always has a 🌐 button to switch, and `/language` shows the choice again. Translation happens in one place (`lib/botAm.js`, applied by the message layer in `lib/botUi.js`): questions, buttons and guidance are in Amharic; car names, specs, prices and commands stay English, the way Ethiopian car channels write them.
- **App:** the first open shows "ቋንቋ ይምረጡ · Choose language". A 🌐 አማ/EN button is always at the top, and Me › Language also opens it. Texts are in `src/i18n.js`; anything not listed there stays English.
- The choice is saved on the account (`users.lang`), so the bot and the app use the same language.

## Manual payments (Broker Pro, featured listings, services)
- Add your accounts in **Admin › Features › Payments › Your accounts** (Telebirr, CBE, any bank: name, number, account name).
- People choose what to pay for (Broker Pro 30 or 90 days, Featured listing, or a priced service request like a battery test), see your accounts with a Copy button, pay, and upload a screenshot.
- Screenshots go to a **private** storage bucket (`receipts`). Admins see them through links that expire after an hour.
- Every admin gets a Telegram message with the screenshot and ✅ Confirm / ❌ Reject buttons. In the admin dashboard you can also reject with a reason; the person gets a message either way. Confirming applies Pro, the featured badge or marks the service paid.
- Each person can have at most 3 payments waiting. If `CHAPA_SECRET_KEY` is set, "Pay online" also appears.
- Run `supabase/schema.sql` again for the new columns and the `receipts` bucket.

## Staff roles
Give people limited access in **Admin › Staff** (full admins only): search a person, pick a role, fine-tune the permissions. They get a Telegram message with a button to the dashboard, and from then on they only see their tabs and only get their alerts.

| Role | Permissions |
|---|---|
| Support | Help users (requests, bookings, verify/block users, verify brokers) + Review listings |
| Moderator | Review listings (approve/reject, reports, comments) |
| Marketing | Marketing (broadcasts, post maker, price cards, partner channels) + See numbers |
| Finance | Check payments (confirm/reject screenshots, payment accounts) + See numbers |
| Price analyst | Prices (price guide, price index, market prices) |
| Partnerships | Partners (garages, EV chargers, car-loan leads) |
| Manager | All of the above |

Only full admins can: change Settings and Features switches, manage staff, make admins, export users, manage API keys, see the activity log and re-link the channel. Support can't block admins or other staff. Every staff action is in the activity log. Permissions live in `lib/staff.js`; the API checks them on every admin route. Run `supabase/schema.sql` again for the new columns.
