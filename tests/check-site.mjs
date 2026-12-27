import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const read = file => fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const i18nSource = read('js/i18n.js');
function languageContext(search='',saved='ko',blocked=false) {
  const context = {URL,URLSearchParams,location:{search,href:'https://example.test/index.html'+search},document:{documentElement:{},addEventListener(){},querySelectorAll(){return []},dispatchEvent(){}},localStorage:{getItem(){if(blocked)throw Error('blocked');return saved},setItem(){}},history:{replaceState(){}},CustomEvent:class {},window:{}};
  vm.runInNewContext(i18nSource,context);
  return context.window.I18n;
}
const api = languageContext('?lang=en','ko');
assert.equal(api.language,'en');
assert.equal(languageContext('','en').language,'en');
assert.equal(languageContext('?lang=invalid','ko').language,'ko');
assert.equal(languageContext('','en',true).language,'ko');
const messages = JSON.parse(i18nSource.match(/const messages = (\{[\s\S]*?\n\});/)[1]);
for (const [key,value] of Object.entries(messages)) {
  assert(value.en?.trim() && value.ko?.trim(),`Incomplete translation: ${key}`);
}
for (const file of ['index.html','hubertus.html','madison.html','madison-photos.html']) {
  const html = read(file);
  assert.equal((html.match(/data-language="en"/g)||[]).length,1,file);
  assert.equal((html.match(/data-language="ko"/g)||[]).length,1,file);
  assert(html.includes('js/i18n.js'),file);
  for(const [,key] of html.matchAll(/data-i18n(?:-[\w-]+)?="([\w]+)"/g)) assert(messages[key],`Missing ${key} in ${file}`);
  for(const [,script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(script,{filename:file});
}
for(const file of ['js/app.js','js/madison.js','js/stays.js','js/fund-data.js','js/area-map.js']) new vm.Script(read(file),{filename:file});
const catalogue = JSON.parse(vm.runInNewContext(read('js/stays.js')+';JSON.stringify({regions,stays})'));
assert.equal(catalogue.regions.length,4);
assert.equal(catalogue.stays.length,8);
assert.equal(new Set(catalogue.stays.map(stay=>stay.id)).size,catalogue.stays.length);
for (const area of catalogue.regions) assert(catalogue.stays.some(s=>s.region===area.id),area.id);
assert(catalogue.regions.filter(area=>catalogue.stays.filter(s=>s.region===area.id).length>=2).length>=3);
const sourceHosts = new Set(catalogue.stays.map(stay=>new URL(stay.url).hostname));
assert(sourceHosts.size>=4,'Research must include owner and manager sources beyond a single marketplace');
for (const stay of catalogue.stays) {
  assert(stay.capacity>=7,stay.id);
  assert.equal(stay.petPolicy?.status,'allowed',stay.id);
  assert(stay.petPolicy.detail.en && stay.petPolicy.detail.ko,stay.id);
  assert.equal(stay.petPolicy.checked,'2026-09-13');
  assert(stay.petPolicy.source===stay.url || stay.sources.some(source=>source.url===stay.petPolicy.source),`Missing visible policy source: ${stay.id}`);
  for (const url of [stay.url,stay.petPolicy.source,...stay.sources.map(source=>source.url)]) {
    assert.equal(new URL(url).protocol,'https:');
    assert(!new URL(url).hostname.endsWith('airbnb.com'),stay.id);
  }
  assert(stay.sourceName,stay.id);
  assert.equal(stay.rating,null,'Do not mix incompatible marketplace rating scales');
  for(const source of stay.sources) assert(source.label.en && source.label.ko);
  for(const lang of ['en','ko']) for(const key of ['fit','description','beds','check']) assert(stay.text[lang][key],`${stay.id} ${lang} ${key}`);
  assert(!/[가-힣]/.test(JSON.stringify(stay.text.en)),stay.id);
}
// The old research data is kept separately. The page only shows the booked house.
for (const source of [read('index.html'), read('js/app.js'), i18nSource]) {
  assert.doesNotMatch(source, /previous-stays|stay-list|dogs-only|area-controls|js\/stays\.js|renderStays|possible (?:places|stays)|where should we go|어디로 갈까요|숙소 후보/i);
}
assert.deepEqual([...read('index.html').matchAll(/<section id="([^"]+)"/g)].map(m=>m[1]),['ledger','spring','memories']);
// The restaurant menu links describe meal times. The old trip plans must stay off the page.
assert.doesNotMatch(read('index.html').replaceAll('lunch-dinner-menu','').replaceAll('all-day-breakfast-menu','')+read('js/app.js'),/leaflet|area-map|directions|itinerary|breakfast|maps\.google|hubertus\.html|madison\.html|trip-details|dinner|아침 식사|길찾기/i);
assert.match(read('index.html'),/id="viewer"/);
assert.match(read('index.html'), /id="memories"/);
for (const language of ['en','ko']) {
  assert.match(messages.springTitle[language], /Hubertus|휴버터스/);
  assert.match(messages.springGroup[language], /March 21–23, 2027|2027년 3월 21~23일/);
  assert.match(messages.leadingStatus[language], /booked|예약 완료/i);
}
const fundSource=read('js/fund-data.js');
const financial = JSON.parse(vm.runInNewContext(fundSource+'\n'+read('js/app.js')+';JSON.stringify({data,totals:calculateFund(data)})',{document:{addEventListener(){}}}));
const {data, totals} = financial;
const albums = vm.runInNewContext(fundSource+'\n'+read('js/app.js')+';data.trips.map(photosFor)',{document:{addEventListener(){}}});
assert.equal(albums[0].length,27);
assert.equal(albums[1].length,18);
const photoFiles=albums.flat().map(file=>'../assets/optimized/'+file.split('/').pop().replace(/\.(jpe?g|png)$/i,'.webp'));
assert.equal(new Set(photoFiles.map(file=>fs.readFileSync(new URL(file,import.meta.url)).toString('base64'))).size,45);

const previous = execFileSync('git', ['show','8b48c1d:js/fund-data.js'], {encoding:'utf8'});
const baseline = JSON.parse(vm.runInNewContext(previous + ';JSON.stringify(data)'));
// Retain the trip records and the original contributions. Only fill the previously
// unassigned months and extend the ledger through the family-approved cutoff.
assert.deepEqual(data.trips, baseline.trips);
assert.deepEqual(data.parties, baseline.parties);
assert.deepEqual(data.partiesShort, baseline.partiesShort);
assert.deepEqual(data.interest.slice(0, baseline.interest.length), baseline.interest);
assert.deepEqual(data.contributions.slice(0, 16), baseline.contributions.slice(0, 16));
baseline.contributions.forEach(({m,p}, i) => {
  assert.equal(data.contributions[i].m, m);
  p.forEach((credit,j) => assert(data.contributions[i].p[j] >= credit));
});
assert.deepEqual(data.contributions,Array.from({length:20},(_,i)=>({
  m:new Date(Date.UTC(2025,3+i,1)).toISOString().slice(0,7),p:[1,1,1]
})));
assert.equal(data.asOf,'2026-12-26');
assert.equal(data.monthlyAmount,50);
assert.deepEqual(data.monthsOff,['2026-12','2027-01']);
assert.deepEqual(totals.households,Array(3).fill({months:20,credited:100000,due:0}));
assert.equal(totals.balance,206726);
assert.equal(totals.balance,Math.round(data.savingsBalance*100));
assert.equal(totals.contributions,300000);
assert.equal(totals.expenses,98722);
assert.equal(totals.interest,5448);
const home = read('index.html');
assert.match(home, /class="family-photo" src="assets\/optimized\/family-hero.webp"/);
assert.match(home, /data-i18n-alt="familyPortrait"/);
const upcoming = home.split('<section id="spring"')[1].split('</section>')[0];
assert(!upcoming.includes('3d162984.jpg'));
const booking = 'https://www.booking.com/hotel/us/eclectic-hubertus-home-with-game-room-and-fire-pit.html';
assert(upcoming.includes('href="'+booking+'"'));
assert.doesNotMatch(upcoming, /mail\.google\.com|booking_id|confirmation_number|[?&]pin=/i);
const dining = upcoming.split('id="dining"')[1];
assert(dining);
const dates = upcoming.split('<dl class="trip-dates">')[1].split('</dl>')[0];
assert.match(dates, /datetime="2027-03-21"[^>]*data-i18n="sundayMeal"[\s\S]*?href="#fox-hounds">Fox &amp; Hounds/);
assert.match(dates, /datetime="2027-03-22T13:00:00-05:00"[^>]*data-i18n="mondayVisit"[\s\S]*?https:\/\/www\.holyhill\.com\/basilica\/general-information/);
assert.match(dining, /id="fox-hounds"[\s\S]*?foxandhoundsrestaurant\.com/);
assert.match(messages.sundayMeal.ko, /21일.*일.*저녁/);
assert.match(messages.sundayMeal.en, /Sunday.*21.*dinner/);
assert.match(messages.mondayVisit.ko, /22일.*월.*오후 1시/);
assert.match(messages.mondayVisit.en, /Monday.*22.*1:00 pm/);
for (const lang of ['en','ko']) assert.match(messages.holyHillBasilica[lang], /Holy Hill/);
for (const key of ['bildaTime','foxTime','sawmillTime']) {
  assert.match(messages[key].ko, /일.*월/);
  assert.match(messages[key].en, /Sun.*Mon/);
  assert.doesNotMatch(messages[key].en, /Tue/);
}
const miles = [...dining.matchAll(/data-miles="([\d.]+)"/g)].map(m=>Number(m[1]));
assert.deepEqual(miles,[2,2.4,5.8]);
assert(miles.every(distance=>distance>0 && distance<=10));
assert.equal(new Set([...dining.matchAll(/href="tel:(\+1\d{10})"/g)].map(m=>m[1])).size,3);
const places = [...dining.matchAll(/<li data-miles="[^"]+">([\s\S]*?)<\/li>/g)];
assert.equal(places.length,3);
for (const [i, [id, ko, en]] of [
  ['bilda', '치즈 피자', 'Cheese Pizza'],
  ['fox', '채소 파스타', 'Fresh Vegetable Pasta'],
  ['sawmill', '채소 오믈렛', 'Garden Veggie Omelet'],
].entries()) {
  const key = id+'Vegetarian';
  assert(places[i][1].includes('data-i18n="'+key+'"'));
  assert(messages[key].ko.includes(ko) && messages[key].en.includes(en));
}
assert(dining.includes('href="https://www.sawmill-inn.com/all-day-breakfast-menu"'));
assert(dining.includes('href="https://bildas-friess-lake-pub-market.local.site/s/order"'));
for (const host of ['www.friesslakepub.com','foxandhoundsrestaurant.com','www.sawmill-inn.com']) {
  assert(dining.includes('href="https://'+host+'/'));
}
for(const photo of ['2b9e72e4','99709226','9e5faba0']) assert(upcoming.includes('/'+photo+'.jpg'));
assert(upcoming.includes('$1,462.23') && upcoming.includes('data-i18n="houseFeatures"'));
assert.equal((home.match(/<img [^>]*media\.vrbo\.com/g)||[]).length,3);
const record = fs.readFileSync(new URL('../assets/optimized/balance-2026-12-26.png',import.meta.url));
assert.deepEqual([record.readUInt32BE(16),record.readUInt32BE(20)],[648,181]);
assert.match(home, /data-as-of="2026-12-26" data-cents="206726"/);
assert(!albums.some(album=>album[0].includes('family-hero')), 'Use distinct cover photos');
assert(albums[1].some(photo=>photo.includes('family-hero')), 'Keep the full portrait in the album');
assert(home.indexOf('id="ledger"') > 0 && home.indexOf('id="ledger"') < home.indexOf('id="spring"'));
assert(!home.includes('history-toggle') && !home.includes('pending-receipt'));
const activities=JSON.parse(vm.runInNewContext(read('js/madison.js')+';JSON.stringify(activities)',{I18n:{language:'en'},document:{addEventListener(){}}}));
assert.equal(activities.length,23);
assert(activities.every(a=>a.hoursEn&&!/[가-힣]/.test(a.hoursEn)));
console.log('PASS: all 4 pages bilingual, three home sections, booked Hubertus house, 3 nearby restaurants with vegetarian mains, 45 different photos, 23 translated schedules, reconciled $2,067.26 fund, and JavaScript syntax.');
