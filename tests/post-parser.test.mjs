// Reading real-style Ethiopian car posts.
import { parsePost } from '../lib/postParser.js';
import { DEFAULT_MAKES, DEFAULT_PLATE_REGIONS } from '../lib/cars.js';
const s = { makes: DEFAULT_MAKES, plate_regions: DEFAULT_PLATE_REGIONS };
let fails = 0, checks = 0;
const T = (name, text, want) => {
  const got = parsePost(text, s);
  const bad = Object.entries(want).filter(([k, v]) => got[k] !== v);
  checks += Object.keys(want).length; fails += bad.length;
  console.log(bad.length ? `  ✗ ${name}: ${bad.map(([k, v]) => `${k} want ${v} got ${got[k]}`).join('; ')}` : `  ✓ ${name}`);
};
T('labelled BYD', `Make:BYD\nModel:Yuan Up Smart\nYear:2025\nBody Type: Hatchback\nSeats:5\nEngine:30KW 174HP\nBattery Capacity:45.12KWh\nDrive Type:Single Motor FWD\nTransmission:Automatic\nMileage:11,000 Kms\nTop Speed: 160KM/H\nFuel:Electric\nRange:401KM`,
  { brand: 'BYD', model: 'Yuan Up', _trim: 'Smart', year: 2025, mileage: 11000, range_km: 401, battery_kwh: 45.12, fuel: 'electric', transmission: 'automatic', drive: '2wd' });
T('VW cash + bank loan', `Make:- Volswagen\nModel:- id6 cross pro\nBattery capacity:- 84.8KW/h\nDrive type:- RWD\nFuel:- Electric\nRange:- 601KM\nPlate:- Cxxxxx\nMileage:- 25,000kms\nBrand New\nCash:- 5,800,000 birr\nBank:- 1,700,000 birr\nTotally:- 7,500,000 birr`,
  { brand: 'Volkswagen', model: 'ID.6', year: undefined, mileage: 25000, range_km: 601, battery_kwh: 84.8, price: 7500000, _bank: 1700000 });
T('cash + bank without total', `BYD Song Plus 2024\nCash 4,000,000\nBank 2,500,000`, { model: 'Song Plus', price: 6500000, _bank: 2500000 });
T('cash price vs bank price', `𝗖𝗵𝗮𝗻𝗴𝗮𝗻 𝗤𝟬𝟱 𝗘𝗩 506 Km Edition\n50/50 bank option\nYear 2026\nRange 506 km\nCash price 5,750,000\nBank price 6.500.000`, { brand: 'Changan', model: 'Q05', year: 2026, range_km: 506, price: 5750000 });
T('Yunap misspelt, price in millions', `Yunap 50%\nmodel 2026\nPrice 6.2\nKashe 3.1\nBank 3.1`, { brand: 'BYD', model: 'Yuan Up', year: 2026, price: 6200000 });
T('Song Plus with commission', `Make: BYD\nModel: Song Plus 5G\nYear: 2025\nMileage: 8,000 km\nPrice: 7.7 Million Birr Negotiable\nCommission 2%`, { model: 'Song Plus', year: 2025, mileage: 8000, price: 7700000, negotiable: true });
T('Amharic Vitz', `🚗 ቶዮታ ቪትዝ 2014 ሞዴል\nአውቶማቲክ | ቤንዚን\n98,000 ኪ.ሜ\nቀረጥ የተከፈለ፣ ሊብሬ አለው\nቀለም: ነጭ\nዋጋ: 1.45 ሚሊዮን ለድርድር\nቦሌ`,
  { brand: 'Toyota', model: 'Vitz', year: 2014, mileage: 98000, price: 1450000, transmission: 'automatic', fuel: 'petrol', duty: 'paid', libre: 'yes', color: 'White', negotiable: true, area: 'Bole' });
