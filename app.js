(function(){
  var COUNTRIES = ['Україна','Польща','Німеччина','Литва','Чехія','Словаччина','Румунія','Угорщина','Молдова','Інша'];
  var SYM = {UAH:'₴', EUR:'€', USD:'$'};
  var FILTERS = [['all','Усі'],['open','Вільні'],['ua','По Україні'],['intl','Міжнародні']];
  var ST = {open:'Вільна', taken:'Є перевізник', agreeing:'Чекає підтвердження', agreed:'Домовились'};
  var filter = 'all', orders = [], me, store, profile = null, cur = null, later = {}, mem = {};

  function h(t, a, kids){
    var e = document.createElement(t);
    for(var k in (a||{})){ if(k==='text') e.textContent = a[k]; else if(k==='class') e.className = a[k]; else e.setAttribute(k, a[k]); }
    (kids||[]).forEach(function(c){ e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function $(id){ return document.getElementById(id); }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return mem[k] || null; } }
  function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){ mem[k] = v; } }

  // ===== Supabase =====
  var SB_URL = 'https://jcrcbwweuagekacqymuc.supabase.co';
  var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpjcmNid3dldWFnZWthY3F5bXVjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1MjExNDAsImV4cCI6MjEwODA5NzE0MH0.huVqcBKgGabK0qKWXFdO_FwbDheZ8PN8xYr-2Q6ZS1w';
  var HEAD = {apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json'};

  me = lsGet('rejs_id');
  if(!me){ me = 'u' + Math.random().toString(36).slice(2) + Date.now().toString(36); lsSet('rejs_id', me); }
  try{ profile = JSON.parse(lsGet('rejs_profile') || 'null'); }catch(e){ profile = null; }
  function isCarrier(){ return !!(profile && profile.ok && profile.name && profile.phone && profile.plate); }

  var notes = $('notes');
  function showErr(t){ notes.textContent = ''; if(t) notes.appendChild(h('p',{class:'note',text:t})); }
  function toOrder(r){ return {id:r.id, fromCity:r.from_city, fromCountry:r.from_country, toCity:r.to_city, toCountry:r.to_country, cargo:r.cargo, weight:r.weight, date:r.date, price:r.price, currency:r.currency, contact:r.contact, status:r.status, createdBy:r.created_by, takenBy:r.taken_by, carrier:r.carrier}; }
  function toRow(o){ return {from_city:o.fromCity, from_country:o.fromCountry, to_city:o.toCity, to_country:o.toCountry, cargo:o.cargo, weight:o.weight, date:o.date || null, price:o.price, currency:o.currency, contact:o.contact, status:'open', created_by:o.createdBy}; }
  function req(path, opt){ return fetch(SB_URL + '/rest/v1/' + path, opt).then(function(r){ if(!r.ok) throw new Error(r.status); return r; }); }
  var onData = null;
  function load(){
    return req('orders?select=*&status=neq.cancelled&order=created_at.desc', {headers:HEAD}).then(function(r){ return r.json(); }).then(function(rows){ showErr(''); if(onData) onData(rows.map(toOrder)); }).catch(function(){ showErr('Не вдалося завантажити заявки. Перевірте з’єднання або налаштування Supabase.'); });
  }
  store = {
    subscribe: function(cb){ onData = cb; load(); setInterval(load, 8000); },
    create: function(o){ return req('orders', {method:'POST', headers:Object.assign({Prefer:'return=minimal'}, HEAD), body:JSON.stringify(toRow(o))}).then(load); },
    // змінює заявку лише якщо вона ще має статус from (захист від одночасних дій)
    update: function(id, body, from){
      return req('orders?id=eq.' + encodeURIComponent(id) + '&status=eq.' + from, {method:'PATCH', headers:Object.assign({Prefer:'return=representation'}, HEAD), body:JSON.stringify(body)})
        .then(function(r){ return r.json(); }).then(function(rows){ if(!rows.length) throw new Error('changed'); return load(); });
    }
  };

  // ===== Вкладки =====
  var VIEWS = {board:['board','tabBoard'], 'new':['newSec','tabNew'], cab:['cabSec','tabCab'], inbox:['inboxSec','tabInbox']};
  function tab(n){
    if(n === true) n = 'new'; if(n === false) n = 'board';
    Object.keys(VIEWS).forEach(function(k){ $(VIEWS[k][0]).hidden = k !== n; $(VIEWS[k][1]).className = k === n ? 'on' : ''; });
  }
  Object.keys(VIEWS).forEach(function(k){ $(VIEWS[k][1]).addEventListener('click', function(){ tab(k); }); });

  // ===== Форма заявки =====
  [$('fk'), $('tk')].forEach(function(s, i){
    COUNTRIES.forEach(function(c){ s.appendChild(h('option',{value:c,text:c})); });
    s.value = i === 0 ? 'Україна' : 'Польща';
  });
  function flash(text, bad){ var m = $('fmsg'); m.textContent = text; m.className = 'msg' + (bad ? ' err' : ''); }
  $('form').addEventListener('submit', function(e){
    e.preventDefault();
    var fc = $('fc').value.trim(), tc = $('tc').value.trim(), cargo = $('cargo').value.trim(), ct = $('ct').value.trim();
    if(!fc || !tc || !cargo || !ct){ flash('Заповніть міста, опис вантажу та контакт.', true); return; }
    var o = {fromCity:fc, fromCountry:$('fk').value, toCity:tc, toCountry:$('tk').value, cargo:cargo,
      weight:Number($('w').value) || 0, date:$('d').value, price:Number($('p').value) || 0, currency:$('cur').value, contact:ct, createdBy:me};
    $('send').disabled = true;
    store.create(o).then(function(){
      $('form').reset(); $('fk').value = 'Україна'; $('tk').value = 'Польща'; flash('');
      $('send').disabled = false; tab('board');
    }).catch(function(){ $('send').disabled = false; flash('Не вдалося опублікувати. Перевірте налаштування Supabase і спробуйте ще раз.', true); });
  });

  // ===== Картка заявки =====
  function money(o){ return o.price ? Number(o.price).toLocaleString('uk-UA') + ' ' + (SYM[o.currency] || '') : ''; }
  function card(o){
    var mine = o.createdBy === me, byMe = o.takenBy === me, c = o.carrier || {}, st = o.status;
    var who = [c.name, c.phone, [c.plate, c.vehicle].filter(Boolean).join(' · ')].filter(Boolean).join(', ');
    var meta = h('div',{class:'meta'});
    [['Вантаж', o.cargo], ['Вага', o.weight ? o.weight + ' кг' : ''], ['Дата', o.date ? new Date(o.date).toLocaleDateString('uk-UA') : ''], ['Ціна', money(o)]].forEach(function(p){
      if(p[1]) meta.appendChild(h('span',{},[p[0] + ': ', h('b',{text:p[1]})]));
    });
    var act = h('div',{class:'act'});
    function say(t){ act.appendChild(h('span',{class:'contact',text:t})); }
    function btn(t, cls, fn){
      var b = h('button',{type:'button',class:cls || '',text:t});
      b.addEventListener('click', function(){
        b.disabled = true;
        fn().then(function(){ b.disabled = false; }, function(){ b.disabled = false; alert('Не вдалося виконати дію. Заявку могли змінити. Оновіть сторінку.'); });
      });
      act.appendChild(b);
    }
    if(st === 'open' && !mine){
      var tb = h('button',{class:'primary',type:'button',text:'Взяти замовлення'});
      tb.addEventListener('click', function(){
        if(!isCarrier()){ openSettings(true); return; }
        tb.disabled = true;
        store.update(o.id, {status:'taken', taken_by:me, carrier:profile}, 'open').catch(function(){ tb.disabled = false; alert('Не вдалося взяти заявку. Можливо, її вже взяли.'); });
      });
      act.appendChild(tb);
    }
    if(mine){
      if(st === 'taken') say('Перевізник: ' + who + '. Домовтесь про деталі, а потім перевізник підтвердить це в «Пошті заявок».');
      if(st === 'agreeing'){ say('Перевізник ' + (c.name || '') + ' каже, що ви домовились.'); btn('Підтвердити домовленість', 'primary', function(){ openConfirm(o); return Promise.resolve(); }); }
      if(st === 'agreed') say('Домовились ✓ Перевізник: ' + who + '.');
      if(st === 'open' || st === 'taken') btn('Скасувати заявку', '', function(){ if(!confirm('Скасувати цю заявку?')) return Promise.resolve(); return store.update(o.id, {status:'cancelled'}, st); });
    } else if(byMe){
      if(st === 'taken'){
        say('Ви взяли заявку. Контакт замовника: ' + o.contact);
        btn('Ми домовились', 'primary', function(){ return store.update(o.id, {status:'agreeing'}, 'taken'); });
        btn('Відмовитись', '', function(){ return store.update(o.id, {status:'open', taken_by:null, carrier:null}, 'taken'); });
      }
      if(st === 'agreeing') say('Чекаємо, поки клієнт підтвердить домовленість.');
      if(st === 'agreed') say('Клієнт підтвердив рейс ✓ Контакт замовника: ' + o.contact);
    } else if(st !== 'open') act.appendChild(h('span',{class:'badge',text:'Вже взято іншим перевізником'}));
    var intl = o.fromCountry !== o.toCountry;
    return h('article',{class:'card'},[
      h('div',{class:'top'},[
        h('p',{class:'route',text:o.fromCity + ' → ' + o.toCity}),
        h('span',{class:'badge' + (st === 'open' || st === 'agreed' ? ' open' : ''),text:ST[st] || st})
      ]),
      h('div',{class:'meta'},[h('span',{text:o.fromCountry + ' → ' + o.toCountry + (intl ? ' · міжнародне' : '')})]),
      meta, act
    ]);
  }

  // ===== Списки =====
  function matches(o){
    if(filter === 'open') return o.status === 'open';
    if(filter === 'ua') return o.fromCountry === 'Україна' && o.toCountry === 'Україна';
    if(filter === 'intl') return o.fromCountry !== o.toCountry;
    return true;
  }
  function fillList(id, arr, empty){
    var el = $(id); el.textContent = '';
    if(!arr.length){ el.appendChild(h('p',{class:'empty',text:empty})); return; }
    arr.forEach(function(o){ el.appendChild(card(o)); });
  }
  function render(){
    var deals = orders.filter(function(o){ return o.status === 'agreed' && (o.createdBy === me || o.takenBy === me); });
    var inbox = orders.filter(function(o){ return o.takenBy === me && ['taken','agreeing','agreed'].indexOf(o.status) > -1; });
    fillList('list', orders.filter(matches), orders.length ? 'За цим фільтром заявок немає.' : 'Поки що немає заявок. Створіть першу.');
    fillList('cabList', deals, 'Поки що немає домовленостей.');
    fillList('inboxList', inbox, 'Ви ще не брали заявок.');
    $('tabCab').hidden = !deals.length;
    $('tabInbox').hidden = !isCarrier();
    if($('cfBox').hidden){
      var o = orders.filter(function(x){ return x.createdBy === me && x.status === 'agreeing' && !later[x.id]; })[0];
      if(o) openConfirm(o);
    }
  }
  var fl = $('filters');
  FILTERS.forEach(function(f){
    var b = h('button',{type:'button',text:f[1]}); if(f[0] === filter) b.className = 'on';
    b.addEventListener('click', function(){ filter = f[0]; Array.prototype.forEach.call(fl.children, function(c){ c.className = ''; }); b.className = 'on'; render(); });
    fl.appendChild(b);
  });

  // ===== Підтвердження домовленості (slide to accept) =====
  function openConfirm(o){
    cur = o; var c = o.carrier || {};
    $('cfBody').textContent = '';
    $('cfBody').appendChild(h('p',{},[
      'Перевізник ', h('b',{text:c.name || '—'}), ' каже, що ви домовились про рейс ', h('b',{text:o.fromCity + ' → ' + o.toCity}),
      '. Телефон: ' + (c.phone || '—') + '. Авто: ' + ([c.plate, c.vehicle].filter(Boolean).join(', ') || '—') + '.'
    ]));
    $('sl').value = 0; $('sl').disabled = false; $('cfErr').textContent = ''; $('cfBox').hidden = false;
  }
  $('sl').addEventListener('input', function(){
    if(+this.value >= 97 && cur){
      var sl = this, o = cur; sl.disabled = true;
      store.update(o.id, {status:'agreed'}, 'agreeing').then(function(){ $('cfBox').hidden = true; cur = null; })
        .catch(function(){ sl.disabled = false; sl.value = 0; $('cfErr').textContent = 'Не вдалося підтвердити. Спробуйте ще раз.'; });
    }
  });
  $('sl').addEventListener('change', function(){ if(+this.value < 97) this.value = 0; });
  $('cfLater').addEventListener('click', function(){ if(cur) later[cur.id] = true; cur = null; $('cfBox').hidden = true; });

  // ===== Налаштування: профіль перевізника та API =====
  function openSettings(needCarrier){
    var p = profile || {};
    $('pn').value = p.name || ''; $('pp').value = p.phone || ''; $('pl').value = p.plate || ''; $('pv').value = p.vehicle || ''; $('pok').checked = !!p.ok;
    $('carSt').textContent = isCarrier() ? 'Статус: перевізник підтверджений ✓' : (needCarrier ? 'Щоб брати замовлення, заповніть профіль і підтвердіть, що ви перевізник.' : 'Статус: профіль не заповнено.');
    $('pmsg').textContent = ''; $('setBox').hidden = false;
  }
  $('gear').addEventListener('click', function(){ openSettings(false); });
  $('setX').addEventListener('click', function(){ $('setBox').hidden = true; });
  $('setBox').addEventListener('click', function(e){ if(e.target === this) this.hidden = true; });
  $('pSave').addEventListener('click', function(){
    var p = {name:$('pn').value.trim(), phone:$('pp').value.trim(), plate:$('pl').value.trim(), vehicle:$('pv').value.trim(), ok:$('pok').checked};
    if(!p.name || !p.phone || !p.plate || !p.ok){ $('pmsg').textContent = 'Вкажіть ім’я, телефон, номер авто й поставте галочку.'; return; }
    profile = p; lsSet('rejs_profile', JSON.stringify(p)); $('setBox').hidden = true; render();
  });
  $('pClear').addEventListener('click', function(){ profile = null; lsSet('rejs_profile', 'null'); $('setBox').hidden = true; tab('board'); render(); });
  var A = '-H "apikey: ' + SB_KEY + '" -H "Authorization: Bearer ' + SB_KEY + '"';
  $('apiBox').textContent = [
    '# Створити заявку',
    'curl -X POST "' + SB_URL + '/rest/v1/orders" ' + A + ' -H "Content-Type: application/json" -d \'{"from_city":"Київ","from_country":"Україна","to_city":"Варшава","to_country":"Польща","cargo":"10 палет","contact":"+38 050 000 00 00"}\'',
    '',
    '# Отримати вільні заявки',
    'curl "' + SB_URL + '/rest/v1/orders?select=*&status=eq.open" ' + A,
    '',
    '# Поля: from_city, from_country, to_city, to_country, cargo, weight, date, price, currency, contact',
    '# Статуси: open, taken, agreeing, agreed, cancelled',
    '# Посилання з даними (на хостингу): ?new=1&fromCity=Київ&toCity=Варшава&cargo=10%20палет',
    '# З коду сторінки: fillOrder({fromCity:"Київ", toCity:"Варшава"})'
  ].join('\n');
  $('apiBtn').addEventListener('click', function(){ $('apiBox').hidden = !$('apiBox').hidden; });

  // ===== Передача даних у форму (URL і код) =====
  var MAP = {fromCity:'fc', fromCountry:'fk', toCity:'tc', toCountry:'tk', cargo:'cargo', weight:'w', date:'d', price:'p', currency:'cur', contact:'ct'};
  function fill(vals){
    Object.keys(MAP).forEach(function(k){
      if(vals[k] === undefined || vals[k] === null || vals[k] === '') return;
      var el = $(MAP[k]);
      if(el.tagName === 'SELECT' && !Array.prototype.some.call(el.options, function(o){ return o.value === String(vals[k]); })) return;
      el.value = vals[k];
    });
  }
  window.fillOrder = function(vals){ fill(vals || {}); tab('new'); };
  try{
    var q = new URLSearchParams(location.search), fromUrl = {};
    Object.keys(MAP).forEach(function(k){ if(q.has(k)) fromUrl[k] = q.get(k); });
    fill(fromUrl);
    if(q.get('new') === '1' || Object.keys(fromUrl).length) tab('new');
  }catch(e){}

  // ===== Старт =====
  store.subscribe(function(list){ orders = list; render(); });
  render();
})();
