// Amharic for the app. Only what people need to find their way: tabs, buttons, questions, headings,
// form labels and short help. Car names, specs (Make, Model, km, kW), prices and brand names stay in
// English, the way Ethiopian car channels write them. Any text not listed here stays English, so the
// result is the familiar Amharic-with-English mix.
const KEY = 'mekina360:lang';
let lang = (() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } })();

export const getLang = () => lang;
export const langChosen = () => !!lang;
export function setLang(l) {
  lang = l === 'am' ? 'am' : 'en';
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  document.documentElement.lang = lang;
}
if (lang) document.documentElement.lang = lang;

const AM = {
  // tabs and header
  Buy: 'ግዢ', Rent: 'ኪራይ', Sell: 'ሽያጭ', Saved: 'የተቀመጡ', Me: 'የእኔ',
  'Buy a car': 'መኪና ይግዙ', 'Rent a car': 'መኪና ይከራዩ', 'Price guide': 'የዋጋ መመሪያ', 'Car valuation': 'የመኪና ግምት',
  'Sell your car': 'መኪናዎን ይሽጡ', 'Log in': 'ይግቡ', Back: 'ተመለስ',

  // home / search
  Driver: 'ሹፌር', Any: 'ማንኛውም', 'Self-drive': 'ራስዎ የሚነዱ', 'With driver': 'ከሹፌር ጋር', 'Driver optional': 'ሹፌር በምርጫ',
  Search: 'ፈልግ', 'Reviewed listings': 'የተገመገሙ ማስታወቂያዎች', 'Verified sellers': 'የተረጋገጡ ሻጮች',
  'What’s my car worth?': 'መኪናዬ ስንት ያወጣል?', 'A price range in seconds, from real listings and sales.': 'ከእውነተኛ ማስታወቂያዎችና ሽያጮች በሰከንዶች የዋጋ ግምት።',
  'Typical prices by make, model, year and mileage.': 'በMake፣ Model፣ ዓመትና ኪሎ ሜትር የተለመዱ ዋጋዎች።',
  'Loan and running costs': 'ብድርና የመኪና ወጪ', 'Monthly payments, fuel and charging costs.': 'ወርሃዊ ክፍያ፣ የነዳጅና የቻርጅ ወጪ።',
  'Sell your car, free': 'መኪናዎን በነፃ ይሽጡ', 'Post in two minutes. It goes to the app and the channel.': 'በሁለት ደቂቃ ይለጥፉ። በአፑና በቻናሉ ላይ ይወጣል።',
  'Clear all': 'ሁሉንም አጥፋ', All: 'ሁሉም', 'Recently viewed': 'በቅርቡ ያዩዋቸው', 'Because you viewed': 'ስላዩት የሚመስሉ',
  Sort: 'ደርድር', 'Best match': 'ተስማሚ', 'Newest listings': 'አዲስ ማስታወቂያዎች', 'Newest cars (year)': 'አዲስ ሞዴሎች (ዓመት)', 'Lowest mileage': 'ዝቅተኛ ኪሎ ሜትር',
  'Lowest price': 'ዝቅተኛ ዋጋ', 'Highest price': 'ከፍተኛ ዋጋ',
  'Rent out my car': 'መኪናዬን አከራይ', 'Show more cars': 'ተጨማሪ መኪናዎች', 'Earn from your car': 'በመኪናዎ ገቢ ያግኙ',
  'Rent out your car on Mekina360, free': 'መኪናዎን በMekina360 በነፃ ያከራዩ', City: 'ከተማ', 'All cities': 'ሁሉም ከተሞች', 'Browse by make': 'በMake ይምረጡ',
  Delivery: 'ማድረስ', Airport: 'አየር ማረፊያ', 'Duty paid': 'ቀረጥ የተከፈለ', Electric: 'ኤሌክትሪክ', 'Load more': 'ተጨማሪ', Filters: 'ማጣሪያ',
  Clear: 'አጥፋ', 'Show results': 'ውጤቶችን አሳይ', 'Sort by': 'ደርድር', 'For you': 'ለእርስዎ', 'Year from': 'ዓመት ከ', 'Year to': 'ዓመት እስከ',
  'Mileage up to (km)': 'ኪሎ ሜትር እስከ (km)', Gearbox: 'ማርሽ', Fuel: 'ነዳጅ', Area: 'ሰፈር', 'Delivers the car': 'መኪናውን ያደርሳል',
  'Bole airport pickup': 'ከቦሌ አየር ማረፊያ መቀበል', 'Verified owners only': 'የተረጋገጡ ባለቤቶች ብቻ', 'Duty paid only': 'ቀረጥ የተከፈለ ብቻ',
  'Battery health at least (%)': 'የባትሪ ጤና ቢያንስ (%)', 'Range at least (km)': 'Range ቢያንስ (km)', 'Body type': 'የመኪና አይነት', 'Any body type': 'ማንኛውም አይነት', 'Any type': 'ማንኛውም አይነት', 'No limit': 'ገደብ የለም',

  'Search by make, model or year': 'በMake፣ Model ወይም ዓመት ይፈልጉ', 'Search, e.g. Prado, minibus': 'ይፈልጉ፣ ለምሳሌ Prado, minibus', 'Any price': 'ማንኛውም ዋጋ', 'Any daily price': 'ማንኛውም የቀን ዋጋ',
  'Selling?': 'ሊሸጡ ነው?', 'Find out what your car is worth in seconds': 'መኪናዎ ስንት እንደሚያወጣ በሰከንዶች ይወቁ', 'Value my car': 'መኪናዬን አስገምት',
  'Tell brokers what you want': 'ለደላሎች የሚፈልጉትን ይንገሩ', 'Verified brokers': 'የተረጋገጡ ደላሎች', 'EV chargers': 'EV ቻርጀሮች', 'My requests': 'ጥያቄዎቼ',

  // cards and badges
  Negotiable: 'ድርድር አለው', 'Fixed price': 'ቋሚ ዋጋ', Featured: 'ተመራጭ', Sold: 'ተሽጧል', Verified: 'የተረጋገጠ', Broker: 'ደላላ', 'Verified broker': 'የተረጋገጠ ደላላ',
  'In review': 'በግምገማ ላይ', Live: 'ወጥቷል', Rejected: 'ተቀባይነት አላገኘም', Removed: 'ተወግዷል', Paused: 'ቆሟል', Draft: 'ረቂቅ', Waiting: 'በመጠባበቅ ላይ',
  Accepted: 'ተቀባይነት አግኝቷል', Declined: 'ውድቅ ሆኗል', Cancelled: 'ተሰርዟል', New: 'አዲስ', Done: 'ተጠናቋል', 'In progress': 'በሂደት ላይ', Countered: 'ተቃራኒ ዋጋ ቀርቧል',

  // listing page
  Accept: 'ተቀበል', Decline: 'አትቀበል', Call: 'ይደውሉ', Message: 'መልዕክት', 'Message seller': 'ሻጩን ያነጋግሩ', 'Message owner': 'ባለቤቱን ያነጋግሩ',
  Share: 'አጋራ', Report: 'ሪፖርት', Edit: 'አስተካክል', Delete: 'ሰርዝ', 'Mark sold': 'እንደተሸጠ ምልክት አድርግ', Pause: 'አቁም', Resume: 'ቀጥል', Repost: 'እንደገና ለጥፍ',
  Restore: 'መልስ', Cancel: 'ሰርዝ', Description: 'መግለጫ', Offers: 'የቀረቡ ዋጋዎች', 'Typical price': 'የተለመደ ዋጋ', 'Asking prices': 'የተጠየቁ ዋጋዎች', 'Sold prices': 'የተሸጡበት ዋጋ',
  'Manage your listing': 'ማስታወቂያዎን ያስተዳድሩ', 'Send booking request': 'የኪራይ ጥያቄ ላክ', 'Cancel booking': 'ቦታ ማስያዣውን ሰርዝ', 'Already booked': 'ተይዟል',
  'Estimated total': 'ግምታዊ ድምር', 'For rent': 'ለኪራይ', 'Watch the video': 'ቪዲዮውን ይመልከቱ', 'Send report': 'ሪፖርት ላክ', 'Similar cars': 'ተመሳሳይ መኪኖች',
  'Book this car': 'ይህን መኪና ይከራዩ', 'Report this listing': 'ይህን ማስታወቂያ ሪፖርት ያድርጉ', 'Mark as sold': 'እንደተሸጠ ምልክት አድርግ', 'Seller’s phone': 'የሻጩ ስልክ',
  'Listing not available': 'ማስታወቂያው የለም', 'Your offer (birr)': 'የእርስዎ ዋጋ (ብር)', 'Message (optional)': 'መልዕክት (አማራጭ)', 'Message to the owner (optional)': 'ለባለቤቱ መልዕክት (አማራጭ)',
  'Final price (birr)': 'የመጨረሻ ዋጋ (ብር)', 'Details (optional)': 'ዝርዝር (አማራጭ)', From: 'ከ', 'Key details': 'ዋና ዝርዝሮች', 'Pick me up at Bole airport': 'ከቦሌ አየር ማረፊያ ተቀበሉኝ',
  'Make an offer': 'ዋጋ ያቅርቡ', 'Send offer': 'ዋጋ ላክ', Save: 'አስቀምጥ', 'Request at this price': 'በዚህ ዋጋ ይጠይቁ',

  // offers
  Counter: 'ተቃራኒ ዋጋ', 'Send counter': 'ተቃራኒ ዋጋ ላክ', Withdraw: 'መልስ', 'See seller contact': 'የሻጩን አድራሻ ይመልከቱ', 'Your counter (birr)': 'የእርስዎ ተቃራኒ ዋጋ (ብር)', 'Counter-offer': 'ተቃራኒ ዋጋ',

  // saved
  'Nothing saved yet': 'እስካሁን የተቀመጠ የለም', 'Tap Save on any listing to keep it here.': 'ማስታወቂያ ላይ «አስቀምጥ» ሲጫኑ እዚህ ይቀመጣል።',
  'We message you when the price of a saved car drops.': 'የተቀመጠ መኪና ዋጋ ሲቀንስ መልዕክት እንልክልዎታለን።',

  // login
  'Log in with Telegram': 'በTelegram ይግቡ', 'Yes, log me in': 'አዎ፣ አስገባኝ', 'Your code': 'የእርስዎ ኮድ', 'Try again': 'እንደገና ይሞክሩ',
  'Install app': 'አፑን ይጫኑ', 'Install the app': 'አፑን ይጫኑ', 'Get the Mekina360 app': 'የMekina360 አፑን ያግኙ', Install: 'ጫን',

  // me
  'Welcome to Mekina360': 'እንኳን ወደ Mekina360 በደህና መጡ', 'My public profile': 'የእኔ ገፅ', 'Loan and running-cost calculators': 'የብድርና የወጪ ማስያ',
  'Garages for electric cars': 'የኤሌክትሪክ መኪና ጋራዦች', 'Clear my browsing history': 'የፍለጋ ታሪኬን አጥፋ', 'Contact support': 'እርዳታ ያግኙ', 'Log out': 'ውጣ',
  'Verified seller': 'የተረጋገጠ ሻጭ', 'Phone verified': 'ስልክ ተረጋግጧል', 'Phone not verified': 'ስልክ አልተረጋገጠም', 'Open the bot': 'ቦቱን ክፈት', 'Open in Telegram': 'በTelegram ክፈት',
  'My listings': 'የእኔ ማስታወቂያዎች', Active: 'ንቁ', 'Sell your first car': 'የመጀመሪያ መኪናዎን ይሽጡ', 'Edit to resubmit': 'አስተካክለው እንደገና ይላኩ',
  'My payments': 'ክፍያዎቼ', Language: 'ቋንቋ',

  // sell form
  'What are you selling?': 'ምን ይሸጣሉ?', 'Edit listing': 'ማስታወቂያውን አስተካክል', 'Rent out your car': 'መኪናዎን ያከራዩ', 'Is it available and in your name?': 'አለ? በእርስዎ ስም ነው?', 'For you': 'ለእርስዎ',
  'Verify your phone to sell': 'ለመሸጥ ስልክዎን ያረጋግጡ', 'Rent out': 'አከራይ', 'Not sure what to ask? Get a free valuation': 'ስንት እንደሚጠይቁ አላወቁም? ነፃ ግምት ያግኙ',
  Photos: 'ፎቶዎች', 'Suggested photos': 'የሚመከሩ ፎቶዎች', Cover: 'ዋና', Title: 'ርዕስ', 'The car': 'መኪናው', Year: 'ዓመት', Battery: 'ባትሪ',
  Colour: 'ቀለም', 'Number of owners': 'የባለቤቶች ብዛት', 'Plate region': 'የሰሌዳ ክልል', Choose: 'ይምረጡ', 'Papers and history': 'ሰነዶችና ታሪክ',
  'Customs duty': 'ቀረጥ', 'Libre (ownership booklet)': 'ሊብሬ', 'Accident history': 'የአደጋ ታሪክ', 'Service history': 'የሰርቪስ ታሪክ',
  'Rental prices': 'የኪራይ ዋጋ', 'Per day': 'በቀን', 'Per week': 'በሳምንት', 'Per month': 'በወር', Optional: 'አማራጭ', 'I can deliver the car': 'መኪናውን ማድረስ እችላለሁ',
  'Delivery fee (birr)': 'የማድረሻ ክፍያ (ብር)', 'Minimum days': 'ዝቅተኛ ቀናት', 'Deposit (birr, optional)': 'ቅድመ ክፍያ (ብር፣ አማራጭ)', 'Rules for renters (optional)': 'ለተከራዮች ደንቦች (አማራጭ)',
  Location: 'አድራሻ', 'Price and location': 'ዋጋና አድራሻ', 'Price (birr)': 'ዋጋ (ብር)', 'Price type': 'የዋጋ አይነት', 'Title (optional)': 'ርዕስ (አማራጭ)',
  'Video link (optional)': 'የቪዲዮ ሊንክ (አማራጭ)', 'Show my phone number to buyers': 'ስልኬን ለገዢዎች አሳይ', 'Number of seats': 'የወንበር ብዛት', 'Engine size': 'የሞተር መጠን',
  'Send for review': 'ለግምገማ ላክ', 'Save changes': 'ለውጦቹን አስቀምጥ', 'Mileage (km)': 'ኪሎ ሜትር (km)',

  // payments
  'Pay to this account': 'ወደዚህ አካውንት ይክፈሉ', 'Our accounts': 'የእኛ አካውንቶች', Copy: 'ቅዳ', Copied: 'ተቀድቷል',
  'Upload payment screenshot': 'የክፍያ ስክሪንሾት ይጫኑ', 'Send for confirmation': 'ለማረጋገጫ ላክ', 'Waiting for confirmation': 'ማረጋገጫ በመጠባበቅ ላይ',
  'Payment confirmed': 'ክፍያው ተረጋግጧል', 'Payment not confirmed': 'ክፍያው አልተረጋገጠም', 'Reference number (optional)': 'የማጣቀሻ ቁጥር (አማራጭ)',
  'Pay online': 'በኦንላይን ይክፈሉ', 'Pay now': 'አሁን ይክፈሉ', 'Change screenshot': 'ስክሪንሾቱን ቀይር',
  'Feature my listing': 'ማስታወቂያዬን ተመራጭ አድርግ', 'Broker Pro': 'Broker Pro',

  // gates
  'Join the channel to continue': 'ለመቀጠል ቻናሉን ይቀላቀሉ', 'Join the Mekina360 channel': 'የMekina360 ቻናልን ይቀላቀሉ', 'I’ve joined': 'ተቀላቅያለሁ',
  'Register with your phone number': 'በስልክ ቁጥርዎ ይመዝገቡ', 'Share my phone number': 'ስልኬን አጋራ', 'I’ve shared it': 'አጋርቻለሁ',
  'Could not connect. Check your internet and try again.': 'መገናኘት አልተቻለም። ኢንተርኔትዎን ያረጋግጡና እንደገና ይሞክሩ።',
};

// Translate a piece of interface text. Anything not in the list comes back unchanged.
export function t(s) {
  if (lang !== 'am' || typeof s !== 'string') return s;
  return AM[s] ?? s;
}