T('model only, Amharic', `ዲዛየር 2019 ማንዋል 45k km ዋጋ 1,250,000 ብር`, { brand: 'Suzuki', model: 'Dzire', year: 2019, mileage: 45000, price: 1250000, transmission: 'manual' });
T('Ethiopian calendar year', `Corolla 2007 ዓ.ም ሞዴል\nPrice 2.1M`, { brand: 'Toyota', model: 'Corolla', year: 2015, price: 2100000 });
T('Seagull new', `New BYD Seagull 2025 flying edition, brand new 0 km, 305 km full charge. 3.6M birr`, { brand: 'BYD', model: 'Seagull', year: 2025, mileage: 0, range_km: 305, price: 3600000, fuel: 'electric' });
T('Nammi', `New Dongfeng Nammi 01 42.3 kWh 430 Max 2025 White\nFull charge 430km\nETB 4,400,000`, { brand: 'Dongfeng', model: 'Nammi 01', year: 2025, battery_kwh: 42.3, range_km: 430, color: 'White' });
T('Leopard 3 misspelt', `Lepard-3 2026/7 ultra 4WD 8,490,000`, { brand: 'BYD', model: 'Leopard 3', year: 2026, drive: '4wd', price: 8490000 });
T('ID.4 Crozz', `VW ID4 crozz pro 2023, 20,000km, 520km range, 5.9 ሚሊየን`, { brand: 'Volkswagen', model: 'ID.4', mileage: 20000, range_km: 520, price: 5900000, year: 2023 });
T('Aion Y', `GAC AION Y plus 2024 for sale. 15000 km. Price 4.1M negotiable. Location: CMC`, { brand: 'GAC', model: 'Aion Y', mileage: 15000, price: 4100000, area: 'CMC', negotiable: true });
T('Deepal S07', `Deepal S07 2024 EV ⚡ 620km range 6,800,000 ብር`, { brand: 'Changan', model: 'Deepal S07', range_km: 620, price: 6800000 });
T('BenBen', `Changan benben e-star 2023 ኤሌክትሪክ 1.8 ሚሊዮን`, { brand: 'Changan', model: 'BenBen E-Star', price: 1800000, fuel: 'electric' });
T('E2 needs make', `BYD E2 2025 gray 43 kWh 3.2M`, { brand: 'BYD', model: 'E2', battery_kwh: 43, price: 3200000 });
T('Seal without make is not a model', `Seal of quality! Toyota Rav4 2018 2.5L, 80,000 km, duty free, 4.8M`, { brand: 'Toyota', model: 'RAV4', year: 2018, engine_size: '2.5 L', mileage: 80000, duty: 'free', price: 4800000 });
T('Land Cruiser V8', `Land cruiser v8 2012 diesel 4x4 320,000km 14.5 million`, { brand: 'Toyota', model: 'Land Cruiser V8', fuel: 'diesel', drive: '4wd', mileage: 320000, price: 14500000, year: 2012 });
T('Hilux Amharic', `ሃይሉክስ 2016 ናፍጣ ዋጋ 5,500,000 ብር ከቀረጥ ነፃ`, { brand: 'Toyota', model: 'Hilux', fuel: 'diesel', price: 5500000, duty: 'free', year: 2016 });
T('Xiaomi SU7', `Xiaomi SU7 Max 2025 brand new 800km range 12M`, { brand: 'Xiaomi', model: 'SU7', _trim: 'Max', price: 12000000, range_km: 800, mileage: 0 });
T('Wuling Mini', `wuling mini ev 2023 120km full charge 1.1 ሚሊዮን ለድርድር`, { brand: 'Wuling', model: 'Hongguang Mini EV', range_km: 120, price: 1100000, negotiable: true });
T('phone not a price', `Picanto 2015 ዋጋ 1.3M 0911223344`, { brand: 'Kia', model: 'Picanto', price: 1300000, year: 2015 });
T('Sealion 06', `New BYD Sealion 06 EV 2025 Silver 520 km`, { model: 'Sealion 06', color: 'Silver', range_km: 520 });
T('bZ4X', `Toyota Bz4x 2024 6,800,000`, { brand: 'Toyota', model: 'bZ4X', price: 6800000, fuel: 'electric' });
T('price labelled without unit', `Atos 2010\nዋጋ - 850,000`, { brand: 'Hyundai', model: 'Atos', price: 850000, year: 2010 });
T('year not mistaken for mileage', `2020 Suzuki Swift 2020 model, 60000 km, 2.2 million`, { year: 2020, mileage: 60000, price: 2200000, model: 'Swift' });
T('thousand birr in Amharic', `Bajaj 2019 ዋጋ 450 ሺ`, { brand: 'Bajaj', price: 450000 });
T('dots as separators', `Make.. Hyundai\nModel.. Creta\nYear.. 2021\nTransmission.. Automatic\nMileage.. 35,000 Kms\nPrice.. 6.000.000 Million Birr\nCommission 2%`, { brand: 'Hyundai', model: 'Creta', year: 2021, mileage: 35000, price: 6000000, transmission: 'automatic' });
T('8.290 Million', `Make:BYD\nModel:Sealion 06 Ev Smart\nYear:2025/12\nBattery Capacity: 87KWh\nTop Speed: 175KM/H\n💥Range:605 Kms\nMileage: 2,800 Kms\nPrice:  8.290 Million Birr\nCommission:2%`, { model: 'Sealion 06', year: 2025, battery_kwh: 87, range_km: 605, mileage: 2800, price: 8290000 });
T('3,500.000..Birr', `Make : Changan E-star\nModel : Benbez e-star\nYear : 2024\nFull Charged : 310KM\nMileage : Km00\nPrice : 3,500.000..Birr`, { brand: 'Changan', year: 2024, range_km: 310, price: 3500000 });
T('Highroof with dots', `Toyota........Highroof one door GL\nModel.........2021\nTransmission.....Manual\nMileage.........14,500Km\nPrice.........6,800,000 birr\nCommission.....2%`, { brand: 'Toyota', model: 'Hiace', year: 2021, mileage: 14500, price: 6800000, transmission: 'manual' });
T('dollars ignored', `Mitsubishi Pajero – 2015 Model\nMileage: 100,000 KM\nPrice : $24,000 dollar`, { model: 'Pajero', year: 2015, price: undefined });
T('5.650mil', `Nissan Arya 2023\n00km\nPrice 5.650mil`, { brand: 'Nissan', model: 'Ariya', price: 5650000, mileage: 0 });
T('Price total 6.2', `Make:Toyota\nModel: Front lander Hybrid\nYear:2024\nPrice Total 6.2`, { model: 'Frontlander', price: 6200000, fuel: 'hybrid' });
T('cash bank monthly', `Model:Tucson\nYear:2021\nMileage 67,000\nBANK 2,000,000\nCASH 4,000,000\nMONTHLY 67,000\nPrice: 6,000,000 Birr`, { model: 'Tucson', price: 6000000, mileage: 67000 });
T('Leopard 7', `2026 BYD Leopard 7 Titanium 4WD Ultra\nYears : 2026/7\nBattery Capacity: 35.6 kWh\nRange: 190KM\nPrice : 14,500.000..Birr`, { model: 'Leopard 7', year: 2026, price: 14500000, fuel: 'hybrid' });
console.log(fails ? `\n${fails} of ${checks} checks FAILED` : `\nAll ${checks} checks passed`);
