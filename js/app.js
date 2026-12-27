const money = cents => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(cents / 100);
const cents = value => Math.round(value * 100);
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const optimized = path => 'assets/optimized/' + path.split('/').pop().replace(/\.(jpe?g|png)$/i, '.webp');
const t = key => I18n.t(key);
const local = value => value[I18n.language];
const imgIdx = {};
const tripCopy = {
  madison: {en: {title:'Madison',date:'March 22–24, 2026'},ko:{title:'매디슨',date:'2026년 3월 22~24일'}},
  milwaukee: {en:{title:'Milwaukee',date:'March 27–28, 2025'},ko:{title:'밀워키',date:'2025년 3월 27~28일'}}
};
// Include the family pictures from the separate Madison gallery.
const madisonPhotos = [
  "assets/images/madison-photo-3.jpeg",
  "assets/images/madison-photo-6.jpeg",
  "assets/images/IMG_2124.jpeg",
  "assets/images/IMG_2122.jpeg",
  "assets/images/madison-photo-4.jpeg",
  "assets/images/IMG_2119.jpeg",
  "assets/images/madison-photo-1.jpeg",
  "assets/images/IMG_2121.jpeg",
  "assets/images/madison-photo-5.jpeg",
  "assets/images/madison-photo-7.jpeg",
  "assets/images/IMG_2107.jpeg",
  "assets/images/IMG_2125.jpeg",
  "assets/images/IMG_2130.jpeg",
  "assets/images/IMG_2132.jpeg",
  "assets/images/IMG_2134.jpeg",
  "assets/images/IMG_2135.jpeg",
  "assets/images/IMG_2136.jpeg",
  "assets/images/IMG_2137.jpeg"
];
// The four older Madison filenames contain the same photos as madison-new-1 through 4.
const photosFor = trip => trip.id === 'madison'
  ? [...madisonPhotos, ...trip.photos.filter(file => !/\/madison-[1-4]\.jpg$/.test(file))]
  : trip.id === 'milwaukee' ? [...trip.photos].sort((a,b) => Number(b.endsWith('/photo-3.jpg')) - Number(a.endsWith('/photo-3.jpg')))
  : trip.photos;

// The optimized images do not retain the camera's orientation metadata.
const displayAngle = file => {
  const name = file.split('/').pop().split('.')[0];
  if (['madison-photo-1','IMG_2132','photo-2'].includes(name)) return 180;
  if (['madison-photo-4','madison-photo-5','madison-photo-7','IMG_2107','photo-4','photo-1'].includes(name)) return 90;
  return 0;
};
function calculateFund(fund) {
  const monthly = cents(fund.monthlyAmount);
  const households = fund.parties.map((_, i) => {
    const months = fund.contributions.reduce((n, row) => n + row.p[i], 0);
    return {months, credited: months * monthly, due: (fund.contributions.length - months) * monthly};
  });
  const contributions = households.reduce((sum, row) => sum + row.credited, 0);
  const interest = fund.interest.reduce((sum, row) => sum + cents(row.amount), 0);
  const expenses = fund.trips.reduce((sum, trip) => sum + cents(trip.cost || 0), 0);
  return {households, contributions, interest, expenses, balance: contributions + interest - expenses};
}

function renderFund() {
  const totals = calculateFund(data);
  const lang = I18n.language === 'ko' ? 'ko-KR' : 'en-US';
  const formatDate = (value, options) => new Date(value).toLocaleDateString(lang, {...options, timeZone:'UTC'});
  const month = value => formatDate(value, {year:'numeric', month:'long'});
  const text = (id, value) => { document.getElementById(id).textContent = value; };
  for (const key of ['contributions','expenses','interest','balance']) text(key, money(totals[key]));
  // Use the bank image only for the exact statement date and reconciled amount.
  const record = document.getElementById('balance-record');
  const displayRecord = () => {
    const matches = record.naturalWidth > 0 && data.asOf === record.dataset.asOf
      && totals.balance === Number(record.dataset.cents) && totals.balance === cents(data.savingsBalance);
    document.getElementById('bank-link').hidden = !matches;
    if (!matches && document.getElementById('bank-viewer').open) document.getElementById('bank-viewer').close();
  };
  record.onload = displayRecord;
  record.onerror = displayRecord;
  displayRecord();
  const date = document.getElementById('ledger-date');
  date.dateTime = data.asOf;
  date.textContent = t('asOf').replace('{date}', formatDate(data.asOf, {dateStyle:'long'}));
  const current = totals.households.every(row => row.due === 0)
    && totals.balance === cents(data.savingsBalance);
  const dollars = value => I18n.language === 'ko'
    ? (value / 100).toLocaleString('ko-KR')+'달러' : money(value).replace(/\.00$/, '');
  const amount = totals.households[0].credited;
  text('paid-through', current ? t('fundCurrent')
    .replace('{amount}',dollars(amount))
    .replace('{start}', month(data.contributions[0].m))
    .replace('{month}', month(data.contributions.at(-1).m)) : '');
  const first = data.monthsOff[0], last = data.monthsOff.at(-1);
  const next = new Date(last);
  next.setUTCMonth(next.getUTCMonth() + 1);
  text('pause-dates', t('fundPause').replace('{first}', month(first)).replace('{last}', month(last)));
  text('resume-date', t('fundResume').replace('{next}', month(next)).replace('{rate}', dollars(cents(data.monthlyAmount))));
}

