function dashboard(D) {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const S = D.series;
  const months = D.months.slice(D.months.indexOf('2021-01'));
  const n = months.length;
  const cut = values => values.slice(-n);
  const sum = values => values.reduce((total,value) => total+value, 0);
  const fmt = value => value == null ? 'Unavailable' : value.toLocaleString('en-US', {maximumFractionDigits:2});
  const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
  const color = i => `var(--c${i})`;
  const yearBefore = date => (Number(date.slice(0,4))-1)+date.slice(4);
  const previous = D.months.map(date => D.months.indexOf(yearBefore(date)));
  const divide = (value,prior) => value != null && prior > 0 ? value/prior : null;
  const combine = arrays => D.months.map((_,i) => arrays.every(a => a[i] != null) ? sum(arrays.map(a => a[i])) : null);
  const measure = (name,values,c) => ({name, raw:values, values:cut(values), c});
  const ransomware = measure('Ransomware victim claims', S.ransomware, color(1));
  const cves = measure('New CVEs', S.cves, color(2));
  const kev = measure('KEV additions', S.kev, color(3));
  const linked = measure('Ransomware-linked', S.kev_ransomware, color(4));
  linked.dash = true;
  const ramp = {'assist':'var(--assist)', 'semi-autonomous':'var(--semi)', 'autonomous':'var(--auto)'};
  const autonomy = Object.entries(ramp).map(([name,c]) => measure(name, S.autonomy[name], c));
  const aiCounts = combine(Object.values(S.autonomy));
  const ai = measure('Reported AI-enabled attacks (incl. suspected)', aiCounts, color(7));
  const sectors = Object.entries(S.sectors).map(([key,values],i) =>
    measure(key, values, key === 'Other' ? 'var(--other)' : color(i+1)));
  const marks = D.milestones.map(m => ({...m, i:months.indexOf(m.date.slice(0,7))})).filter(m => m.i >= 0);
  function table(heads,rows) {
    const headers = heads.map(s => `<th>${esc(s)}</th>`).join('');
    const body = rows.map(row => `<tr>${row.map(s => `<td>${esc(s)}</td>`).join('')}</tr>`).join('');
    return `<table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table>`;
  }
  const numbers = (heads,rows) => `<details><summary>Show as table</summary><div class="scroll">${table(heads,rows)}</div></details>`;
  const legend = entries => `<div class="legend">${entries.map(e => `<span class="${e.dash ? 'dashed' : ''}" style="--mark:${e.c}">${esc(e.name)}</span>`).join('')}</div>`;
  const link = (url,title) => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" rel="noopener">${esc(title)}</a>` : esc(title);
  $('#snapshot').textContent = 'Data snapshot: ' + D.fetched_at.slice(0,10);
  const endComplete = months[n-1] === D.partial_month ? n-1 : n;
  const recentMonths = new Set(months.slice(endComplete-12,endComplete));
  const recentCases = D.incidents.filter(item => recentMonths.has(item.date.slice(0,7)));
  $('#stats').innerHTML = [ransomware,cves,kev,ai].map(series => {
    const recent = series.values.slice(endComplete-12,endComplete), prior = series.values.slice(endComplete-24,endComplete-12);
    const total = recent.includes(null) ? null : sum(recent);
    const change = total == null || prior.includes(null) || !sum(prior) ? null : (total/sum(prior)-1)*100;
    const comparison = change == null ? 'Change unavailable' : `${change >= 0 ? '+' : ''}${Math.round(change)}% vs prior 12 months`;
    let share = '';
    if (series === ai && total) {
      const advanced = sum(autonomy.slice(1).flatMap(e => e.values.slice(endComplete-12,endComplete)));
      const mix = ['CONFIRMED','STRONG','SUSPECTED'].map(level =>
        recentCases.filter(item => item.confidence === level).length + ' ' + level.toLowerCase());
      share = `<small>${esc(mix.join(' / '))}</small><small>${esc(Math.round(100*advanced/total))}% semi-autonomous or autonomous</small>`;
    }
    return `<div class="tile" style="--mark:${series.c}">${esc(series.name)}<strong>${esc(fmt(total))}</strong><small>${esc(comparison)}</small>${share}</div>`;
  }).join('') + `<small class="period">Last 12 complete months (${esc(months[endComplete-12])} to ${esc(months[endComplete-1])}) compared with the 12 before.</small>`;
  $('#sources').innerHTML = Object.entries(D.sources).map(([name,source]) => {
    const date = source.fetched_at?.slice(0,10) || (name === 'FBI IC3' ? 'Fixed figures' : 'Unavailable');
    return `<p>${link(source.url,name)} · ${esc(date)}<small>${esc(source.note)}</small></p>`;
  }).join('');
  const tip = $('#tip');
  function showTip(event,message) {
    tip.textContent = message;
    tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(innerWidth-tip.offsetWidth-5,event.clientX+12))+'px';
    tip.style.top = Math.max(4, Math.min(innerHeight-tip.offsetHeight-5,event.clientY+12))+'px';
  }
  function clearTip() {
    tip.hidden = true;
    document.querySelectorAll('.cross').forEach(l => l.setAttribute('visibility','hidden'));
  }
  window.addEventListener('scroll', event => { if (event.target !== tip) clearTip(); }, true);
  document.addEventListener('keydown', event => { if (event.key === 'Escape') clearTip(); });
  document.addEventListener('pointerdown', event => { if (!event.target.closest('#comparison svg, #automatic svg, #harm svg, #trend svg, [data-role], [data-year], [data-loss], #tip')) clearTip(); });
  const line = (x1,y1,x2,y2,stroke='var(--grid)',more='') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${more}/>`;
  const label = (x,y,text,anchor='start') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;
  const svg = (width,height,body,title) => `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">${body}</svg>`;
  function spark({name,history,c}) {
    const max = Math.max(1,...history);
    const points = history.map((v,i) => v == null ? '' : `${history[i-1] == null ? 'M' : 'L'}${i*5} ${29-27*v/max}`).join(' ');
    return svg(117,32,`<path d="${points}" stroke="${c}" stroke-width="2" fill="none"/>`,name+' monthly counts');
  }
  function sparkTips(host,rows,dates) {
    host.querySelectorAll('svg').forEach((graph,j) => {
      graph.onpointermove = graph.onpointerdown = event => {
        const box = graph.getBoundingClientRect();
        const i = Math.max(0,Math.min(dates.length-1,Math.round((event.clientX-box.left)/box.width*(dates.length-1))));
        showTip(event,dates[i]+'\n'+rows[j].name+': '+fmt(rows[j].history[i]));
      };
      graph.onpointerleave = clearTip;
    });
  }
  function comparison() {
    const dates = D.months.filter(m => m !== D.partial_month).slice(-24);
    const current = dates.slice(-3), prior = current.map(yearBefore);
    const monthName = date => new Date(date+'-01T00:00Z').toLocaleString('en-US', {month:'short',timeZone:'UTC'});
    const period = ([start,,end]) => monthName(start) + (start.slice(0,4) === end.slice(0,4) ? '' : ' '+start.slice(0,4))
      + ' to ' + monthName(end) + ' ' + end.slice(0,4);
    $('#window').textContent = period(current) + ' vs ' + period(prior);
    const advanced = combine([S.autonomy['semi-autonomous'], S.autonomy.autonomous]);
    const rows = [
      ['New CVEs', S.cves, cves.c, 'Counts bugs found and filed, not attacks. Part of the rise is faster discovery, likely including AI-assisted discovery.'],
      ['CISA KEV additions', S.kev, kev.c, 'Each entry is a flaw CISA confirms was exploited in the wild. The most direct harm signal here.'],
      ['Ransomware leak-site claims', S.ransomware, ransomware.c, 'Victims named on leak sites. Grew about 35% a year in 2025 and 2026; no sudden break.'],
      ['Reported AI-enabled attacks', aiCounts, ai.c, 'Counts of public reports, which rise with media attention.'],
      ['AI attacks that are semi-autonomous or autonomous', advanced, ramp['semi-autonomous'], 'Small numbers. Reports where AI carried out steps of the attack itself.']
    ].map(([name,values,c,note]) => {
      const excluded = date => values === S.kev && date === S.kev_initial_load;
      const at = date => excluded(date) ? null : values[D.months.indexOf(date)];
      const total = range => {
        const counts = range.filter(date => !excluded(date)).map(at);
        return counts.every(Number.isFinite) ? sum(counts) : null;
      };
      const now = total(current), before = total(prior);
      const ratio = divide(now,before);
      const multiple = ratio == null ? fmt(null) : ratio.toFixed(1)+'x';
      return {name,c,note,now:fmt(now),before:fmt(before),ratio,multiple,history:dates.map(at)};
    });
    const logs = rows.filter(r => r.ratio > 0).map(r => Math.log2(r.ratio));
    const low = Math.min(-1,Math.floor(Math.min(...logs)));
    const high = Math.max(1,Math.ceil(Math.max(...logs)));
    const pos = v => 100*(Math.log2(v)-low)/(high-low);
    const ticks = Array.from({length:high-low+1},(_,i) => 2**(low+i));
    const guides = labels => ticks.map(v => `<span class="${v === 1 ? 'base' : ''}" style="left:${pos(v)}%">${labels ? fmt(v)+'x' : ''}</span>`).join('');
    const host = $('#comparison'), toggle = $('#recent-toggle');
    let asTable = false;
    function draw() {
      toggle.textContent = asTable ? 'Show as chart' : 'Show as table';
      if (asTable) {
        host.innerHTML = '<div class="scroll">'+table(['Indicator',period(current),period(prior),'Multiple','Caveat'],
          rows.map(r => [r.name,r.now,r.before,r.multiple,r.note]))+'</div>';
        return;
      }
      host.innerHTML = `<div class="compare headings"><span>Indicator</span><span>Latest</span><span>Year ago</span><span>Multiple</span><div class="track">${guides(true)}</div><span>Last ${dates.length} months</span></div>`
        + rows.map(r => `<div class="compare" style="--mark:${r.c}">
          <strong>${r.name}</strong><span>${r.now}</span><span>${r.before}</span><b>${r.multiple}</b>
          <div class="track">${guides(false)}${r.ratio > 0 ? `<i style="left:${Math.min(pos(1),pos(r.ratio))}%;width:${Math.abs(pos(1)-pos(r.ratio))}%"></i><b style="left:${pos(r.ratio)}%"></b>` : ''}</div>
          ${spark(r)}<small>${r.note}</small></div>`).join('');
      sparkTips(host,rows,dates);
    }
    toggle.onclick = () => { asTable = !asTable; draw(); };
    draw();
  }
  comparison();

  const statuses = {
    confirming:['↑','Confirming escalation'],
    refuting:['↓','Refuting escalation'],
    neither:['○','Neither'],
    watching:['○','Watching'],
    not_started:['◷','Counting starts in 2027']
  };
  function card(id,name,status,body) {
    const [icon,text] = statuses[status];
    return `<article><h3><span>${esc(id)}</span> ${esc(name)}</h3>
      <div class="status ${status}"><span aria-hidden="true">${icon}</span> ${text}</div>${body}</article>`;
  }

  function tripwires() {
    const dates = months.slice(0,endComplete);
    const complete = values => cut(values).slice(0,endComplete);
    const edge = complete(S.kev_edge), ot = complete(S.kev_ot);
    const additions = complete(S.kev).slice(-3), claims = complete(S.ransomware).slice(-3);
    const total = values => values.length && values.every(Number.isFinite) ? sum(values) : null;
    const quarter = values => values.length === 3 ? total(values) : null;
    const average = values => divide(quarter(values),3);
    const current = average(edge.slice(-3)), prior = average(edge.slice(-6,-3));
    const ransomwareKEVs = quarter(complete(S.kev_ransomware).slice(-3));
    const annual = year => total(ot.filter((_,i) => dates[i].startsWith(year)));
    const industrial = annual('2027');
    const latest = dates.at(-1);
    const started = D.months.at(-1) >= '2027-01';
    const score = (up,down) => up ? 'confirming' : down ? 'refuting' : 'neither';
    const rows = [
      {name:'CISA KEV additions', values:S.kev, c:kev.c,
        value:additions.map(fmt).join(' / ')+' per month',
        status:score(additions.every(v => v >= 60),quarter(additions) != null && additions.every(v => v <= 35)),
        confirm:'60+ each month for 3 months', refute:'35 or fewer each month for 3 months'},
      {name:'Network-edge KEVs', values:S.kev_edge, c:color(2),
        value:`${fmt(current)} per month this quarter, ${fmt(prior)} last quarter`,
        status:score(current >= 20 && prior >= 20,current != null && current <= 6),
        confirm:'Average of 20+ per month in each of two quarters', refute:'Average of 6 or fewer per month in a quarter'},
      {name:'OT and industrial-control KEVs', values:S.kev_ot, c:color(7),
        value:(latest >= '2027-01' ? `${fmt(industrial)} in 2027 · ` : started ? 'No complete 2027 months yet · ' : '')+`${fmt(annual('2026'))} in 2026`,
        status:!started ? 'not_started' :
          score(industrial >= 15,latest >= '2027-12' && industrial != null && industrial <= 5),
        confirm:'15+ in 2027', refute:'5 or fewer at year end'},
      {name:'Ransomware-linked KEVs', values:S.kev_ransomware, c:linked.c,
        value:fmt(ransomwareKEVs)+' in the last 3 months. CISA often adds the ransomware flag months later, so recent counts start low',
        status:score(ransomwareKEVs >= 15,ransomwareKEVs != null && ransomwareKEVs <= 8),
        confirm:'15+ in a quarter', refute:'8 or fewer in a quarter'},
      {name:'Ransomware leak-site claims', values:S.ransomware, c:ransomware.c,
        value:`${fmt(claims.at(-1))} in ${latest} · ${fmt(average(claims))} per month this quarter`,
        status:score(claims.at(-1) >= 1600,average(claims) != null && average(claims) <= 1100),
        confirm:'1,600+ in a month', refute:'Average of 1,100 or fewer per month in a quarter'}
    ];
    $('#tripwire-period').textContent = `Complete months through ${latest}. Quarters cover ${dates.at(-3)} to ${latest} and ${dates.at(-6)} to ${dates.at(-4)}. Lines show 24 monthly counts.`;
    const host = $('#automatic');
    rows.forEach(row => row.history = complete(row.values).slice(-24));
    host.innerHTML = rows.map((row,i) => card('T'+(i+1),row.name,row.status,
      `<div class="reading"><strong>${esc(row.value)}</strong>${spark(row)}</div>
       <small><b>Confirms</b> ${row.confirm}</small><small><b>Refutes</b> ${row.refute}</small>`)).join('');
    sparkTips(host,rows,dates.slice(-24));
  }
  tripwires();

  function loadSection(file,selector,render) {
    const host = $(selector);
    fetch('data/'+file+'.json').then(response => {
      if (!response.ok) throw new Error(response.status);
      return response.json();
    }).then(data => { host.innerHTML = render(data); }).catch(error => {
      console.error(file,error);
      host.textContent = 'Data unavailable.';
    });
  }
  loadSection('tripwires_manual','#manual',items => items.map(item =>
    card(item.id,item.label,item.status,`<strong>${esc(item.value_text)}</strong>
      <small>${esc(item.note)}</small><small>Checked by hand · ${esc(item.as_of)}
      ${item.sources.map(s => ' · '+link(s.url,s.label)).join('')}</small>`)).join(''));

  loadSection('scenarios','#probabilities',items => items.map(item =>
    `<div class="scenario"><strong>${esc(item.name)}</strong>
      <div class="probability"><div><i style="width:${Number(item.probability)}%"></i></div>${fmt(item.probability)}%</div>
      <b>${esc(item.cost)}</b><span>${esc(item.description)}</span></div>`).join(''));

  loadSection('signals','#digest',data => data.items.filter(item => item.status === 'verified')
    .sort((a,b) => b.date.localeCompare(a.date)).slice(0,20).map(item =>
      `<article><small>${esc(item.date)} · ${esc(item.confidence)} confidence · ${link(item.url,item.source_label)}</small>
        <h3>${esc(item.headline)}</h3>${item.what ? `<p>${esc(item.what)}</p>` : ''}<p class="why"><b>Why it matters:</b> ${esc(item.why)}</p></article>`).join('')
    || '<p>First weekly digest due on 2026-12-21.</p>');


  function scaleControl(selector, redraw) {
    const host = $(selector);
    host.innerHTML = 'Scale: ' + ['linear','log','vs a year earlier'].map((name,i) =>
      `<button aria-pressed="${i === 0}">${name}</button>`).join(' | ')
      + '<div hidden>Ratios start in 2023; earlier months compare against years when data coverage was still growing.</div>';
    const buttons = host.querySelectorAll('button');
    let mode = 'linear';
    buttons.forEach((button,i) => button.onclick = () => {
      mode = ['linear','log','year'][i];
      host.querySelector('div').hidden = mode !== 'year';
      buttons.forEach(b => b.setAttribute('aria-pressed', b === button));
      clearTip();
      redraw();
    });
    return () => mode;
  }
  const harmScale = scaleControl('#harm-scale', renderMonthly);
  const trendScale = scaleControl('#trend-scale', trends);
  function transform(values, mode) {
    if (mode === 'year') return values.map((v,i) => D.months[i] < '2023-01' ? null : divide(v,values[previous[i]]));
    if (mode === 'log') return values.map(v => v > 0 ? v : null);
    return values;
  }
  function axis(values,mode,left,right,high,bottom) {
    const log = mode === 'log', year = mode === 'year';
    const max = Math.max(1,...values.filter(Number.isFinite));
    const magnitude = 10 ** Math.floor(Math.log10(max));
    const first = Math.floor(Math.log10(Math.min(max,...values.filter(v => v > 0))));
    const last = Math.max(first+1,Math.ceil(Math.log10(max)));
    const upper = log ? 10**last : Math.ceil(max/magnitude)*magnitude;
    const y = v => bottom-(bottom-high)*(log ? (Math.log10(v)-first)/(last-first) : v/upper);
    const ticks = log ? Array.from({length:last-first+1},(_,i) => 10**(first+i)) : [0,upper/2,upper];
    const compact = new Intl.NumberFormat('en-US', {notation:'compact',maximumSignificantDigits:2});
    const grid = ticks.filter(v => !year || Math.abs(y(v)-y(1)) > 13).map(v =>
      line(left,y(v),right,y(v))+label(left-5,y(v)+4,compact.format(v)+(year ? 'x' : ''),'end')).join('');
    const reference = year ? line(left,y(1),right,y(1),'var(--ink)','stroke-dasharray="4 3"')
      + label(left-5,y(1)+4,'1x','end') : '';
    const format = v => fmt(v) + (year && v != null ? 'x' : '');
    return {y,grid,reference,format};
  }

  let sectorMode = false;
  function barPath(left, right, base, end, radius) {
    return `M${left} ${base} V${end+radius} Q${left} ${end} ${left+radius} ${end} H${right-radius} Q${right} ${end} ${right} ${end+radius} V${base} Z`;
  }

  function stackedBars(entries, x, y, step) {
    const width = Math.max(1, step - 2);
    return months.map((month, i) => {
      const visible = entries.filter(entry => entry.values[i] > 0);
      let total = 0;
      return visible.map((entry, j) => {
        const base = y(total);
        total += entry.values[i];
        const end = y(total);
        const left = x(i) - width / 2;
        const radius = j === visible.length - 1 ? Math.min(4, width / 2, base - end) : 0;
        const path = barPath(left, left + width, base, end, radius);
        return `<path d="${path}" fill="${entry.c}" opacity="${months[i] === D.partial_month ? .45 : 1}"/>`;
      }).join('');
    }).join('');
  }

  function seriesLine(entry, x, y, dates = months) {
    let path = '', partial = '', dots = '', connected = false;
    entry.values.forEach((value, i) => {
      if (value == null) {
        connected = false;
        return;
      }
      if (dates[i] === D.partial_month) {
        if (connected) {
          partial = line(x(i-1), y(entry.values[i-1]), x(i), y(value), entry.c, `stroke-width="2" opacity=".45" ${entry.dash ? 'stroke-dasharray="4 4"' : ''}`);
        }
        partial += `<circle cx="${x(i)}" cy="${y(value)}" r="3" fill="var(--bg)" stroke="${entry.c}"/>`;
      } else {
        if (!connected && entry.values[i+1] == null) {
          dots += `<circle cx="${x(i)}" cy="${y(value)}" r="2" fill="${entry.c}"/>`;
        }
        path += `${connected ? 'L' : 'M'}${x(i)} ${y(value)} `;
        connected = true;
      }
    });
    const dash = entry.dash ? 'stroke-dasharray="4 4"' : '';
    return `<path d="${path}" fill="none" stroke="${entry.c}" stroke-width="2" ${dash}/>${dots}${partial}`;
  }

  function milestoneLines(x, high, bottom, top) {
    return marks.map((mark, j) => {
      const at = x(mark.i), textY = high - 8 - (j % 3) * 15;
      const title = `<title>${esc(mark.title)}</title>`;
      const marker = `<line x1="${at}" x2="${at}" y1="${top ? textY+3 : high}" y2="${bottom}" stroke="var(--other)" opacity=".55">${title}</line>`;
      return marker + (top ? `<text x="${at}" y="${textY}" text-anchor="middle">${title}${esc(mark.short)}</text>` : '');
    }).join('');
  }

  function monthly(host, title, source, {stack = false, top = false} = {}) {
    const mode = harmScale();
    const scaled = e => ({...e, values:cut(transform(e.raw,mode))});
    if (mode !== 'linear' && stack) {
      source = [{...(top ? ransomware : ai),dash:true},...source];
      stack = false;
    }
    const entries = source.map(scaled);
    const width = Math.max(270, Math.floor(host.clientWidth));
    const height = top ? 225 : 155;
    const left = 39, right = 64, bottom = height - 23, high = top ? 62 : 14;
    const step = (width - left - right) / n;
    const x = i => left + (i + .5) * step;
    const values = stack
      ? months.map((_, i) => entries.every(e => e.values[i] == null) ? null : sum(entries.map(e => e.values[i])))
      : entries.flatMap(e => e.values);
    const observed = values.filter(Number.isFinite);
    const {y,grid,reference,format} = axis(observed,mode,left,width-right,high,bottom);
    let body = grid;
    months.forEach((month, i) => {
      const year = month.slice(0,4);
      if (month.endsWith('-01') && (width > 500 || Number(year) % 2 === 1)) {
        body += label(x(i), height-4, year, 'middle');
      }
    });
    if (top) {
      const end = months.indexOf('2022-01');
      body += `<rect x="${left}" y="${high}" width="${x(end)-step/2-left}" height="${bottom-high}" fill="var(--other)" opacity=".12"/>`;
      body += label(left+4, high+12, 'coverage still growing');
    }
    body += milestoneLines(x, high, bottom, top);
    body += stack ? stackedBars(entries, x, y, step) : entries.map(e => seriesLine(e, x, y)).join('');
    body += reference;
    const last = endComplete-1;
    if (entries.length === 1 && entries[0].values[last] != null) {
      const endValue = entries[0].values[last];
      body += label(x(last)+6, Math.min(bottom-2, Math.max(high+12, y(endValue)+4)), format(endValue));
    }
    const initial = months.indexOf(S.kev_initial_load);
    if (source[0] === kev && entries[0].values[initial] != null) {
      body += label(x(initial)+5, Math.max(high+10, y(entries[0].values[initial])-8), 'Initial catalog load');
    }
    if (!observed.length) body += label(width/2, (bottom+high)/2, 'No observations in this window', 'middle');
    body += line(0, high, 0, bottom, 'var(--ink)', 'class="cross" visibility="hidden"');

    const selector = top ? '<label>View<select id="sector"><option>Total</option><option>By sector</option></select></label>' : '';
    const rowTitle = i => months[i] + (months[i] === D.partial_month ? ' (partial)' : '');
    // A zero has no log position, but is still a known count.
    const display = (e,i) => format(mode === 'log' ? e.raw[D.months.length-n+i] : e.values[i]);
    const rows = months.map((_, i) => [rowTitle(i), ...entries.map(e => display(e,i))]);
    host.innerHTML = `<div class="heading"><h3>${title}</h3>${selector}</div>`
      + (entries.length > 1 ? legend(entries) : '')
      + svg(width, height, body, title) + numbers(['Month', ...entries.map(e => e.name)], rows);
    if (top) {
      $('#sector').selectedIndex = Number(sectorMode);
      $('#sector').onchange = event => {
        sectorMode = Boolean(event.target.selectedIndex);
        monthly(host, title, sectorMode ? sectors : [ransomware], {top:true, stack:sectorMode});
      };
    }
    const graph = host.querySelector('svg');
    const list = [ransomware, ...(sectorMode ? sectors : []), cves, kev, linked, ai, ...autonomy].map(scaled);
    function inspect(event) {
      const bounds = graph.getBoundingClientRect();
      const position = (event.clientX - bounds.left) * width / bounds.width;
      const i = Math.min(n-1, Math.max(0, Math.floor((position-left)/step)));
      const targets = document.querySelectorAll('#harm svg');
      targets.forEach(target => {
        const cross = target.querySelector('.cross');
        cross.setAttribute('x1', x(i));
        cross.setAttribute('x2', x(i));
        cross.setAttribute('visibility', 'visible');
      });
      const message = [rowTitle(i), ...list.map(e => `${e.name}: ${display(e,i)}`)];
      message.push(...marks.filter(m => m.i === i).map(m => m.title));
      if (months[i] === S.kev_initial_load) message.push('KEV initial catalog load');
      showTip(event, message.join('\n'));
    }
    graph.onpointermove = graph.onpointerdown = inspect;
    graph.onpointerleave = event => { if (event.pointerType === 'mouse') clearTip(); };
  }
  function regression(values, start, end, dates = months) {
    const points = values.map((value, i) => [i, value])
      .filter(([i, value]) => value > 0 && dates[i] >= start && dates[i] <= end);
    if (points.length < 2) return null;
    const meanMonth = sum(points.map(([month]) => month)) / points.length;
    const meanLog = sum(points.map(([, value]) => Math.log(value))) / points.length;
    const covariance = sum(points.map(([i, value]) => (i-meanMonth) * (Math.log(value)-meanLog)));
    const variance = sum(points.map(([i]) => (i-meanMonth) ** 2));
    const slope = covariance / variance;
    return {slope, at: i => Math.exp(meanLog + slope * (i-meanMonth))};
  }

  function trends() {
    const mode = trendScale();
    const host = $('#trend'), dates = D.months.slice(0, D.months.length-n+endComplete);
    const counts = S.cves.slice(0,dates.length);
    const fit = regression(counts, '2019-01', '2022-11', dates);
    const values = transform(counts,mode);
    const projected = transform(dates.map((_,i) => fit ? fit.at(i) : null),mode);
    const width = Math.max(270, host.clientWidth), height = 290;
    const left = 44, right = 18, high = 48, bottom = height-54;
    const x = i => left + i*(width-left-right)/(dates.length-1);
    const {y,grid,reference,format} = axis([...values,...projected],mode,left,width-right,high,bottom);
    let body = `<defs><clipPath id="cve-trend-clip"><rect x="${left}" y="${high}" width="${width-left-right}" height="${bottom-high}"/></clipPath></defs>`;
    body += grid + reference;
    dates.forEach((date,i) => {
      if (date.endsWith('-01') && (width > 500 || Number(date.slice(0,4))%2 === 1)) body += label(x(i),bottom+18,date.slice(0,4),'middle');
    });
    body += `<g clip-path="url(#cve-trend-clip)">`
      + seriesLine({values,c:color(2)},x,y,dates)
      + seriesLine({values:projected,c:color(2),dash:true},x,y,dates) + '</g>';
    const last = dates.length-1;
    if (values[last] != null) {
      body += `<rect x="0" y="0" width="${width}" height="41" fill="var(--bg)"/>`;
      body += label(width-right,15,`${dates[last]}: ${format(values[last])}`,'end');
      if (fit && mode !== 'year') body += label(width-right,32,`${fmt(values[last]/fit.at(last))}x the projected count`,'end');
    }
    host.innerHTML = '<h3>New CVEs per month</h3>' + svg(width,height,body,'New CVEs and pre-2023 trend')
      + numbers(['Month','New CVEs','Pre-2023 trend'], dates.map((date,i) => [date,format(values[i]),format(projected[i])]));
    const graph = host.querySelector('svg');
    graph.onpointermove = graph.onpointerdown = event => {
      const bounds = graph.getBoundingClientRect();
      const i = Math.max(0,Math.min(last,Math.round(((event.clientX-bounds.left)*width/bounds.width-left)/(width-left-right)*last)));
      showTip(event,`${dates[i]}\nNew CVEs: ${format(values[i])}\nPre-2023 trend: ${format(projected[i])}`);
    };
    graph.onpointerleave = event => { if (event.pointerType === 'mouse') clearTip(); };
    function annual(series, year) {
      if ((series === ransomware || series === kev) && year < 2022) return null;
      const window = series.values.filter((_,i) => months[i] !== D.partial_month && months[i].slice(0,4) === String(year) && months[i].slice(5) <= '11');
      return window.length === 11 && window.every(Number.isFinite) ? sum(window) : null;
    }
    const years = [...new Set(months.filter(m => m >= '2022-01' && m !== D.partial_month)
      .map(m => Number(m.slice(0,4))))].reverse();
    const rows = [ransomware,cves,kev,ai].map(series => `<tr><th>${esc(series.name)}</th>${years.map(year => {
      const count = annual(series,year), prior = annual(series,year-1);
      const change = count == null || !prior ? '-' : `${count >= prior ? '+' : ''}${Math.round(100*(count/prior-1))}%`;
      return `<td>${count == null ? '-' : esc(fmt(count))}<small>${esc(change)}</small></td>`;
    }).join('')}</tr>`);
    $('#rates').innerHTML = `<table><thead><tr><th>Series</th>${years.map(year => `<th>${esc(year)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }

  const issuers = D.cve_issuers;
  $('#issuers').innerHTML = table(['Issuer','Jun 2025','Nov 2026','Ratio'], issuers.rows.map(row => {
    const june = row['2025-06'], november = row['2026-11'];
    return [row.issuer, fmt(june), fmt(november), june ? fmt(november/june) + '×' : 'Unavailable'];
  }));
  $('#issuer-method').textContent = issuers.method + ' ' + issuers.note;

  function cost() {
    const host = $('#cost'), width = host.clientWidth;
    const base = 185, scale = 7, step = (width-50)/D.ic3.length;
    const barWidth = Math.max(1, step-2);
    let body = [0,5,10,15,20].map(value => {
      const y = base - value * scale;
      return line(34, y, width, y) + label(28, y+4, value, 'end');
    }).join('');
    D.ic3.forEach((item, i) => {
      const x = 34 + step * (i+.5), end = base-item.losses*scale;
      const left = x-barWidth/2, right = x+barWidth/2;
      const split = end + (item.ai_losses || 0) * scale;
      body += `<g data-year="${i}"><rect x="${left}" y="0" width="${step}" height="${base+24}" fill="var(--clear)"/>`;
      body += `<path d="${barPath(left,right,base,split,item.ai_losses ? 0 : 4)}" fill="${color(1)}"/>`;
      if (item.ai_losses) {
        body += `<path d="${barPath(left,right,split,end,4)}" fill="${color(7)}"/>`;
        body += label(x,end-8,`$${item.ai_losses}bn`,'middle');
      }
      body += label(x, base+18, item.year, 'middle') + '</g>';
    });
    const entries = [{name:'Losses outside the identified AI segment',c:color(1)}, {name:'AI-related losses',c:color(7)}];
    const rows = D.ic3.map(d => [d.year, d.losses, d.ai_losses ?? 'Not counted', d.ai_complaints == null ? 'Not counted' : fmt(d.ai_complaints)]);
    host.innerHTML = legend(entries) + svg(width, 215, body, 'IC3 annual reported losses')
      + numbers(['Year','Total ($bn)','AI-related ($bn)','AI complaints'], rows);
    host.querySelectorAll('[data-year]').forEach(group => {
      const item = D.ic3[Number(group.dataset.year)];
      const aiDetail = item.ai_losses ? `\nAI-related: $${item.ai_losses}bn, ${fmt(item.ai_complaints)} complaints` : '';
      group.onpointermove = group.onpointerdown = event => showTip(event, `${item.year}: $${item.losses}bn${aiDetail}`);
      group.onpointerleave = event => { if (event.pointerType === 'mouse') clearTip(); };
    });
  }
  function sortHeaders(columns, sortKey, direction) {
    return Object.entries(columns).map(([key,title]) => {
      const current = sortKey === key;
      const order = current ? (direction === 1 ? 'ascending' : 'descending') : 'none';
      const arrow = current ? (direction === 1 ? '↑' : '↓') : '↕';
      return `<th aria-sort="${order}"><button data-sort="${key}">${title} ${arrow}</button></th>`;
    }).join('');
  }

  function filters(items, fields, prefix) {
    return Object.entries(fields).map(([key,title]) => {
      const values = [...new Set(items.map(item => item[key]))].sort();
      const options = values.map(value => `<option>${esc(value)}</option>`).join('');
      return `<label>${title}<select id="${prefix + key}"><option value="">All</option>${options}</select></label>`;
    }).join('') + `<label>Search<input id="${prefix}search" type="search" placeholder="Search incidents"></label>`;
  }

  const plain = value => value.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
  const periodName = p => p.period + (p.provisional ? ' (provisional)' : '');
  const range = (values, digits=2) => values.map(v => v.toFixed(digits)).join(' to ');
  const metric = m => `${m.count} (${fmt(m.rate)}/yr)`;
  const mark = (message, shape) => `<g data-loss="${esc(message)}">${shape}</g>`;
  const ink = 'var(--ink)';
  const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const keys = names => legend(names.map((name,i) => ({name,c:color(i+1)})));

  function lossTable(events) {
    const items = events.map(e => ({...e, crypto:e.crypto ? 'Yes' : 'No',
      ai:plain(e.ai), recovery:plain(e.recovery)}));
    const fields = {period:'Period', crypto:'Crypto', type:'Type', region:'Region', ai:'AI'};
    const columns = {name:'Incident', date:'Date', period:'Period', type:'Type', region:'Region',
      best:'Loss ($M)', source:'Who states it', recovery:'Recovery', ai:'AI'};
    const controls = $('#loss-filters'), host = $('#loss-events');
    controls.innerHTML = filters(items, fields, 'loss-') + '<button>Clear filters</button>';
    const special = {
      period:['2019-24', e => ['2019-22','2023-24'].includes(e.period)],
      region:['Outside the US', e => e.country !== 'US'],
      ai:['Any documented role', e => e.ai !== 'None reported']
    };
    for (const [field,[name]] of Object.entries(special)) {
      $('#loss-'+field).add(new Option(name,name));
    }
    let key = 'date', order = -1, thefts = false;
    function render() {
      const query = $('#loss-search').value.trim().toLowerCase();
      const matches = items.filter(item => (!thefts || item.recovery !== 'Not applicable') &&
        Object.keys(fields).every(field => {
          const value = $('#loss-'+field).value;
          return !value || item[field] === value || (value === special[field]?.[0] && special[field][1](item));
        }) && Object.values(item).join(' ').toLowerCase().includes(query));
      matches.sort((a,b) => order * (key === 'best' ? a.best-b.best : a[key].localeCompare(b[key])));
      $('#loss-count').textContent = `${matches.length} of ${items.length} events${thefts ? ' · Thefts only' : ''}`;
      const rows = matches.map(e => `<tr>${Object.keys(columns).map(k => {
        if (k === 'name') return `<td>${link(e.url,e.name)}</td>`;
        if (k === 'best') return `<td>${fmt(e.best/1e6)}</td>`;
        return `<td>${esc(e[k])}${k === 'period' && e.provisional ? '<small>Provisional</small>' : ''}</td>`;
      }).join('')}</tr>`).join('');
      host.innerHTML = `<table><thead><tr>${sortHeaders(columns,key,order)}</tr></thead><tbody>${rows}</tbody></table>`;
      host.scrollTop = 0;
    }
    function apply(selection, scroll) {
      thefts = !!selection.thefts;
      for (const field of Object.keys(fields)) $('#loss-'+field).value = selection[field] || '';
      $('#loss-search').value = '';
      render();
      if (scroll) {
        clearTip();
        host.scrollLeft = 0;
        $('#explorer').focus({preventScroll:true});
        $('#explorer').scrollIntoView();
      }
    }
    controls.querySelector('button').onclick = () => apply({});
    controls.oninput = render;
    host.onclick = event => {
      const button = event.target.closest('[data-sort]');
      if (!button) return;
      order = key === button.dataset.sort ? -order : 1;
      key = button.dataset.sort;
      render();
      if (event.detail === 0) host.querySelector(`[data-sort="${key}"]`).focus();
    };
    render();
    return selection => apply(selection,true);
  }

  function lossPlot(host, groups, title, top, tick, draw) {
    const width = Math.max(400,host.clientWidth), base = 247;
    const step = (width-46)/groups.length;
    const y = value => base - 210*value/top;
    let body = label(2,14,title);
    for (let i=0; i<=top; i+=tick) {
      body += line(37,y(i),width,y(i)) + label(30,y(i)+4,i,'end');
    }
    groups.forEach((p,i) => {
      const x = 37+(i+.5)*step;
      body += draw(p,x,y,step) + label(x,base+17,p.period || p.year,'middle');
      if (p.provisional || p.year) body += label(x,base+32,'provisional','middle');
    });
    return svg(width,base+38,body,title);
  }

  function lossBars(host, data, kind) {
    const config = {
      mix:[['Non-crypto','Crypto'],'Events per year',12,3],
      location:[['US','Outside the US'],'Non-crypto events per year · 95% intervals',12,3],
      forecast:[['Documented','Expected additions (hatched)'],'Events · 90% prediction intervals',24,6],
      money:[['Stolen','Confirmed returned'],'Billions of 2026 US dollars',12,3]
    };
    const [names,title,top,tick] = config[kind];
    const forecast = kind === 'forecast', stacked = forecast || kind === 'mix';
    const groups = forecast ? data.nowcast.slice(0,2) : data.periods;
    const plot = lossPlot(host,groups,title,top,tick,(p,x,y,step) => {
      const metrics = kind === 'location' ? [p.us,p.outside] : [p.noncrypto,p.crypto];
      const values = forecast ? [p.documented,p.expected-p.documented] :
        kind === 'money' ? [p.stolen,p.returned] : metrics.map(m => m.rate);
      let body = '';
      values.forEach((v,j) => {
        const hatched = forecast ? j === 1 : stacked && p.provisional;
        const id = kind + (p.year || p.period) + '-' + j;
        const c = color(j+1);
        if (hatched) body += `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="${c}" opacity=".28"/><path d="M0 0V6" stroke="${c}" stroke-width="4"/></pattern></defs>`;
        const cx = stacked ? x : x+(j-.5)*Math.min(48,step*.43);
        const half = stacked ? 14 : 10;
        const bottom = stacked && j ? values[0] : 0;
        const end = y(bottom+v);
        const ci = forecast && j ? [p.low,p.high] : kind === 'location' ? metrics[j].ci : null;
        const message = (forecast ? p.year+' · provisional' : periodName(p))+' · '+names[j]+'\n'
          + (kind === 'money' ? '$'+fmt(v*1000)+'M' : forecast ? fmt(v)+' events' : metric(metrics[j]))
          + (ci ? '\n'+(forecast ? 'Expected '+p.expected+' · 90% interval '+range(ci,0) : '95% interval '+range(ci)) : '');
        let shape = `<rect x="${cx-half}" y="${end}" width="${half*2}" height="${Math.max(1,y(bottom)-end-(stacked && j ? 2 : 0))}"
          fill="${hatched ? 'url(#'+id+')' : c}" opacity="${p.provisional && !stacked ? .55 : 1}"/>`;
        if (ci) {
          const wx = forecast ? cx+25 : cx;
          shape += line(wx,y(ci[0]),wx,y(ci[1]),ink)
            + ci.map(v => line(wx-4,y(v),wx+4,y(v),ink)).join('')
            + line(wx,y(ci[0]),wx,y(ci[1]),'transparent','stroke-width="10"');
        }
        if (stacked) {
          const left = forecast || !j;
          shape += label(cx+(left ? -18 : 18), forecast && j ? end+3 : (end+y(bottom))/2+3,
            fmt(forecast && j ? p.expected : v),left ? 'end' : 'start');
        } else {
          shape += label(cx,(ci ? y(ci[1]) : end)-6,fmt(v),'middle');
        }
        body += mark(message,shape);
      });
      return body;
    });
    host.innerHTML = keys(names) + plot;
  }

  function growthPlot(host, rows) {
    const w = Math.max(host.clientWidth,350);
    const x = v => 20+(w-75)*Math.log(v/.35)/Math.log(2.5/.35);
    let body = '';
    for (const v of [.5,1,1.5,2]) {
      body += line(x(v),30,x(v),231,v === 1 ? ink : 'var(--grid)')
        + label(x(v),250,v === 1 ? '1× unchanged' : v+'×','middle');
    }
    rows.forEach(({name,baseline,multiple,ci},i) => {
      const y = 40+i*58, value = multiple.toFixed(2)+'×';
      let shape = label(2,y-17,name+' · vs '+baseline);
      if (ci) shape += line(x(ci[0]),y,x(ci[1]),y,ink)
        + ci.map(v => line(x(v),y-5,x(v),y+5,ink)).join('')
        + line(x(ci[0]),y,x(ci[1]),y,'transparent','stroke-width="12"');
      body += mark(name+' · '+value+(ci ? '\n95% interval '+range(ci) : ''),
        shape + dot(x(multiple),y,5,color(1)) + label(x(ci ? ci[1] : multiple)+9,y+4,value));
    });
    host.innerHTML = '<small>2023-24 annual average relative to baseline · log scale</small>'
      + svg(w,260,body,'Growth multiples and catalogue 95% interval');
  }

  function lossStrip(host, data) {
    const w = Math.max(350,host.clientWidth), step = (w-45)/4;
    const y = v => 252-210*Math.log10(v/100)/2;
    let body = label(2,14,'Best loss estimate · millions of 2026 US dollars · log scale');
    for (const v of [100,250,500,1000,2500,5000,10000]) {
      body += line(42,y(v),w,y(v)) + label(37,y(v)+4,fmt(v),'end');
    }
    data.periods.forEach((p,i) => {
      const x = 42+(i+.5)*step, mid = y(p.median);
      const points = data.events.filter(e => e.period === p.period).sort((a,b) => a.best-b.best);
      const placed = [];
      // Pack dots sideways only. Their height always represents the exact loss.
      const radius = Math.min(3.5,step/30);
      body += mark(periodName(p)+' · median $'+p.median.toFixed(1)+'M',
        line(x-step*.46,mid,x+step*.46,mid,ink,'stroke-width="2"')
        + label(x,30,'$'+p.median.toFixed(1)+'M','middle'));
      for (const e of points) {
        const cy = y(e.best/1e6);
        let offset = 0;
        while (placed.some(([dx,dy]) => Math.hypot(dx-offset,dy-cy) < 2*radius+.3)) {
          offset = offset > 0 ? -offset : -offset+2*radius+.4;
        }
        placed.push([offset,cy]);
        body += mark(e.name+'\n$'+fmt(e.best/1e6)+'M · '+periodName(p),
          `<g opacity="${p.provisional ? .5 : 1}">${dot(x+offset,cy,radius,color(1))}</g>`);
      }
      body += label(x,271,p.period,'middle');
      if (p.provisional) body += label(x,285,'provisional','middle');
    });
    host.innerHTML = legend([{name:'Event',c:color(1)},{name:'Median (values at top)',c:ink}])
      + svg(w,292,body,'Individual losses and period medians');
  }

  function heatTable(host, periods, types, show) {
    const peak = Math.max(...periods.flatMap(p => types.map(t => p.types[t].rate)));
    const heads = periods.map(p => `<th>${p.period}${p.provisional ? '<br>provisional' : ''}</th>`).join('');
    const rows = types.map(type => `<tr><th scope="row">${esc(type)}</th>${periods.map(p => {
      const m = p.types[type], message = type+' · '+periodName(p)+'\n'+metric(m);
      return `<td><button data-type="${esc(type)}" data-period="${p.period}" data-loss="${esc(message)}"
        aria-label="${esc(message)}" style="--shade:${m.rate/peak*40}%">${fmt(m.rate)} (${m.count})</button></td>`;
    }).join('')}</tr>`).join('');
    host.innerHTML = `<small>Events per year (count). Darker blue means a higher rate. Select a cell to see the events.</small>
      <div class="scroll"><table class="heat"><thead><tr><th>Attack</th>${heads}</tr></thead><tbody>${rows}</tbody></table></div>`;
    host.onclick = event => {
      const cell = event.target.closest('[data-period]');
      if (cell) show(cell.dataset);
    };
  }

  function analysis(data) {
    const {events,periods,ratios,nowcast,lag} = data;
    const show = lossTable(events);
    const [early,middle,late,recent] = periods;
    const aiCases = events.filter(e => e.ai !== 'none_reported');
    const growth = [...data.context,{name:'$100M+ incidents',baseline:middle.period,
      before:middle.all.rate,after:late.all.rate,unit:'count',multiple:ratios.all[0],ci:ratios.all.slice(1)}];
    const types = Object.keys(early.types);
    document.querySelectorAll('[data-event-count]').forEach(el => el.textContent = fmt(events.length));
    const documented = events.filter(e => e.year === 2026).length;
    // Fallback from the 2026 estimate in data/catalogue.json (nowcast).
    const expected = nowcast.find(row => row.year === 2026)?.expected ?? 13.3;
    const stats = [
      [events.length,'events'],
      [[early.all.rate,middle.all.rate,late.all.rate.toFixed(1)].join(' → '),'a year (2015-18, 2019-22, 2023-24)'],
      [recent.all.rate,'a year so far in 2025-26 (provisional)'],
      [data.aiCount,'with any documented AI role'],
      ['2026 so far:',`${fmt(documented)} documented, about ${Math.round(expected)} expected eventually`]
    ];
    $('#loss-stats').innerHTML = stats.map(([value,title],i) =>
      `<div class="tile" style="--mark:${color(i+1)}"><strong>${value}</strong>${title}</div>`).join('');
    const evidence = (heads,rows) => `<div class="scroll">${table(heads,rows)}</div>`;
    const byPeriod = (heads,values) => evidence(['Period',...heads],periods.map(p => [periodName(p),...values(p)]));
    const chapters = [
      {
        title:'The 2019 jump was crypto.',
        text:`Crypto thefts went from ${early.crypto.rate} to ${middle.crypto.rate} a year. Everything else stayed at about 3 to 4 a year.`,
        strength:'Strong', reason:`The crypto rate rose ${ratios.crypto[0].toFixed(1)} times. The 95% interval runs from ${ratios.crypto[1].toFixed(1)} to ${Math.round(ratios.crypto[2])}.`,
        plot:host => lossBars(host,data,'mix'), filter:{crypto:'Yes'},
        evidence:byPeriod(['Years','Non-crypto','Crypto','All'],p => [p.years,metric(p.noncrypto),metric(p.crypto),metric(p.all)]),
        method:`We divided each count by the years in its period. The 2019-22 crypto rate divided by the 2015-18 rate is ${ratios.crypto[0].toFixed(2)}× (exact 95% interval ${range(ratios.crypto.slice(1))}).`,
        caveat:'Only two crypto events set the baseline. That makes the size of the increase uncertain.'
      },
      {
        title:"Attacks multiplied. $100M+ losses didn't.",
        text:'By 2023-24 the volume measures had roughly doubled. The rate of $100M+ events barely moved from 2019-22.',
        strength:'Suggestive', reason:'The catalogue interval is wide. Reporting changed in the other series.',
        plot:host => growthPlot(host,growth), filter:{period:'2019-24'},
        evidence:evidence(['Measure','Baseline','Baseline per year','2023-24 per year','Ratio','95% interval'],growth.map(g =>
          [g.name+(g.unit === '$bn' ? ' ($bn)' : ''),g.baseline,fmt(g.before),fmt(g.after),g.multiple.toFixed(g.ci ? 3 : 2)+'×',g.ci ? range(g.ci,3) : 'Unavailable'])),
        method:`We compared annual averages. The catalogue rate went from ${middle.all.rate} to ${late.all.rate.toFixed(1)} a year, with an exact Poisson interval for the ratio.`,
        caveat:data.contextSource+' CVEs count vulnerabilities, leak sites count claims and IC3 measures reported dollars.'
      },
      {
        title:"The losses aren't getting bigger either.",
        text:'The median stayed near $155M in every mature period. One or two huge events can swing totals, like Merck in 2017, LuBian in 2020 and Change Healthcare in 2024.',
        strength:'Strong', reason:'The median was stable through 2024.', weak:'Only 1 to 4 events per period exceeded $500M.',
        plot:host => lossStrip(host,data), filter:{},
        evidence:byPeriod(['Median ($M)','Total ($M)','Above $250M','Above $500M'],p =>
          [p.median.toFixed(1),fmt(p.total),p.above250,p.above500]),
        method:'We sorted the best estimates in 2026 dollars and took the middle value, averaging the middle two for even counts.',
        caveat:'The catalogue starts at $100M. The higher 2025-26 median can change as more losses become public.'
      },
      {
        title:'What kind of attack.',
        text:'NotPetya and SolarWinds made supply-chain attacks the story of 2017-2020, then they vanished from this record. Ransomware and disruption climbed from 0.5 to about 3 a year by 2023-24, while DeFi and bridge exploits came in a wave in 2021-22.',
        strength:'Suggestive', reason:'Most cells have fewer than 10 events.',
        plot:host => heatTable(host,periods,types,show), filter:{},
        evidence:evidence(['Type',...periods.map(periodName)],types.map(t => [t,...periods.map(p => metric(p.types[t]))])),
        method:'We assigned each event one attack type and divided each count by the years in that period.',
        caveat:'One campaign can affect several organisations. Each qualifying victim counts separately.'
      },

      {
        title:'Where: a quiet two years outside the US, then a wave.',
        text:`Outside crypto, non-US victims ran at about 2 a year until 2022. There were none in 2023-24, then ${recent.outside.count} in 2025-26, including Marks and Spencer, Co-op, Jaguar Land Rover, Asahi, ASKUL, SK Telecom, KT, Coupang and the Brazilian PIX heists.`,
        note:'We checked dozens of non-US candidates from 2023-24 that fell short of $100M. Listed companies, the best measured because they must disclose, stayed at about 2.5 to 2.75 a year through 2024.',
        strength:'Suggestive', reason:`The 2025 wave is provisional. We saw zero in 2023-24 against about ${Math.round(data.expectedOutside)} expected.`,
        plot:host => lossBars(host,data,'location'), filter:{crypto:'No',region:'Outside the US'},
        evidence:byPeriod(['US','95% per year','Outside US','95% per year','Listed (all)'],p =>
          [metric(p.us),range(p.us.ci),metric(p.outside),range(p.outside.ci),metric(p.listed)]),
        method:'We split non-crypto events by victim country and calculated annual rates with exact Poisson intervals. Listed counts include crypto.',
        caveat:'One ownership record is missing. A zero count still allows a true rate as high as 1.84 per year in the 95% interval.'
      },
      {
        title:'2025-26 is already the highest, and it will grow.',
        text:`Crypto losses become public within days, while other losses take a median of five months to reach $100M in public figures as filings accumulate. Allowing for that, we expect about ${nowcast[2].expected} events in 2025-26 (${nowcast[2].low} to ${nowcast[2].high}), about 15 a year, twice the 2015-24 rate of ${data.mature.rate}.`,
        strength:'Suggestive', reason:`These data are provisional and less reviewed. The documented rate alone is ${ratios.recent[0].toFixed(1)} times the 2015-24 rate (95% interval ${range(ratios.recent.slice(1),1)}).`,
        plot:host => lossBars(host,data,'forecast'), filter:{period:recent.period},
        evidence:evidence(['Provisional','Documented','Expected','90% interval'],nowcast.map(n =>
          [n.year,n.documented,n.expected,n.low+' to '+n.high]))
          + evidence(['2015-24','Events','Median days to $100M'],Object.entries(lag).map(([k,v]) => [k,...v])),
        method:`We counted days from the event to the first public $100M figure, using the first day for partial dates. ${data.nowcastSource}`,
        caveat:`The model assumes past delays still apply. The two annual estimates are rounded together for the total. The observed comparison is ${metric(recent.all)} against ${metric(data.mature)} in 2015-24, a ratio of ${fmt(ratios.recent[0])} (95% interval ${range(ratios.recent.slice(1))}).`
      },
      {
        title:'Most stolen money stays stolen.',
        text:'About half of the thefts saw some money come back, but only about one dollar in ten did. Subtracting confirmed returns barely moves the trend.',
        strength:'Strong', reason:'The share measures confirmed returns. Undisclosed returns make this a lower bound.',
        plot:host => lossBars(host,data,'money'), filter:{thefts:true},
        evidence:byPeriod(['Thefts','Any return','Stolen ($bn)','Returned ($bn)','Net ($bn)'],p =>
          [p.thefts,p.returns,p.stolen.toFixed(3),p.returned.toFixed(3),p.net.toFixed(3)]),
        method:`We included all thefts, including those outside crypto. ${data.returns} of ${data.thefts} had a confirmed return, worth at least ${data.returnedPercent.toFixed(1)}% of stolen dollars at the time.`,
        caveat:`The chart scales each return to 2026 dollars using the same conversion as the loss. Frozen assets do not count as returned. ${data.unpriced} returns have no stated amount.`
      },
      {
        title:'AI is barely visible in the record so far.',
        text:`${data.aiCount} of ${events.length} events have any documented AI role, all in 2026. Only Fideuram clearly shows attackers using AI directly against the victim through a voice-cloned impersonation.`,
        strength:'Strong', reason:'Most public records never mention AI. This catalogue cannot say whether AI drove the 2025 rise.',
        plot:host => {
          host.innerHTML = `<div class="ai-cards">${aiCases.map(e =>
            `<div><small>${e.year} · Provisional · ${plain(e.ai)}</small><strong>${link(e.url,e.name)}</strong>${esc(e.ai_role)}</div>`
          ).join('')}</div>`;
        },
        filter:{ai:'Any documented role'},
        evidence:byPeriod(['Confirmed','Suspected','None reported'],p => [p.confirmed,p.suspected,p.noneReported]),
        method:'We counted confirmed and suspected roles separately. They include defensive uses and indirect links.',
        caveat:'Most sources do not mention AI. Silence cannot rule out use, and using an AI tool does not establish that its AI capabilities enabled the attack.'
      }
    ];
    const root = $('#chapters');
    root.innerHTML = chapters.map((ch,i) => `<article>
      <div><h3>${i+1}. ${esc(ch.title)}</h3><p>${esc(ch.text)}</p>
      <small><b class="strength">${ch.strength}</b> ${esc(ch.reason)}</small>
      ${ch.weak ? `<small><b class="strength">Weak</b> ${esc(ch.weak)}</small>` : ''}</div>
      <div><div class="loss-plot"></div>${ch.note ? `<small>${esc(ch.note)}</small>` : ''}</div>
      <details><summary>Inspect</summary>${ch.evidence}
        <p><strong>How we counted</strong> ${esc(ch.method)}</p>
        <p><strong>Caveats</strong> ${esc(ch.caveat)}</p>
        <button>Show these events</button>
      </details></article>`).join('');
    const plots = root.querySelectorAll('.loss-plot');
    root.querySelectorAll('details button').forEach((button,i) => button.onclick = () => show(chapters[i].filter));
    root.onpointermove = root.onpointerdown = event => {
      const target = event.target.closest('[data-loss]');
      if (target) showTip(event,target.dataset.loss);
      else if (event.pointerType === 'mouse') clearTip();
    };
    root.onpointerleave = event => { if (event.pointerType === 'mouse') clearTip(); };
    return () => chapters.forEach((ch,i) => ch.plot(plots[i]));
  }

  let drawCatalogue;
  fetch('data/catalogue.json').then(response => {
    if (!response.ok) throw Error(response.statusText);
    return response.json();
  }).then(data => {
    drawCatalogue = analysis(data);
    drawCatalogue();
  }).catch(error => {
    $('#chapters').textContent = 'Could not load the catalogue: ' + error.message;
  });


  const ledgerFields = {confidence:'Confidence', autonomy:'Autonomy', actor_type:'Actor type'};
  const filterKeys = Object.keys(ledgerFields);
  $('#filters').innerHTML = filters(D.incidents, ledgerFields, '');
  let sortKey = 'date', direction = -1, expanded = null;
  const columns = {date:'Date', title:'Title', actor:'Actor', autonomy:'Autonomy', confidence:'Confidence', ai_role:'Roles'};
  function roleChart(items) {
    const counts = new Map();
    items.forEach(item => {
      for (const role of new Set(item.ai_role)) counts.set(role, (counts.get(role) || 0) + 1);
    });
    const ranked = [...counts].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
    const roles = ranked.slice(0,10);
    if (ranked.length > 10) {
      const folded = new Set(ranked.slice(10).map(([role]) => role));
      roles.push(['Other', items.filter(item => item.ai_role.some(role => folded.has(role))).length]);
    }
    const host = $('#roles'), width = host.clientWidth, left = Math.min(165, width*.45);
    const height = 22;
    const body = roles.map(([role, count], i) => {
      const y = 24+i*height, barWidth = (width-left-20)*count/Math.max(...roles.map(([,value]) => value));
      const radius = Math.min(4,barWidth/2);
      const right = left+barWidth, bottom = y+14;
      const path = `M${left} ${y}H${right-radius}Q${right} ${y} ${right} ${y+radius}V${bottom-radius}Q${right} ${bottom} ${right-radius} ${bottom}H${left}Z`;
      return `<g data-role="${i}"><rect y="${y}" width="${width}" height="${height}" fill="var(--clear)"/>`
        + label(left-8, y+11, role, 'end') + `<path d="${path}" fill="${role === 'Other' ? 'var(--other)' : color(7)}"/></g>`;
    }).join('');
    const maxCount = Math.max(0,...roles.map(([,value]) => value));
    const axis = maxCount ? label(left, 15, '0') + label(width-20, 15, fmt(maxCount), 'end') : '';
    host.innerHTML = '<h3>AI roles in matching incidents</h3>'
      + (roles.length ? svg(width, 24+roles.length*height, axis+body, 'AI role counts') : '<p>No matching roles.</p>')
      + numbers(['Role','Incidents'], roles);
    host.querySelectorAll('[data-role]').forEach(group => {
      group.onpointermove = group.onpointerdown = event => showTip(event, roles[group.dataset.role].join(': '));
      group.onpointerleave = event => { if (event.pointerType === 'mouse') clearTip(); };
    });
  }

  function incidentRow(item) {
    const isExpanded = expanded === item.id;
    const cells = Object.keys(columns).map(key => {
      let value = item[key];
      if (Array.isArray(value)) value = value.join(', ');
      const content = key === 'title'
        ? `<button class="expand" aria-expanded="${isExpanded}">${esc(value)}</button>`
        : esc(value);
      return `<td>${content}</td>`;
    });
    let row = `<tr data-id="${esc(item.id)}">${cells.join('')}</tr>`;
    if (isExpanded) {
      const sources = item.sources.map(s => `<li>${link(s.url,s.title)} · ${esc(s.publisher)}</li>`).join('');
      row += `<tr><td colspan="${cells.length}"><p>${esc(item.summary)}</p>`
        + `<p><b>Outcome</b> · ${esc(item.outcome)}</p>`
        + `<p><b>Models</b> · ${esc(item.models.join(', ') || 'Unspecified')}</p>`
        + `<b>Sources</b><ul>${sources}</ul></td></tr>`;
    }
    return row;
  }

  function ledger() {
    const query = $('#search').value.toLowerCase().trim();
    const matches = D.incidents.filter(item => {
      const selected = filterKeys.every(key => !$('#'+key).value || $('#'+key).value === item[key]);
      if (!selected || !query) return selected;
      const fields = [item.title,item.date,item.disclosed,item.actor,item.actor_type,item.confidence,item.autonomy,
        item.summary,item.outcome,...item.ai_role,...item.models,...item.sources.flatMap(s=>[s.title,s.publisher])];
      return fields.join(' ').toLowerCase().includes(query);
    });
    matches.sort((a,b) => direction * String(a[sortKey]).localeCompare(String(b[sortKey])));
    roleChart(matches);
    $('#count').textContent = `${matches.length} documented incidents`;
    $('#ledger').innerHTML = `<table><thead><tr>${sortHeaders(columns, sortKey, direction)}</tr></thead><tbody>${matches.map(incidentRow).join('')}</tbody></table>`;
  }
  $('#ledger').onclick = event => {
    const button = event.target.closest('[data-sort]');
    const row = event.target.closest('[data-id]');
    if (button) {
      direction = button.dataset.sort === sortKey ? -direction : 1;
      sortKey = button.dataset.sort;
    } else if (row) {
      expanded = expanded === row.dataset.id ? null : row.dataset.id;
    } else {
      return;
    }
    ledger();
    if (event.detail === 0) {
      const selector = button ? `[data-sort="${sortKey}"]` : `[data-id="${CSS.escape(row.dataset.id)}"] button`;
      $('#ledger').querySelector(selector)?.focus();
    }
  };
  $('#filters').oninput = ledger;

  function renderMonthly() {
    $('#harm').innerHTML = '<div class="chart"></div>'.repeat(4);
    const hosts = $('#harm').children;
    monthly(hosts[0], ransomware.name, sectorMode ? sectors : [ransomware], {top:true, stack:sectorMode});
    monthly(hosts[1], cves.name, [cves]);
    monthly(hosts[2], kev.name, [kev,linked]);
    monthly(hosts[3], ai.name, autonomy, {stack:true});
  }

  function renderCharts() {
    renderMonthly();
    trends();
    cost();
    drawCatalogue?.();
    ledger();
  }

  renderCharts();
  let width = innerWidth;
  window.addEventListener('resize', () => {
    if (width !== innerWidth) {
      width = innerWidth;
      clearTip();
      renderCharts();
    }
  });
}

fetch('data/data.json').then(response => {
  if (!response.ok) throw Error(response.statusText);
  return response.json();
}).then(dashboard).catch(error => {
  document.querySelector('#subtitle').textContent = 'Could not load the dashboard: ' + error.message;
});
