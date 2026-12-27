const money = cents => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(cents / 100);
const cents = value => Math.round(value * 100);
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const optimized = path => 'assets/optimized/' + path.split('/').pop().replace(/\.(jpe?g|png)$/i, '.webp');
const t = key => I18n.t(key);
const local = value => value[I18n.language];
const translated = key => escapeHTML(t(key));
const external = ' target="_blank" rel="noopener noreferrer"';
const imgIdx = {};
const tripCopy = {
  madison: {en: {title:'Madison family vacation',date:'March 22–24, 2026'},ko:{title:'매디슨 가족 휴가',date:'2026년 3월 22–24일'}},
  milwaukee: {en:{title:'Milwaukee — where our fund began',date:'March 27–28, 2025',memory:'This is where our family travel fund began.'},ko:{title:'밀워키 — 계의 시작',date:'2025년 3월 27–28일',memory:'이곳에서 우리 가족 여행 계가 시작되었습니다'}}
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
  const date = document.getElementById('ledger-date');
  date.dateTime = data.asOf;
  date.textContent = t('asOf').replace('{date}', formatDate(data.asOf, {dateStyle:'long'}));
  const rate = I18n.language === 'ko' ? data.monthlyAmount : '$' + data.monthlyAmount;
  text('monthly-rate', t('monthlyDues').replace('{amount}', rate));
  const names = ['parents','joeFamily','domFamily'];
  const count = n => t('monthCount').replace('{count}', n);
  const sum = field => totals.households.reduce((value, row) => value + row[field], 0);
  document.getElementById('contribution-body').innerHTML = totals.households.map((row, i) =>
    `<tr><th scope="row">${translated(names[i])}</th><td>${count(row.months)}</td><td>${money(row.credited)}</td><td>${money(row.due)}</td></tr>`
  ).join('');
  text('credited-total', money(totals.contributions));
  text('due-total', money(sum('due')));
  const current = sum('due') === 0 && totals.balance === cents(data.savingsBalance);
  text('paid-through', current ? t('fundCurrent')
    .replace('{start}', month(data.contributions[0].m))
    .replace('{month}', month(data.contributions.at(-1).m)) : '');
  const first = data.monthsOff[0], last = data.monthsOff.at(-1);
  const next = new Date(last);
  next.setUTCMonth(next.getUTCMonth() + 1);
  text('pause-dates', t('fundPause').replace('{first}', month(first)).replace('{last}', month(last)));
  text('resume-date', t('fundResume').replace('{next}', month(next)));
}

const arrow = direction => '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+(direction<0?'M15 5l-7 7 7 7':'M9 5l7 7-7 7')+'"/></svg>';
function renderTrips() {
  const openNotes = [...document.querySelectorAll('.trip-details[open]')].map(el=>el.dataset.tripNotes);
  document.getElementById('trip-grid').innerHTML = data.trips.map(trip=>{
    const copy = local(tripCopy[trip.id]);
    imgIdx[trip.id] ??= 0;
    const index = imgIdx[trip.id];
    const activities = trip.activities ? [
      `<a href="https://milwaukeezoo.org"${external}>${I18n.language==='ko'?'밀워키 동물원':'Milwaukee Zoo'}</a>`,
      `<a href="https://maps.google.com/?q=Stone+Bowl+Grill+1958+N+Farwell+Ave+Milwaukee+WI"${external}>${I18n.language==='ko'?'스톤볼 그릴':'Stone Bowl Grill'}</a>`,
      I18n.language==='ko'?'동네 산책':'Neighborhood walks',
      `<a href="https://www.mitchellparkdomes.com/"${external}>${I18n.language==='ko'?'미첼 파크 돔스':'Mitchell Park Domes'}</a>`
    ].join(' · ') : '';
    return `<article class="trip-card"><div class="trip-image-container"><img id="image-${trip.id}" src="${optimized(trip.photos[index])}" alt="${escapeHTML(copy.title+' · '+t('photo')+' '+(index+1))}" width="1000" height="700" loading="lazy" decoding="async"><div class="photo-controls"><button type="button" data-trip="${trip.id}" data-direction="-1" aria-label="${escapeHTML(copy.title+' · '+t('prevPhoto'))}">${arrow(-1)}</button><span id="count-${trip.id}" aria-live="polite">${index+1} / ${trip.photos.length}</span><button type="button" data-trip="${trip.id}" data-direction="1" aria-label="${escapeHTML(copy.title+' · '+t('nextPhoto'))}">${arrow(1)}</button></div></div>
    <div class="trip-content"><h3>${escapeHTML(copy.title)}</h3><p class="trip-date">${escapeHTML(copy.date)}</p>${trip.cost?`<p class="trip-cost">${translated('lodgingCost')} ${money(cents(trip.cost))}</p>`:''}
    <div class="trip-links">${trip.id==='madison'?`<a href="madison-photos.html">${translated('galleryLink')}</a><a href="madison.html">${translated('guideLink')}</a>`:''}${trip.airbnb?`<a href="${trip.airbnb}"${external}>${translated('pastStay')}<span class="sr-only"> (${translated('newTab')})</span></a>`:''}</div>
    <details class="trip-details" data-trip-notes="${trip.id}" ${openNotes.includes(trip.id)?'open':''}><summary>${translated('tripNotes')}</summary><p>${escapeHTML(trip.address)}</p><a href="https://maps.google.com/?q=${encodeURIComponent(trip.address)}"${external}>${translated('map')}<span class="sr-only"> (${translated('newTab')})</span></a>${activities?`<p>${activities}</p>`:''}${copy.memory?`<p>${escapeHTML(copy.memory)}</p>`:''}</details></div></article>`;
  }).join('');
  document.querySelectorAll('[data-direction]').forEach(button=>button.addEventListener('click',()=>cycleImg(button.dataset.trip,Number(button.dataset.direction))));
  I18n.syncLinks();
}
function cycleImg(id,direction) {
  const trip = data.trips.find(trip=>trip.id===id);
  imgIdx[id] = (imgIdx[id]+direction+trip.photos.length)%trip.photos.length;
  const img = document.getElementById('image-'+id);
  img.src = optimized(trip.photos[imgIdx[id]]);
  img.alt = local(tripCopy[id]).title+' · '+t('photo')+' '+(imgIdx[id]+1);
  document.getElementById('count-'+id).textContent = (imgIdx[id]+1)+' / '+trip.photos.length;
}
function renderHome() {renderFund();renderTrips();}
document.addEventListener('DOMContentLoaded',()=>{
  renderHome();
  document.getElementById('print-ledger').addEventListener('click', () => window.print());
});
document.addEventListener('languagechange',renderHome);
