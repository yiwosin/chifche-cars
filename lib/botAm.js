// Amharic for the bot. Only the parts people need: questions, buttons, guidance and confirmations.
// Car names, specs, prices and commands stay in English (that's how Ethiopian car channels write them:
// "Make: Toyota, Model: Vitz" with the talk in Amharic). Translation happens line by line in the
// message layer (lib/botUi.js), so the bot code keeps writing English and anything not listed here
// simply stays English.

// Whole lines (HTML included, exactly as the bot writes them).
const LINES = {
  // welcome card + help
  '🚗 <b>Welcome to Mekina360</b>': '🚗 <b>እንኳን ወደ Mekina360 በደህና መጡ</b>',
  'Buy, sell and rent cars in Ethiopia. Every listing is reviewed before it goes live.': 'በኢትዮጵያ መኪና ይግዙ፣ ይሽጡ፣ ይከራዩ። እያንዳንዱ ማስታወቂያ ከመውጣቱ በፊት ይገመገማል።',
  '<b>How Mekina360 works</b>': '<b>Mekina360 እንዴት ይሰራል</b>',
  '🛒 <b>Buy</b>: browse cars by type, or tap 🔎 Help me find a car': '🛒 <b>ግዢ</b>: መኪኖችን በአይነት ይመልከቱ፣ ወይም 🔎 መኪና እንድፈልግ እርዱኝ ይጫኑ',
  '🔎 <b>Search</b>: just type what you want, e.g. <i>vitz 2014</i>': '🔎 <b>ፍለጋ</b>: የሚፈልጉትን ይጻፉ፣ ለምሳሌ <i>vitz 2014</i>',
  '➕ <b>Sell</b>: send photos and answer a few questions; we review every listing before it goes live': '➕ <b>ሽያጭ</b>: ፎቶ ይላኩና ጥቂት ጥያቄዎችን ይመልሱ፤ እያንዳንዱን ማስታወቂያ ከመውጣቱ በፊት እንገመግማለን',
  '🔑 <b>Rent</b>: cars by the day, week or month in the app': '🔑 <b>ኪራይ</b>: በቀን፣ በሳምንት ወይም በወር የሚከራዩ መኪኖች በአፑ ውስጥ',
  '💰 <b>Value</b>: what your car is worth in seconds': '💰 <b>ግምት</b>: መኪናዎ ስንት እንደሚያወጣ በሰከንዶች',
  '🌐 /language: change the language · 🏠 /menu: main menu': '🌐 /language: ቋንቋ ይቀይሩ · 🏠 /menu: ዋና ማውጫ',
  '<b>Trade safely</b>': '<b>በጥንቃቄ ይገበያዩ</b>',
  'Want something else?': 'ሌላ ይፈልጋሉ?',

  // help me find a car
  '🔎 <b>Help me find a car</b>  ·  1 of 3': '🔎 <b>መኪና ፍለጋ</b>  ·  1/3',
  'Which make? The number is how many are for sale now.': 'የትኛው Make? ቁጥሩ አሁን ለሽያጭ ያሉትን ያሳያል።',
  'Which model?': 'የትኛው Model?',
  'What’s your budget?': 'በጀትዎ ስንት ነው?',

  // pickers
  '📍 <b>Where are you?</b>': '📍 <b>የት ነዎት?</b>',
  'We’ll show you cars and rentals near you first. You can change it any time with /city.': 'በአቅራቢያዎ ያሉ መኪኖችን ቀድመን እናሳይዎታለን። በ/city በማንኛውም ጊዜ መቀየር ይችላሉ።',
  '📍 No city set. Use /city any time.': '📍 ከተማ አልተመረጠም። በማንኛውም ጊዜ /city ይጠቀሙ።',
  '🏷 <b>What’s the make?</b>': '🏷 <b>Make ምንድነው?</b>',
  'Tap it, or type it if it isn’t here.': 'ይጫኑት፣ ከሌለ ይጻፉት።',
  'Type the model, e.g. <i>Vitz</i>.': 'Model ይጻፉ፣ ለምሳሌ <i>Vitz</i>።',
  '📅 <b>What year is it?</b>': '📅 <b>የስንት ዓመት ሞዴል ነው?</b>',
  'Tap it, or type it.': 'ይጫኑት ወይም ይጻፉት።',
  '📍 <b>Where is the car?</b>': '📍 <b>መኪናው የት ነው?</b>',
  'Addis Ababa areas first, then other cities. Or type it, e.g. <i>Bole, Addis Ababa</i>.': 'መጀመሪያ የአዲስ አበባ ሰፈሮች፣ ከዚያ ሌሎች ከተሞች። ወይም ይጻፉ፣ ለምሳሌ <i>Bole, Addis Ababa</i>።',
  '📍 Skipped': '📍 ተዘሏል',

  // selling in the chat
  '📂 What are you selling?': '📂 ምን ይሸጣሉ?',
  '➕ <b>Sell in the chat</b>': '➕ <b>እዚሁ ቻት ውስጥ ይሽጡ</b>',
  '➕ <b>Sell your car</b>': '➕ <b>መኪናዎን ይሽጡ</b>',
  'In the app it takes about two minutes: add photos, the details, and see the typical price for your make, model and year as you type.': 'በአፑ ሁለት ደቂቃ ያህል ይወስዳል፡ ፎቶ፣ ዝርዝሩን ያስገቡ፤ ሲጽፉ ለMake፣ Model እና ዓመቱ የተለመደውን ዋጋ ያያሉ።',
  '📷 Photos saved.': '📷 ፎቶዎቹ ተቀምጠዋል።',
  'Send a photo, or tap ✅ Done with photos.': 'ፎቶ ይላኩ፣ ወይም «✅ ፎቶዎቹን ጨርሻለሁ» ይጫኑ።',
  'That photo didn’t upload. Please send it again.': 'ፎቶው አልተጫነም። እባክዎ እንደገና ይላኩ።',
  'Please send it as a photo (not as a file).': 'እባክዎ እንደ ፎቶ ይላኩ (እንደ ፋይል ሳይሆን)።',
  '✏️ What are you selling? e.g. <i>Toyota Vitz alloy wheels, set of 4</i>': '✏️ ምን ይሸጣሉ? ለምሳሌ <i>Toyota Vitz alloy wheels, set of 4</i>',
  'Send a title between 3 and 80 characters, e.g. <i>Toyota Vitz alloy wheels, set of 4</i>': 'ከ3 እስከ 80 ፊደል ያለው ርዕስ ይላኩ፣ ለምሳሌ <i>Toyota Vitz alloy wheels, set of 4</i>',
  'Send the make, e.g. <i>Toyota</i>': 'Make ይላኩ፣ ለምሳሌ <i>Toyota</i>',
  'Send the model, e.g. <i>Vitz</i>': 'Model ይላኩ፣ ለምሳሌ <i>Vitz</i>',
  'Send the year as 4 digits, e.g. <i>2015</i>': 'ዓመቱን በ4 አሃዝ ይላኩ፣ ለምሳሌ <i>2015</i>',
  '🛣 What’s the mileage in km? Read it off the dashboard, e.g. <i>85000</i>': '🛣 ስንት ኪሎ ሜትር ተጉዟል? ከዳሽቦርዱ ያንብቡ፣ ለምሳሌ <i>85000</i>',
  'Send the mileage in km as a number, e.g. <i>85000</i>': 'ኪሎ ሜትሩን በቁጥር ይላኩ፣ ለምሳሌ <i>85000</i>',
  '⛽ Fuel?': '⛽ ነዳጅ?',
  '⚙️ Gearbox?': '⚙️ ማርሽ?',
  '🧾 Customs duty?': '🧾 ቀረጥ?',
  '📄 Is the libre (ownership booklet) available and in your name?': '📄 ሊብሬው አለ? በእርስዎ ስም ነው?',
  '💰 What’s your price in birr?': '💰 ዋጋዎ ስንት ብር ነው?',
  'Send the price in birr as a number, e.g. <i>1850000</i>.': 'ዋጋውን በብር በቁጥር ይላኩ፣ ለምሳሌ <i>1850000</i>።',
  '🤝 Is the price negotiable?': '🤝 ዋጋው ድርድር አለው?',
  '🤝 Negotiable: buyers can send offers.': '🤝 ድርድር አለው፡ ገዢዎች ዋጋ ማቅረብ ይችላሉ።',
  '🔒 Fixed price: buyers can only request it at your price.': '🔒 ቋሚ ዋጋ፡ ገዢዎች በእርስዎ ዋጋ ብቻ ይጠይቃሉ።',
  '📝 Describe the car: condition, recent service, new tyres or battery, any faults or repairs. Honest listings sell faster.': '📝 መኪናውን ይግለጹ፡ ሁኔታው፣ የቅርብ ሰርቪስ፣ አዲስ ጎማ ወይም ባትሪ፣ ችግሮች ወይም ጥገናዎች። ታማኝ ማስታወቂያ ቶሎ ይሸጣል።',
  '📝 Describe it: which cars it fits, condition, what’s included.': '📝 ይግለጹት፡ ለየትኞቹ መኪኖች እንደሚሆን፣ ሁኔታው፣ ምን እንደሚጨምር።',
  'Almost done.': 'ሊጨርሱ ነው።',
  'Tap one of the buttons above, or ❌ Cancel.': 'ከላይ ካሉት አንዱን ይጫኑ፣ ወይም ❌ ሰርዝ።',
  'Tap ✅ Send for review or ❌ Cancel on the preview above.': 'ከላይ ባለው ቅድመ እይታ «✅ ለግምገማ ላክ» ወይም «❌ ሰርዝ» ይጫኑ።',
  'Add colour, engine size, owners, plate and service history later in the app.': 'ቀለም፣ የሞተር መጠን፣ ባለቤቶች፣ ሰሌዳና የሰርቪስ ታሪክ በኋላ በአፑ ውስጥ ይጨምሩ።',
  'Let’s start again.': 'እንደገና እንጀምር።',
  '🎉 Your listing is live in the channel.': '🎉 ማስታወቂያዎ በቻናሉ ላይ ወጥቷል።',
  '✅ Sent for review. We’ll message you as soon as it’s live.': '✅ ለግምገማ ተልኳል። ሲወጣ መልዕክት እንልክልዎታለን።',
  'Cancelled.': 'ተሰርዟል።',
  'Cancelled. Nothing was posted.': 'ተሰርዟል። ምንም አልተለጠፈም።',
  'To sell your car, tap ➕ Sell first, then send the photos. To rent a car out, use the app.': 'መኪና ለመሸጥ መጀመሪያ ➕ ሽጥ ይጫኑ፣ ከዚያ ፎቶዎቹን ይላኩ። መኪና ለማከራየት አፑን ይጠቀሙ።',

  // browse, search, mine
  'What are you looking for?': 'ምን ይፈልጋሉ?',
  '🔎 What are you looking for? Send a make, model or year, e.g. <i>toyota vitz 2014</i>.': '🔎 ምን ይፈልጋሉ? Make፣ Model ወይም ዓመት ይላኩ፣ ለምሳሌ <i>toyota vitz 2014</i>።',
  'More results:': 'ተጨማሪ ውጤቶች:',
  'You have no listings yet. Tap ➕ Sell to list your car.': 'እስካሁን ማስታወቂያ የለዎትም። መኪናዎን ለመለጠፍ ➕ ሽጥ ይጫኑ።',
  'That listing is no longer available.': 'ይህ ማስታወቂያ ከአሁን በኋላ የለም።',
  'That category no longer exists. Tap 🛒 Browse again.': 'ይህ ምድብ የለም። እንደገና 🛒 ይመልከቱ።',
  '🔑 Cars for rent, by the day, week or month:': '🔑 በቀን፣ በሳምንት ወይም በወር የሚከራዩ መኪኖች:',
  '💰 Find out what your car is worth in seconds:': '💰 መኪናዎ ስንት እንደሚያወጣ በሰከንዶች ይወቁ:',
  '📊 Typical prices by make, model and year:': '📊 በMake፣ Model እና ዓመት የተለመዱ ዋጋዎች:',
  '🛒 Browse every listing with photos, filters and offers in the app:': '🛒 ሁሉንም ማስታወቂያዎች ከፎቶ፣ ማጣሪያና ዋጋ ማቅረቢያ ጋር በአፑ ይመልከቱ:',
  '📋 Your listings, offers and bookings are in the app:': '📋 ማስታወቂያዎችዎ፣ የቀረቡ ዋጋዎችና ቦታ ማስያዣዎች በአፑ ውስጥ ናቸው:',
  'Open the app from the menu button.': 'አፑን ከmenu ቁልፉ ይክፈቱ።',

  // registration
  '📱 To register, share your Telegram phone number with the button below. It keeps the marketplace safe: every account belongs to a real person. Buyers only see your number if you have no Telegram username.': '📱 ለመመዝገብ ከታች ባለው ቁልፍ የTelegram ስልክ ቁጥርዎን ያጋሩ። እያንዳንዱ አካውንት የእውነተኛ ሰው እንዲሆን ገበያውን ይጠብቃል። ገዢዎች ቁጥርዎን የሚያዩት Telegram username ከሌለዎት ብቻ ነው።',
  '📱 Share your Telegram phone number to register.': '📱 ለመመዝገብ የTelegram ስልክ ቁጥርዎን ያጋሩ።',
  '📱 One more step: share your Telegram phone number to register. It keeps the marketplace safe.': '📱 አንድ ደረጃ ቀርቷል፡ ለመመዝገብ የTelegram ስልክ ቁጥርዎን ያጋሩ።',
  'To sell, share your phone number once. It ties listings to real people. Buyers only see it if you have no Telegram username.': 'ለመሸጥ ስልክ ቁጥርዎን አንዴ ያጋሩ። ማስታወቂያዎችን ከእውነተኛ ሰዎች ጋር ያገናኛል። ገዢዎች የሚያዩት Telegram username ከሌለዎት ብቻ ነው።',
  'Share your phone number once to start selling.': 'መሸጥ ለመጀመር ስልክ ቁጥርዎን አንዴ ያጋሩ።',
  'Please share your own number using the button.': 'እባክዎ በቁልፉ የራስዎን ቁጥር ያጋሩ።',
  'Tap <b>📱 Share my number</b> below, or ❌ Cancel.': 'ከታች <b>📱 ስልኬን አጋራ</b> ይጫኑ፣ ወይም ❌ ሰርዝ።',
  '✅ You’re registered. Use the menu below to browse, search or sell.': '✅ ተመዝግበዋል። ለማየት፣ ለመፈለግ ወይም ለመሸጥ ከታች ያለውን ማውጫ ይጠቀሙ።',
  '✅ You’re all set. Use the menu below to browse, search or sell.': '✅ ዝግጁ ነዎት። ለማየት፣ ለመፈለግ ወይም ለመሸጥ ከታች ያለውን ማውጫ ይጠቀሙ።',
  'Use the menu below to browse more, search or sell.': 'ተጨማሪ ለማየት፣ ለመፈለግ ወይም ለመሸጥ ከታች ያለውን ማውጫ ይጠቀሙ።',
  'Or open the full app:': 'ወይም ሙሉውን አፕ ይክፈቱ:',
  'This account has been blocked.': 'ይህ አካውንት ታግዷል።',

  // login
  '🔐 <b>Log in to Mekina360 on a website or app?</b>': '🔐 <b>በድረ-ገፅ ወይም በአፕ ወደ Mekina360 ይግቡ?</b>',
  'Check the account and the amount, then send the screenshot again, or contact support.': 'አካውንቱንና መጠኑን ያረጋግጡ፣ ከዚያ ስክሪንሾቱን እንደገና ይላኩ ወይም ድጋፍ ያግኙ።',
  'Check it matches the code on your screen.': 'በስክሪንዎ ላይ ካለው ኮድ ጋር አንድ መሆኑን ያረጋግጡ።',
  'Only tap Yes if <b>you</b> just tapped “Log in with Telegram”. If someone sent you this link, tap No.': '«አዎ» የሚጫኑት <b>እርስዎ</b> አሁን «Log in with Telegram» ከጫኑ ብቻ ነው። ሌላ ሰው ይህን ሊንክ ከላከልዎት «አይ» ይጫኑ።',

};

