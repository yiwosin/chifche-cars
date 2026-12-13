# Importing broker listings

Use this to put cars you sell **for their owners** into Mekina360 under your own account (@yiwosin), with your contact details. The tool reads the ads from another site (for example mekina.net) on your computer, and the cars then wait in your review queue. Nothing goes live or to the channel until you approve it in the app.

Every broker car shows a **Broker listing** badge in the app and the channel, and buyers are told to ask for the car, the libre and the owner's agreement. Owners' phone numbers are removed from the descriptions, so buyers call you. Only you and other admins can see the link to the original ad.

## One-time setup
1. Install **Node.js 18 or newer** (nodejs.org) and download this repo (GitHub > Code > Download ZIP, or `git clone`).
2. Make a long random key, for example by running `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`.
3. In **Vercel > your project (mekina360) > Settings > Environment Variables**, add `IMPORT_KEY` with that value, then **Redeploy**.
4. Copy `tools/import.env.example` to `tools/import.env` and put the same key in it.
5. Make sure you've shared your phone number with @mekina360bot, because buyers without Telegram usernames reach you by phone.

## Each time
Open a terminal in the repo folder.

**1. Collect the ads.** Either give it the links of the cars you've agreed to sell (one per line in a text file):
```
node tools/import-ads.mjs collect --urls my-cars.txt
```
or a search page. Put `{page}` where the page number goes, and use `--match` with a piece of text every ad link contains (open one ad and look at its address):
```
node tools/import-ads.mjs collect --list "https://www.mekina.net/cars?page={page}" --pages 3 --match "/car/" --limit 30
```
It saves everything in `imports/ads.json` and prints what it found. Running it again adds new ads and skips ones you already have.

**2. Check the file.** Open `imports/ads.json` in a text editor. For each car:
- Fix anything listed under `"problems"` (for example `"transmission": "automatic"`), then empty the list: `"problems": []`.
- Set your selling price in `"price"` (numbers only, in birr), including your fee if you add one.
- Add a private note in `"owner_note"`, such as the owner's name and the fee you agreed. Only admins see it.
- For a car you haven't agreed to sell, add `"skip": true` or delete it.

**3. Upload.**
```
node tools/import-ads.mjs upload
```
It downloads up to 10 photos per car, watermarks them with the Mekina360 logo and sends the car to your account. It remembers what it already uploaded, so it's safe to run again.

**4. Approve in the app.** Go to **Admin > Listings > Waiting** and turn on **Only broker listings**. Open each car to check the photos and details and the link to the original ad. Use **Edit** to fix anything, then **Approve** the cars whose owners agreed. Approving posts the car to the channel.

**5. Keep it current.** Once or twice a week run:
```
node tools/import-ads.mjs check
```
It lists broker cars whose original ad has gone (probably sold). Call the owner, then **Mark sold** or **Remove** the car in the app.

## Good to know
- Every site is built differently. The tool reads the standard car details sites publish for Google, plus the page text. If a site gives too little, step 2 shows what to fill in by hand.
- The tool waits a second or two between pages so it doesn't overload the site. Check the site's terms of use; some don't allow automatic copying.
- Photos and descriptions belong to the owners. Use them only for cars whose owners agreed you can sell them.
- Turn importing off at any time by deleting `IMPORT_KEY` in Vercel.
