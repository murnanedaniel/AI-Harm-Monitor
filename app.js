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
  const measure = (name,values,c) => ({name, values:cut(values), c});
  const ransomware = measure('Ransomware victim claims', S.ransomware, color(1));
  const cves = measure('New CVEs', S.cves, color(2));
  const kev = measure('KEV additions', S.kev, color(3));
  const linked = measure('Ransomware-linked', S.kev_ransomware, color(4));
  linked.dash = true;
  const ramp = {'assist':'var(--assist)', 'semi-autonomous':'var(--semi)', 'autonomous':'var(--auto)'};
  const autonomy = Object.entries(ramp).map(([name,c]) => measure(name, S.autonomy[name], c));
  const aiCounts = months.map((_,i) => autonomy[0].values[i] == null ? null : sum(autonomy.map(v => v.values[i])));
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
  const link = (url,title) => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}">${esc(title)}</a>` : esc(title);
  $('#snapshot').textContent = 'Data snapshot: ' + D.fetched_at.slice(0,10);
  const recentMonths = new Set(months.slice(-13,-1));
  const recentCases = D.incidents.filter(item => recentMonths.has(item.date.slice(0,7)));
  $('#stats').innerHTML = [ransomware,cves,kev,ai].map(series => {
    const recent = series.values.slice(-13,-1), prior = series.values.slice(-25,-13);
    const total = recent.includes(null) ? null : sum(recent);
    const change = total == null || prior.includes(null) || !sum(prior) ? null : (total/sum(prior)-1)*100;
    const comparison = change == null ? 'Change unavailable' : `${change >= 0 ? '+' : ''}${Math.round(change)}% vs prior 12 months`;
    let share = '';
    if (series === ai && total) {
      const advanced = sum(autonomy.slice(1).flatMap(e => e.values.slice(-13,-1)));
      const mix = ['CONFIRMED','STRONG','SUSPECTED'].map(level =>
        recentCases.filter(item => item.confidence === level).length + ' ' + level.toLowerCase());
      share = `<small>${esc(mix.join(' / '))}</small><small>${esc(Math.round(100*advanced/total))}% semi-autonomous or autonomous</small>`;
    }
    return `<div class="tile" style="--mark:${series.c}">${esc(series.name)}<strong>${esc(fmt(total))}</strong><small>${esc(comparison)}</small>${share}</div>`;
  }).join('') + `<small class="period">Last 12 complete months (${esc(months[n-13])} to ${esc(months[n-2])}) compared with the 12 before.</small>`;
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
  document.addEventListener('pointerdown', event => { if (!event.target.closest('#harm svg, #trend svg, [data-role], [data-year], #tip')) clearTip(); });
  const line = (x1,y1,x2,y2,stroke='var(--grid)',more='') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${more}/>`;
  const label = (x,y,text,anchor='start') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;
  const svg = (width,height,body,title) => `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">${body}</svg>`;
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
        return `<path d="${path}" fill="${entry.c}" opacity="${i === n-1 ? .45 : 1}"/>`;
      }).join('');
    }).join('');
  }

  function seriesLine(entry, x, y) {
    let path = '', partial = '', connected = false;
    entry.values.forEach((value, i) => {
      if (value == null) {
        connected = false;
        return;
      }
      if (i === n-1) {
        if (connected) {
          partial = line(x(i-1), y(entry.values[i-1]), x(i), y(value), entry.c, `stroke-width="2" opacity=".45" ${entry.dash ? 'stroke-dasharray="4 4"' : ''}`);
        }
        partial += `<circle cx="${x(i)}" cy="${y(value)}" r="3" fill="var(--bg)" stroke="${entry.c}"/>`;
      } else {
        path += `${connected ? 'L' : 'M'}${x(i)} ${y(value)} `;
        connected = true;
      }
    });
    const dash = entry.dash ? 'stroke-dasharray="4 4"' : '';
    return `<path d="${path}" fill="none" stroke="${entry.c}" stroke-width="2" ${dash}/>${partial}`;
  }

  function milestoneLines(x, high, bottom, top) {
    return marks.map((mark, j) => {
      const at = x(mark.i), textY = high - 8 - (j % 3) * 15;
      const title = `<title>${esc(mark.title)}</title>`;
      const marker = `<line x1="${at}" x2="${at}" y1="${top ? textY+3 : high}" y2="${bottom}" stroke="var(--other)" opacity=".55">${title}</line>`;
      return marker + (top ? `<text x="${at}" y="${textY}" text-anchor="middle">${title}${esc(mark.short)}</text>` : '');
    }).join('');
  }

  function monthly(host, title, entries, {stack = false, trend = false, top = false} = {}) {
    const width = Math.max(270, Math.floor(host.clientWidth));
    const height = trend ? 270 : top ? 225 : 155;
    const left = 39, right = 64, bottom = height - 23, high = top ? 62 : 14;
    const step = (width - left - right) / n;
    const x = i => left + (i + .5) * step;
    const values = stack
      ? months.map((_, i) => entries.every(e => e.values[i] == null) ? null : sum(entries.map(e => e.values[i])))
      : entries.flatMap(e => e.values);
    const observed = values.filter(Number.isFinite);
    const max = Math.max(1, ...observed);
    const magnitude = 10 ** Math.floor(Math.log10(max));
    const lowerPower = trend ? Math.floor(Math.log10(Math.min(50, ...observed.filter(v => v > 0)))) : 0;
    const upperPower = trend ? Math.ceil(Math.log10(Math.max(200, max))) : 0;
    const lower = trend ? 10 ** lowerPower : 0;
    const upper = trend ? 10 ** upperPower : Math.ceil(max / magnitude) * magnitude;
    const y = value => {
      const fraction = trend ? Math.log(value/lower) / Math.log(upper/lower) : value/upper;
      return bottom - (bottom - high) * fraction;
    };
    const ticks = trend
      ? Array.from({length:upperPower-lowerPower+1}, (_, i) => 10 ** (lowerPower+i))
      : [0, upper/2, upper];
    const axisFormat = new Intl.NumberFormat('en-US', {notation:'compact', maximumSignificantDigits:2});
    let body = ticks.map(v => line(left, y(v), width-right, y(v)) + label(left-5, y(v)+4, axisFormat.format(v), 'end')).join('');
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
    if (!trend) body += milestoneLines(x, high, bottom, top);
    body += stack ? stackedBars(entries, x, y, step) : entries.map(e => seriesLine(e, x, y)).join('');
    if (!trend && entries.length === 1 && entries[0].values[n-2] != null) {
      const endValue = entries[0].values[n-2];
      body += label(x(n-2)+6, Math.min(bottom-2, Math.max(high+12, y(endValue)+4)), fmt(endValue));
    }
    if (entries[0] === kev && !trend) {
      const initial = months.indexOf(S.kev_initial_load);
      if (initial >= 0 && kev.values[initial] != null) {
        body += label(x(initial)+5, Math.max(high+10, y(kev.values[initial])-8), 'Initial catalog load');
      }
    }
    if (!observed.length) body += label(width/2, (bottom+high)/2, 'No observations in this window', 'middle');
    body += line(0, high, 0, bottom, 'var(--ink)', 'class="cross" visibility="hidden"');

    const selector = top ? '<label>View<select id="sector"><option>Total</option><option>By sector</option></select></label>' : '';
    const rowTitle = i => months[i] + (i === n-1 ? ' (partial)' : '');
    const rows = months.map((_, i) => [rowTitle(i), ...entries.map(e => fmt(e.values[i]))]);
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
    function inspect(event) {
      const bounds = graph.getBoundingClientRect();
      const position = (event.clientX - bounds.left) * width / bounds.width;
      const i = Math.min(n-1, Math.max(0, Math.floor((position-left)/step)));
      const targets = trend ? [graph] : document.querySelectorAll('#harm svg');
      targets.forEach(target => {
        const cross = target.querySelector('.cross');
        cross.setAttribute('x1', x(i));
        cross.setAttribute('x2', x(i));
        cross.setAttribute('visibility', 'visible');
      });
      const list = trend ? entries : [ransomware, ...(sectorMode ? sectors : []), cves, kev, linked, ai, ...autonomy];
      const message = [rowTitle(i), ...list.map(e => `${e.name}: ${fmt(e.values[i])}`)];
      message.push(...marks.filter(m => m.i === i).map(m => m.title));
      if (months[i] === '2021-11') message.push('KEV initial catalog load');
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
    const host = $('#trend'), dates = D.months.slice(0, -1);
    const values = S.cves.slice(0, -1);
    const fit = regression(values, '2019-01', '2022-11', dates);
    const width = Math.max(270, host.clientWidth), height = 290;
    const left = 44, right = 18, high = 48, bottom = height-54;
    const x = i => left + i*(width-left-right)/(dates.length-1);
    const positive = values.filter(v => v > 0);
    const lower = Math.max(1, Math.min(...positive)*.8);
    const upper = Math.max(...positive)*1.2;
    const y = v => bottom-(bottom-high)*Math.log(v/lower)/Math.log(upper/lower);
    let body = `<defs><clipPath id="cve-trend-clip"><rect x="${left}" y="${high}" width="${width-left-right}" height="${bottom-high}"/></clipPath></defs>`;
    for (const tick of [500,1000,2000,5000,10000,20000,30000,50000,100000]) {
      if (tick >= lower && tick <= upper) body += line(left,y(tick),width-right,y(tick))+label(left-5,y(tick)+4,fmt(tick),'end');
    }
    dates.forEach((date,i) => {
      if (date.endsWith('-01') && (width > 500 || Number(date.slice(0,4))%2 === 1)) body += label(x(i),bottom+18,date.slice(0,4),'middle');
    });
    let path = '', connected = false;
    values.forEach((value,i) => {
      if (!(value > 0)) { connected = false; return; }
      path += `${connected ? 'L' : 'M'}${x(i)} ${y(value)} `;
      connected = true;
    });
    const projection = fit ? dates.map((_,i) => `${i ? 'L' : 'M'}${x(i)} ${y(fit.at(i))}`).join(' ') : '';
    body += `<g clip-path="url(#cve-trend-clip)"><path d="${path}" fill="none" stroke="${color(2)}" stroke-width="2"/><path d="${projection}" fill="none" stroke="${color(2)}" stroke-width="2" stroke-dasharray="4 4"/></g>`;
    const last = dates.length-1;
    if (values[last] != null) {
      body += `<rect x="0" y="0" width="${width}" height="41" fill="var(--bg)"/>`;
      body += label(width-right,15,`${dates[last]}: ${fmt(values[last])}`,'end');
      if (fit) body += label(width-right,32,`${fmt(values[last]/fit.at(last))}x the projected count`,'end');
    }
    host.innerHTML = '<h3>New CVEs per month (log scale)</h3>' + svg(width,height,body,'New CVEs and pre-2023 trend')
      + numbers(['Month','New CVEs','Pre-2023 trend'], dates.map((date,i) => [date,fmt(values[i]),fit ? fmt(fit.at(i)) : '-']));
    const graph = host.querySelector('svg');
    graph.onpointermove = graph.onpointerdown = event => {
      const bounds = graph.getBoundingClientRect();
      const i = Math.max(0,Math.min(last,Math.round(((event.clientX-bounds.left)*width/bounds.width-left)/(width-left-right)*last)));
      showTip(event,`${dates[i]}\nNew CVEs: ${fmt(values[i])}\nPre-2023 trend: ${fit ? fmt(fit.at(i)) : 'Unavailable'}`);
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
  const filterKeys = ['confidence','autonomy','actor_type'];
  const filterLabels = ['Confidence','Autonomy','Actor type'];
  $('#filters').innerHTML = filterKeys.map((key,i) => {
    const values = [...new Set(D.incidents.map(item => item[key]))].sort();
    const options = values.map(value => `<option>${esc(value)}</option>`).join('');
    return `<label>${filterLabels[i]}<select id="${key}"><option value="">All</option>${options}</select></label>`;
  }).join('') + '<label>Search<input id="search" type="search" placeholder="Search incidents"></label>';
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
    const headers = Object.entries(columns).map(([key,title]) => {
      const current = sortKey === key;
      const order = current ? (direction === 1 ? 'ascending' : 'descending') : 'none';
      const arrow = current ? (direction === 1 ? '↑' : '↓') : '↕';
      return `<th aria-sort="${order}"><button data-sort="${key}">${title} ${arrow}</button></th>`;
    });
    $('#ledger').innerHTML = `<table><thead><tr>${headers.join('')}</tr></thead><tbody>${matches.map(incidentRow).join('')}</tbody></table>`;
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

  function renderCharts() {
    $('#harm').innerHTML = '<div class="chart"></div>'.repeat(4);
    const hosts = $('#harm').children;
    monthly(hosts[0], ransomware.name, sectorMode ? sectors : [ransomware], {top:true, stack:sectorMode});
    monthly(hosts[1], cves.name, [cves]);
    monthly(hosts[2], kev.name, [kev,linked]);
    monthly(hosts[3], ai.name, autonomy, {stack:true});
    trends();
    cost();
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