const arrow = direction => '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+(direction<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7')+'"/></svg>';
let activeTrip = null;
const houseAlbum = {id:'hubertus', photos:[]};
function controls(id, title) {
  const button = (dir, key) => `<button type="button" data-trip="${id}" data-direction="${dir}"
    aria-label="${escapeHTML(title+' · '+t(key))}">${arrow(dir)}</button>`;
  return button(-1, 'prevPhoto')+'<span aria-live="polite" aria-atomic="true"></span>'+button(1,'nextPhoto');
}
function refreshPhoto(trip) {
  const {id} = trip, index = imgIdx[id], photos = photosFor(trip);
  if (trip === houseAlbum) {
    const room = photos[index];
    const image = document.getElementById('viewer-image');
    image.className = '';
    image.style.removeProperty('--angle');
    image.src = room.querySelector('img').src;
    image.alt = room.querySelector('img').alt;
    document.getElementById('viewer-title').textContent = room.nextElementSibling.textContent;
    document.querySelector('#viewer-controls span').textContent = (index+1)+' / '+photos.length;
    return;
  }
  const visible = [document.getElementById('card-'+id)];
  if (activeTrip === trip) visible.push(document.getElementById('viewer'));
  const alt = local(tripCopy[id]).title+' · '+t('photo')+' '+(index+1);
  for (const container of visible) {
    const img = container.querySelector('img');
    img.alt = alt;
    const angle = displayAngle(photos[index]);
    img.style.setProperty('--angle', angle+'deg');
    img.classList.toggle('portrait-turn',angle===90);
    img.classList.toggle('album-cover',index===0);
    img.src = optimized(photos[index]);
    container.querySelector('.photo-controls span').textContent = (index+1)+' / '+photos.length;
  }
}
function cycleImg(trip, direction) {
  const length = photosFor(trip).length;
  imgIdx[trip.id] = (imgIdx[trip.id]+direction+length)%length;
  refreshPhoto(trip);
}
function openAlbum(trip) {
  const viewer = document.getElementById('viewer');
  activeTrip = trip;
  const title = trip === houseAlbum ? t('springTitle') : local(tripCopy[trip.id]).title;
  document.getElementById('viewer-title').textContent = title;
  document.getElementById('viewer-controls').innerHTML = controls(trip.id, title);
  document.getElementById('madison-album').hidden = trip.id !== 'madison';
  refreshPhoto(trip);
  viewer.showModal();
}
function renderTrips() {
  const grid = document.getElementById('trip-grid');
  grid.innerHTML = data.trips.map(trip=>{
    const {id} = trip, copy = local(tripCopy[id]);
    imgIdx[id] ??= 0;
    return `<article class="trip-card" id="card-${id}">
      <button class="cover" type="button" data-open="${id}" aria-label="${escapeHTML(copy.title+' · '+t('viewPhoto'))}">
        <img alt="" width="880" height="540" decoding="async">
      </button>
      <div class="caption">
        <div><h3>${escapeHTML(copy.title)}</h3><p>${escapeHTML(copy.date)}</p></div>
        <div class="photo-controls">${controls(id,copy.title)}</div>
      </div>
    </article>`;
  }).join('');
  data.trips.forEach(refreshPhoto);
  I18n.syncLinks();
}
function renderHome() {renderFund();renderTrips();}
document.addEventListener('DOMContentLoaded',()=>{
  renderHome();
  const viewer = document.getElementById('viewer');
  houseAlbum.photos = [...document.querySelectorAll('a.room')];
  houseAlbum.photos.forEach((room,index)=>room.addEventListener('click', event=>{
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    imgIdx.hubertus = index;
    openAlbum(houseAlbum);
  }));
  document.getElementById('bank-link').addEventListener('click',()=>document.getElementById('bank-viewer').showModal());
  document.getElementById('print-ledger').addEventListener('click', () => window.print());
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {open,trip,direction} = button.dataset;
    if (open) openAlbum(data.trips.find(item => item.id === open));
    if (direction) cycleImg(activeTrip || data.trips.find(item => item.id === trip), Number(direction));
  });
  document.getElementById('close-viewer').addEventListener('click',()=>viewer.close());
  viewer.addEventListener('close',()=>{activeTrip=null;});
  viewer.addEventListener('keydown',event=>{
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      cycleImg(activeTrip, event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  let start;
  viewer.addEventListener('touchstart',e=>{start=e.touches.length===1 ? e.touches[0] : null;},{passive:true});
  viewer.addEventListener('touchend',e=>{
    if (!start || !activeTrip) return;
    const dx = e.changedTouches[0].clientX-start.clientX;
    const dy = e.changedTouches[0].clientY-start.clientY;
    if (Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.5) cycleImg(activeTrip,dx<0?1:-1);
    start=null;
  },{passive:true});
});
document.addEventListener('languagechange',renderHome);