// Button labels.
const BUTTONS = {
  '🛒 Buy a car': '🛒 መኪና ይግዙ',
  '🔑 Rent a car': '🔑 መኪና ይከራዩ',
  '➕ Sell my car': '➕ መኪናዬን ልሽጥ',
  '💰 What’s it worth?': '💰 ስንት ያወጣል?',
  '🔎 Help me find a car': '🔎 መኪና እንድፈልግ እርዱኝ',
  '📊 Price guide': '📊 የዋጋ መመሪያ',
  '⚡ EV chargers': '⚡ EV ቻርጀሮች',
  '📋 My listings': '📋 የእኔ ማስታወቂያዎች',
  'ℹ️ Help': 'ℹ️ እርዳታ',
  '🚗 Open Mekina360': '🚗 Mekina360 ክፈት',
  '📱 Open Mekina360': '📱 Mekina360 ክፈት',
  '📱 Open in app': '📱 በአፑ ክፈት',
  '👀 Open in Mekina360': '👀 በMekina360 ይመልከቱ',
  '🏠 Menu': '🏠 ዋና ማውጫ',
  '🛒 Browse': '🛒 መኪኖችን እይ',
  '🔎 Find a car': '🔎 መኪና ፈልግ',
  '➕ Sell': '➕ ሽጥ',
  '❌ Cancel': '❌ ሰርዝ',
  'Skip': 'ዝለል',
  '✅ Done with photos': '✅ ፎቶዎቹን ጨርሻለሁ',
  'Skip for now': 'አሁን ዝለል',
  'Any make': 'ማንኛውም Make',
  'Any model': 'ማንኛውም Model',
  '‹ Back': '‹ ተመለስ',
  '✖ Close': '✖ ዝጋ',
  'Under 1M birr': 'ከ1M ብር በታች',
  'Over 15M': 'ከ15M በላይ',
  'Any budget': 'ማንኛውም በጀት',
  '🔄 New search': '🔄 አዲስ ፍለጋ',
  '🤝 Negotiable': '🤝 ድርድር አለው',
  '🔒 Fixed price': '🔒 ቋሚ ዋጋ',
  '✅ Send for review': '✅ ለግምገማ ላክ',
  '✅ Yes, log me in': '✅ አዎ፣ አስገባኝ',
  '✖ No': '✖ አይ',
  'Show more ▶': 'ተጨማሪ ▶',
  '📱 Share my number': '📱 ስልኬን አጋራ',
  '💰 Value my car': '💰 መኪናዬን አስገምት',
  '📊 Open the price guide': '📊 የዋጋ መመሪያውን ክፈት',
  '🛒 Open the Market': '🛒 ገበያውን ክፈት',
  'Browse here in the chat': 'እዚሁ ቻት ውስጥ እይ',
  '📋 Open my listings': '📋 ማስታወቂያዎቼን ክፈት',
  'Show them here in the chat': 'እዚሁ ቻት ውስጥ አሳየኝ',
  '➕ Sell in the app': '➕ በአፑ ይሽጡ',
  '✍️ Sell here in the chat': '✍️ እዚሁ ቻት ውስጥ ይሽጡ',
  '🛒 See all in the app': '🛒 ሁሉንም በአፑ ይመልከቱ',
};

