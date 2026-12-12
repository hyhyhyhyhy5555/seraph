// Shared, offline interactions for the ten Seraph home studies.
(() => {
  const form = document.querySelector('form[data-search]');
  const input = form.querySelector('input[type=search]');
  const ai = form.dataset.search === 'ai';
  const devices = [
    ['세탁기', '삼성전자', 'WW90T3000KW', '드럼 비스포크 4C 급수 오류 탈수'],
    ['세탁기', 'LG전자', 'FX25EA', '드럼 트롬 통세척 탈수'],
    ['TV', '삼성전자', 'KQ65QC67AFXKR', '티비 텔레비전 QLED 리모컨'],
    ['TV', 'LG전자', 'OLED55C4KNA', '티비 텔레비전 올레드 리모컨'],
    ['에어컨', 'LG전자', 'SQ07P9JWAJ', '휘센 필터 청소 냉방'],
    ['에어컨', '삼성전자', 'AF17B7538TZ', '무풍 필터 청소 냉방'],
    ['냉장고', '삼성전자', 'RF85C90F1AP', '비스포크 온도'],
    ['냉장고', 'LG전자', 'M875AAA031', '디오스 온도'],
    ['청소기', 'LG전자', 'AX9988WE', '무선 코드제로 필터'],
    ['청소기', '다이슨', 'V15', '무선 dyson 필터'],
    ['공기청정기', 'LG전자', 'AS283DWFA', '퓨리케어 필터'],
    ['밥솥', '쿠쿠', 'CRP-P0609S', '전기 압력 취사'],
    ['노트북', 'LG전자', '16Z90S', '그램 컴퓨터 PC'],
    ['노트북', '삼성전자', 'NT960XGK', '갤럭시북 컴퓨터 PC'],
    ['스마트폰', '삼성전자', 'SM-S921N', '갤럭시 S24 휴대폰 모바일'],
    ['스마트폰', 'Apple', 'iPhone 15', '애플 아이폰 휴대폰 모바일'],
    ['건조기', 'LG전자', 'RD20WNA', '트롬 필터'],
    ['식기세척기', 'LG전자', 'DUBJ1E', '디오스'],
    ['전자레인지', '삼성전자', 'MS23K3513AK', '전자렌지'],
    ['정수기', '쿠쿠', 'CP Series', '필터 교체'],
    ['가습기', 'Boneco', 'U350', '보네코 물통 세척'],
  ];
  const categories = [...new Set(devices.map(d => d[0]))];
  const normalize = s => s.toLowerCase().replace(/[\s-]/g, '').replaceAll('삼성전자','삼성')
    .replaceAll('samsung','삼성').replaceAll('엘지','lg').replaceAll('lg전자','lg');
  const match = query => devices.filter(d => query.trim().split(/\s+/).every(
    term => normalize(d.join(' ')).includes(normalize(term))));
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const caption = d => d[1] + ' ' + d[0] + ' · ' + d[2];
  const button = (key, value, label, cls = '') =>
    `<button type="button" class="${cls}" data-${key}="${escape(value)}">${label}</button>`;
  const row = d => button('model', d[2], `<span>${d[1]} ${d[0]}<small>${d[2]}</small></span>›`, 'sa-row');

  const dialog = document.createElement('dialog');
  dialog.className = 'sa-sheet';
  dialog.setAttribute('aria-labelledby', 'sa-heading');
  const list = document.createElement('div');
  list.className = 'sa-list';
  list.id = 'sa-suggestions';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', '추천 검색어');
  list.hidden = true;
  document.body.append(dialog, list);
  const stack = [];
  function show(title, body, focus = false) {
    hideList();
    stack.push({title, body, focus});
    dialog.innerHTML = `<div class="sa-title">
      ${stack.length > 1 ? '<button type="button" data-sa-back aria-label="뒤로 가기">‹</button>' : ''}
      <h2 id="sa-heading">${escape(title)}</h2>
      <button type="button" data-sa-close aria-label="닫기">×</button></div>
      <div class="sa-body">${body}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector(focus ? 'input' : '[data-sa-close]').focus({preventScroll:true});
  }
  dialog.addEventListener('close', () => { stack.length = 0; });
  dialog.addEventListener('click', e => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });

  function browse(name, brand = '') {
    if (!name && !brand) {
      show('제품 선택', '<div class="sa-grid">' + categories.map(c => button('category', c, c)).join('') + '</div>');
      return;
    }
    const all = name ? match(name) : devices;
    const brands = [...new Set(all.map(d => d[1]))];
    const choices = brand ? all.filter(d => normalize(d[1]).includes(normalize(brand))) : all;
    const filter = name && brands.length > 1 ? `<div class="sa-chips">${['', ...brands].map(b =>
      button('filter', b, b || '전체', b === brand ? 'sa-selected' : '')).join('')}</div>` : '';
    const more = button('category', '', '다른 제품 선택', 'sa-secondary');
    show(name || brand, `<div data-sa-group="${escape(name)}">${filter}</div>${
      choices.map(row).join('') || '<p>등록된 설명서가 없어요.</p>'}${more}`);
  }

  function search(q) {
    input.value = q;
    syncClear();
    if (!q) return browse('');
    const found = match(q);
    const content = found.length ? found.map(row).join('') :
      '<p>일치하는 설명서가 없어요. 모델명이나 제조사를 다시 확인해 주세요.</p>' +
      button('category', '', '제품군에서 찾기', 'sa-secondary');
    show('검색 결과', `<p>‘${escape(q)}’ · ${found.length}건</p>${content}` +
      button('ask', q, '이 내용으로 AI에게 질문', 'sa-primary'));
  }

  function detail(id, citation) {
    const d = devices.find(item => item[2] === id);
    if (!d) return search(id);
    const sample = examples.find(x => x[2] === id && x[4] === citation);
    const excerpt = sample ? `<small>목업용 예시 · 실제 설명서와 다를 수 있어요.</small>
      <strong>${sample[4]}</strong><p>${sample[3]}</p>` : '';
    show(d[1] + ' ' + d[0], `<strong>${d[2]}</strong><p>사용설명서 · 한국어</p>` + excerpt +
      button('question', id, '이 설명서로 AI 질문', 'sa-primary') +
      button('category', d[0], '같은 제품군 살펴보기', 'sa-secondary'));
  }

  const examples = [
    ['세탁기에 4C가 떠요', /4c|급수|세탁기.*물이 나오지/i, 'WW90T3000KW', '급수 상태를 확인해 주세요. 수도꼭지가 열려 있는지, 급수 호스가 꺾여 있지 않은지 살펴보세요.', '오류 코드 · 42쪽'],
    ['에어컨 필터는 어떻게 청소하나요?', /에어컨.*필터|필터 청소/, 'SQ07P9JWAJ', '전원을 끈 뒤 필터 종류를 먼저 확인해 주세요. 물로 씻을 수 있는 필터는 그늘에서 완전히 말린 후 사용하세요.', '필터 관리 · 24쪽'],
    ['냉장고 온도는 어디서 바꾸나요?', /냉장고.*온도|냉동실 온도/, 'RF85C90F1AP', '조작부에서 냉장실 또는 냉동실을 선택한 뒤 원하는 온도를 설정하세요.', '온도 조절 · 18쪽'],
    ['세탁 온도를 바꾸고 싶어요', /세탁.*온도/, 'WW90T3000KW', '세탁 코스를 먼저 고른 뒤 온도 버튼을 누르세요. 코스에 따라 선택 가능한 온도가 달라요.', '코스 설정 · 21쪽'],
    ['탈수가 되지 않아요', /탈수|세탁기.*소음/, 'WW90T3000KW', '세탁물이 한쪽으로 쏠려 있지 않은지 살펴보세요. 세탁물을 고르게 펼친 뒤 탈수 코스를 다시 선택해 보세요.', '탈수 · 36쪽'],
    ['세탁이 시작되지 않아요', /세탁.*시작/, 'WW90T3000KW', '문이 완전히 닫혔는지, 예약 세탁이나 잠금 기능이 켜져 있지 않은지 확인해 주세요.', '세탁 시작 · 20쪽'],
    ['냉장고 문이 잘 닫히지 않아요', /냉장고.*닫히/, 'RF85C90F1AP', '식품이나 서랍이 문에 걸리지 않는지, 고무 패킹에 이물질이 없는지 확인해 주세요.', '문 관리 · 32쪽'],
    ['냉장고 안쪽에 물이 맺혀요', /냉장고.*물/, 'RF85C90F1AP', '문을 오래 열어 두면 습기가 들어올 수 있어요. 마른 천으로 물기를 닦고 문이 잘 닫히는지 확인해 주세요.', '이슬 맺힘 · 38쪽'],
    ['냉장고에서 소리가 나요', /냉장고.*소리/, 'RF85C90F1AP', '냉각 중에는 압축기 소리가 들릴 수 있어요. 제품이 벽이나 가구에 닿아 있지 않은지도 살펴보세요.', '작동음 · 39쪽'],
    ['TV 화면이 나오지 않아요', /TV.*화면이 나오지/i, 'KQ65QC67AFXKR', 'TV의 외부 입력이 연결한 기기에 맞게 설정되어 있는지 확인해 주세요.', '외부 입력 · 12쪽'],
    ['TV 화면이 너무 어두워요', /TV.*어두/i, 'KQ65QC67AFXKR', '화면 설정에서 밝기를 조절하고 절전 모드가 켜져 있는지 살펴보세요.', '화면 설정 · 22쪽'],
    ['TV 리모컨이 작동하지 않아요', /리모컨/, 'KQ65QC67AFXKR', '리모컨이 충전되어 있는지 확인하고 TV 수신부 앞의 물건을 치워 주세요.', '리모컨 · 8쪽'],
    ['TV 소리가 나오지 않아요', /TV.*소리/i, 'KQ65QC67AFXKR', '음소거를 해제하고 소리 설정에서 출력 장치를 TV 스피커로 바꿔 보세요.', '소리 설정 · 26쪽'],
    ['에어컨 표시등이 깜빡여요', /에어컨.*표시등/, 'SQ07P9JWAJ', '표시된 코드와 점멸 횟수를 확인해 주세요. 같은 표시가 반복되면 서비스 센터에 알려 주세요.', '표시등 · 34쪽'],
    ['에어컨에서 찬 바람이 나오지 않아요', /찬 바람|냉방/, 'SQ07P9JWAJ', '냉방 모드인지 확인한 뒤 설정 온도를 현재 실내 온도보다 낮춰 보세요.', '냉방 운전 · 14쪽'],
    ['에어컨 실내기에서 물이 떨어져요', /실내기.*물/, 'SQ07P9JWAJ', '운전을 중지하고 누수가 계속되면 서비스 센터에 점검을 요청해 주세요.', '누수 · 35쪽'],
  ];
  function ask(q = '', id = '') {
    const selected = devices.find(d => d[2] === id);
    const sample = examples.find(x => x[1].test(q) && (!id || x[2] === id));
    const source = selected || devices.find(d => d[2] === sample?.[2]);
    let body = selected ? `<small>${caption(selected)}</small>` : '';
    if (q) {
      body += `<p class="sa-user">${escape(q)}</p>`;
      body += sample ? `<strong>세라프 · 예시 답변</strong><p>${sample[3]}</p>` +
        `<button class="sa-row" data-model="${source[2]}" data-citation="${sample[4]}"><span>${caption(source)}<small>${sample[4]} · 예시 출처</small></span>›</button>`
        : '<p>이 질문에 맞는 예시 답변이 없어요. 아래에서 다른 질문을 골라 보세요.</p>';
    }
    body += `<form class="sa-ask" data-sa-id="${escape(id)}"><input required maxlength="300" aria-label="질문" placeholder="궁금한 점을 입력하세요"><button>질문</button></form>`;
    const prompts = examples.filter(x => x !== sample && (!id || x[2] === id)).slice(0, 3);
    if (prompts.length) body += '<small>예시 질문</small>' + prompts.map(x => button('ask', x[0], x[0] + ' ↗', 'sa-row')).join('');
    else body += button('ask', '', '모든 예시 질문 보기', 'sa-secondary');
    show('AI 질문', body, !q);
  }
  dialog.addEventListener('submit', e => {
    e.preventDefault();
    const q = e.target.querySelector('input').value.trim();
    if (q) ask(q, e.target.dataset.saId);
  });

  const ownClear = !form.querySelector('[data-clear]');
  const clear = form.querySelector('[data-clear]') || document.createElement('button');
  if (ownClear) {
    clear.type = 'button';
    clear.textContent = '×';
    clear.className = 'sa-clear';
    clear.dataset.clear = '';
    document.body.append(clear);
  }
  clear.setAttribute('aria-label', '검색어 지우기');
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  let active = -1;
  function place() {
    const r = input.getBoundingClientRect();
    if (ownClear && !clear.hidden) {
      clear.style.left = r.right - 32 + 'px';
      clear.style.top = r.top + r.height / 2 - 16 + 'px';
    }
    if (list.hidden) return;
    const box = form.getBoundingClientRect();
    const w = Math.min(Math.max(box.width, 310), innerWidth - 24);
    list.style.width = w + 'px';
    list.style.left = Math.max(12, Math.min(box.left, innerWidth - w - 12)) + 'px';
    const bottom = innerHeight - box.bottom;
    const above = bottom < 220 && box.top > bottom;
    list.style.maxHeight = Math.max(0, Math.min(330, (above ? box.top : bottom) - 20)) + 'px';
    list.style.top = (above ? box.top - list.offsetHeight - 8 : box.bottom + 8) + 'px';
  }
  function syncClear() {
    clear.hidden = !input.value;
    input.classList.toggle('sa-filled', ownClear && !!input.value);
    place();
  }
  function hideList() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function suggest() {
    hideList();
    syncClear();
    const q = input.value.trim();
    if (!q) return;
    const choices = ai ? examples.filter(x => x[0].includes(q)).slice(0,4).map(x => ['ask', x[0], x[0]]) :
      match(q).slice(0, 4).map(d => ['model', d[2], caption(d)]);
    choices.push([ai ? 'ask' : 'query', q, ai ? '입력한 내용으로 질문하기' : '전체 검색 결과 보기']);
    list.innerHTML = choices.map(([key, value, label], i) =>
      `<button type="button" role="option" aria-selected="false" id="sa-choice-${i}" tabindex="-1" data-${key}="${escape(value)}">${label}</button>`).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    place();
  }
  syncClear();
  hideList();
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  input.addEventListener('input', suggest);
  input.addEventListener('click', suggest);
  input.addEventListener('keydown', e => {
    if (e.isComposing || list.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); hideList(); }
    if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      list.children[active].click();
    }
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      const n = list.children.length;
      active = (active < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
      [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(active === i)));
      input.setAttribute('aria-activedescendant', list.children[active].id);
      list.children[active].scrollIntoView({block:'nearest'});
    }
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const q = input.value.trim();
    ai ? ask(q) : search(q);
  });
  document.addEventListener('focusin', e => {
    if (!form.contains(e.target) && !list.contains(e.target)) hideList();
  });
  document.addEventListener('click', e => {
    if (!form.contains(e.target)) hideList();
    const b = e.target.closest('button, a');
    if (!b) return;
    const d = b.dataset;
    if ('saClose' in d) dialog.close();
    else if ('saBack' in d) {
      stack.pop();
      const previous = stack.pop();
      show(previous.title, previous.body, previous.focus);
    } else if ('clear' in d || 'home' in d) {
      input.value = '';
      syncClear();
      hideList();
      if (dialog.open) dialog.close();
      if ('clear' in d) input.focus();
      else scrollTo(0, 0);
    } else if ('help' in d) show('모델명 찾기', '<p>기기 뒷면이나 옆면, 문 안쪽의 제품 라벨에서 ‘모델명’ 또는 ‘Model’을 찾아보세요.</p><strong>예시 · WW90T3000KW</strong>' + button('category', '', '제품군에서 찾기', 'sa-primary'));
    else if ('category' in d) browse(d.category);
    else if ('brand' in d) browse('', d.brand);
    else if ('filter' in d) {
      stack.pop();
      browse(dialog.querySelector('[data-sa-group]').dataset.saGroup, d.filter);
    } else if ('query' in d) search(d.query);
    else if ('model' in d) detail(d.model, d.citation);
    else if ('question' in d) ask('', d.question);
    else if ('ask' in d) ask(d.ask);
    else return;
    e.preventDefault();
  });
})();
