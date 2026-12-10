# Chifche Cars store apps (Android and iPhone)

These apps are a thin shell around the live website (https://chifche-cars.vercel.app). Every update you push to GitHub reaches the website, the installable app and these store apps at once; you only rebuild them to change the icon, name or app settings.

Nothing here is needed to run Chifche Cars. People can already install it from the website for free.

## Android test app (free)
1. On GitHub, open **Actions > Android test app > Run workflow**.
2. When the run finishes (about 5 minutes), download **chifche-cars-android-test** from the bottom of the run page and unzip it.
3. Send `app-debug.apk` to an Android phone and open it (allow "Install unknown apps" when asked).

## Google Play
You need a Google Play developer account (25 USD once, play.google.com/console).
1. On a computer with Android Studio: `cd mobile && npm install && npm run add:android && npm run icons && npm run sync && npm run open:android`.
2. In Android Studio: **Build > Generate Signed App Bundle**, create an upload key and **keep the key file and password safe**: every future update needs them.
3. In Play Console, create the app "Chifche Cars", upload the `.aab`, fill in the store listing (use the graphics in `brand/`), the privacy policy and the content rating, and submit for review.

## App Store (iPhone)
You need an Apple Developer account (99 USD a year) and a Mac with Xcode, or a paid cloud build service.
1. On the Mac: `cd mobile && npm install && npm run add:ios && npm run icons && npm run sync && npm run open:ios`.
2. In Xcode, choose your team under **Signing & Capabilities**, then **Product > Archive** and upload to App Store Connect.
3. Apple sometimes refuses apps that only show a website (guideline 4.2). Before paying, it's worth adding something phone-specific (for example push notifications for offers and bookings).

## Settings
- `capacitor.config.json`: the app id (`com.chifchecars.app`, can't change after the first store release), name and the website address. If you move to your own domain, change `server.url` and rebuild.
- `assets/`: the icon and splash screen sources. `npm run icons` makes every size from them.
