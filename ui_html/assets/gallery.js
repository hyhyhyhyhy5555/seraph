const $ = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => root.querySelectorAll(selector);
const concepts = window.concepts;
const storageKey = 'seraph.design-lab.round-01';
const selected = new Set();
const cards = new Map();
let device = matchMedia('(max-width: 640px)').matches ? 'mobile' : 'desktop';
let favoritesOnly = false;
let feedback = {};

try {
  feedback = JSON.parse(localStorage.getItem(storageKey)) || {};
} catch {
  $('#status').textContent = '이전 의견을 읽지 못했어요. 새 의견은 파일로 내보내 주세요.';
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(feedback));
  } catch {
    $('#status').textContent = '자동 저장이 꺼져 있어요. 창을 닫기 전에 의견을 내보내 주세요.';
    $('#status').classList.add('warning');
  }
}

function updateCards() {
  let stars = 0;
  for (const [id, card] of cards) {
    const favorite = feedback[id].favorite;
    if (favorite) stars++;
    card.hidden = favoritesOnly && !favorite;
    $('.favorite', card).setAttribute('aria-pressed', favorite);
    const box = $('input', card);
    box.checked = selected.has(id);
    box.disabled = selected.size === 2 && !box.checked;
    card.classList.toggle('selected', box.checked);
  }
  $('#stars').textContent = stars;
  $('#empty').hidden = !favoritesOnly || stars > 0;
  $('#dock').hidden = selected.size === 0;
  $('#selected').textContent = [...selected].join('  /  ') + (selected.size === 1 ? ' · 한 개 더 선택' : ' 선택');
  $('#compare').disabled = selected.size !== 2;
}

function showDevice(next) {
  device = next;
  $('#grid').className = device;
  for (const button of all('[data-device]')) {
    button.setAttribute('aria-pressed', button.dataset.device === device);
  }
  for (const [id, card] of cards) {
    $('.preview img', card).src = 'previews/' + id + '-' + device + '.png';
  }
}

function enlarge(ids) {
  const area = $('#comparison');
  area.replaceChildren();
  $('#heading').textContent = (ids.length === 1 ? '크게 보기' : '나란히 비교') +
    (device === 'mobile' ? ' · 모바일' : ' · 데스크톱');
  for (const id of ids) {
    const card = cards.get(id);
    const section = document.createElement('section');
    const link = $('.live', card).cloneNode(true);
    link.prepend(id + '  ' + $('h2', card).textContent + ' · ');
    const img = $('.preview img', card).cloneNode();
    img.loading = 'eager';
    section.append(link, img);
    area.append(section);
  }
  $('dialog').showModal();
}

for (const concept of concepts) {
  const { id, name, description, brand, tag, figma, url } = concept;
  const review = feedback[id] ??= { favorite: false, rating: '', note: '' };
  const card = $('#card').content.firstElementChild.cloneNode(true);
  cards.set(id, card);
  $('.number', card).textContent = id;
  $('h2', card).textContent = name;
  $('.tag', card).textContent = tag;
  $('p', card).textContent = description;
  $('.live', card).href = id + '.html';
  const figmaLink = $('.figma', card);
  if (figma) figmaLink.href = figma;
  else figmaLink.hidden = true;
  const reference = $('.source', card);
  reference.href = url;
  reference.textContent = '참고 · ' + brand;
  $('.preview img', card).alt = id + ' ' + name;
  $('.preview', card).onclick = () => enlarge([id]);
  const favorite = $('.favorite', card);
  favorite.setAttribute('aria-label', name + ' 즐겨찾기');
  favorite.onclick = () => {
    review.favorite = !review.favorite;
    save();
    updateCards();
  };
  $('input', card).onchange = event => {
    if (event.target.checked) selected.add(id);
    else selected.delete(id);
    updateCards();
  };
  $('.ratings', card).setAttribute('aria-label', name + ' 평가');
  const ratings = all('.ratings button', card);
  function refreshRating() {
    for (const button of ratings) button.setAttribute('aria-pressed', review.rating === button.textContent);
  }
  for (const button of ratings) {
    button.onclick = () => {
      review.rating = review.rating === button.textContent ? '' : button.textContent;
      refreshRating();
      save();
    };
  }
  refreshRating();
  const note = $('.note', card);
  const textarea = $('textarea', card);
  textarea.setAttribute('aria-label', name + ' 의견');
  textarea.value = review.note;
  if (review.note) note.textContent = '의견 보기';
  note.onclick = () => {
    textarea.hidden = !textarea.hidden;
    note.setAttribute('aria-expanded', !textarea.hidden);
    note.textContent = !textarea.hidden ? '의견 닫기' : review.note ? '의견 보기' : '의견 쓰기';
    if (!textarea.hidden) textarea.focus();
  };
  textarea.oninput = () => {
    review.note = textarea.value;
    save();
  };
  $('#grid').append(card);
}

for (const button of all('[data-filter]')) {
  button.onclick = () => {
    favoritesOnly = button.dataset.filter === 'favorites';
    for (const tab of all('[data-filter]')) tab.setAttribute('aria-pressed', tab === button);
    updateCards();
  };
}
for (const button of all('[data-device]')) button.onclick = () => showDevice(button.dataset.device);
$('#clear').onclick = () => {
  selected.clear();
  updateCards();
};
$('#compare').onclick = () => enlarge([...selected]);
$('#close-dialog').onclick = () => $('dialog').close();
$('#export').onclick = () => {
  const reviews = concepts.map(({ id, name }) => ({ id, name, ...feedback[id] }));
  const data = JSON.stringify({ round: 1, reviews }, null, 2);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.download = 'seraph-round-01.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
$('#count').textContent = concepts.length;
showDevice(device);
updateCards();