// Lines with numbers or names in them.
const PATTERNS = [
  [/^🔎 <b>Any car<\/b> {2}· {2}3 of 3$/, '🔎 <b>ማንኛውም መኪና</b>  ·  3/3'],
  [/^🚗 <b>Selam (.+), welcome to Mekina360<\/b>$/, '🚗 <b>ሰላም $1፣ እንኳን ወደ Mekina360 በደህና መጡ</b>'],
  [/^🟢 (\S+) cars for sale · (\S+) for rent$/, '🟢 $1 መኪኖች ለሽያጭ · $2 ለኪራይ'],
  [/^(🔎 <b>.+<\/b>) {2}· {2}(\d) of 3$/, '$1  ·  $2/3'],
  [/^🏷 <b>(.+)<\/b>: which model\?$/, '🏷 <b>$1</b>: የትኛው Model?'],
  [/^📍 <b>(.+)<\/b> saved\. Change it any time with \/city\.$/, '📍 <b>$1</b> ተቀምጧል። በ/city መቀየር ይችላሉ።'],
  [/^Photo (\d+) added\. That’s the maximum\. Send more or tap ✅ Done with photos\.$/, 'ፎቶ $1 ተጨምሯል። ይህ ከፍተኛው ነው። «✅ ፎቶዎቹን ጨርሻለሁ» ይጫኑ።'],
  [/^Photo (\d+) added\. Send more or tap ✅ Done with photos\.$/, 'ፎቶ $1 ተጨምሯል። ተጨማሪ ይላኩ ወይም «✅ ፎቶዎቹን ጨርሻለሁ» ይጫኑ።'],
  [/^That’s the maximum of (\d+) photos\. Tap ✅ Done with photos\.$/, 'ከፍተኛው $1 ፎቶ ነው። «✅ ፎቶዎቹን ጨርሻለሁ» ይጫኑ።'],
  [/^Add at least (\d+) photos first \((\d+) so far\)\.$/, 'መጀመሪያ ቢያንስ $1 ፎቶ ይጨምሩ (እስካሁን $2)።'],
  [/^📂 (.+)$/, null], // category names stay as they are
  [/^Code: <b>(\d+)<\/b>$/, 'ኮድ: <b>$1</b>'],
  [/^🚀 Your listing is featured for (\d+) days\.$/, '🚀 ማስታወቂያዎ ለ$1 ቀናት ተመራጭ ሆኗል።'],
  [/^📘 Typical price for this car: (.+)\.$/, '📘 የዚህ መኪና የተለመደ ዋጋ: $1።'],
  [/^Questions\? (@\S+)$/, 'ጥያቄ አለዎት? $1'],
  [/^⭐ Your Broker Pro plan is active for (\d+) days: no daily listing limit and the Pro badge\.$/, '⭐ የBroker Pro እቅድዎ ለ$1 ቀናት ገቢር ሆኗል፡ የዕለት ገደብ የለም፣ የPro ምልክትም አለዎት።'],
  [/^✅ Payment received for request #(\d+)\. We’ll take it from here\.$/, '✅ ለጥያቄ #$1 ክፍያዎ ደርሶናል። ቀሪውን እኛ እንከታተላለን።'],
  [/^❌ We couldn’t confirm your payment of (.+) \((.+)\)\.$/, '❌ የ$1 ክፍያዎን ($2) ማረጋገጥ አልቻልንም።'],
  [/^Reason: (.+)$/, 'ምክንያት: $1'],
];

// Callback answers (the small pop-up after a tap).
const ANSWERS = {
  'Choose again': 'እንደገና ይምረጡ', 'Searching…': 'እየፈለግን ነው…', 'Sending…': 'እየላክን ነው…', 'Saved': 'ተቀምጧል', 'Skipped': 'ተዘሏል',
  Cancelled: 'ተሰርዟል', 'Cancelled.': 'ተሰርዟል።', 'This step has expired. Tap ➕ Sell to start again.': 'ይህ ደረጃ አልፏል። እንደገና ለመጀመር ➕ ሽጥ ይጫኑ።',
  'Something went wrong. Try again.': 'የሆነ ችግር ተፈጥሯል። እንደገና ይሞክሩ።', 'Register first: share your phone number.': 'መጀመሪያ ይመዝገቡ፡ ስልክ ቁጥርዎን ያጋሩ።',
  'We can’t see you in the channel yet. Join it, then tap again.': 'እስካሁን በቻናሉ ውስጥ አላየንዎትም። ይቀላቀሉና እንደገና ይጫኑ።', 'Thanks for joining!': 'ስለተቀላቀሉ እናመሰግናለን!',
  'Marked as sold': 'እንደተሸጠ ተመዝግቧል', Deleted: 'ተሰርዟል', Kept: 'ተቀምጧል', 'Not found': 'አልተገኘም',
};

export function amLine(line) {
  if (LINES[line] !== undefined) return LINES[line];
  for (const [re, to] of PATTERNS) {
    if (re.test(line)) return to === null ? line : line.replace(re, to);
  }
  return line;
}
export const amText = (text) => (typeof text === 'string' ? text.split('\n').map(amLine).join('\n') : text);
export const amButton = (label) => BUTTONS[label] ?? label;
export const amAnswer = (text) => ANSWERS[text] ?? amText(text);
// Translate a whole Telegram call for an Amharic reader. Callback data, commands and links never change.
export function amCall(method, body) {
  const b = { ...body };
  if (typeof b.text === 'string') b.text = method === 'answerCallbackQuery' ? amAnswer(b.text) : amText(b.text);
  if (typeof b.caption === 'string') b.caption = amText(b.caption);
  const kb = b.reply_markup?.inline_keyboard;
  if (kb) b.reply_markup = { ...b.reply_markup, inline_keyboard: kb.map((r) => r.map((x) => ({ ...x, text: amButton(x.text) }))) };
  // Real bottom keyboards keep their text (tapping sends it as a message the bot reads), except
  // the share-number button, which sends a contact.
  const rk = b.reply_markup?.keyboard;
  if (rk) b.reply_markup = { ...b.reply_markup, keyboard: rk.map((r) => r.map((x) => (typeof x === 'object' && x.request_contact ? { ...x, text: amButton(x.text) } : x))) };
  return b;
}
