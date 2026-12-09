(() => {
  'use strict';

  const PRODUCTS = ((window.NP_PRODUCTS || []).concat(window.NP_PRODUCTS2 || [])).map((raw, i) => {
    const p = (Array.isArray(raw) ? (() => {
      const altArr = raw[10];
      const tagsArr = raw[11];
      const last = raw[12] !== undefined ? raw[12] : (raw[11] !== undefined && Array.isArray(raw[11]) && raw[11].length === 3 && typeof raw[11][0] === 'string' && typeof raw[11][1] === 'number' ? raw[11] : undefined);
      return {
        id: raw[0], title: raw[1], price: raw[2], old: raw[3], rating: raw[4], reviews: raw[5],
        img: raw[6], href: raw[7], source: raw[8], category: raw[9],
        altPrices: Array.isArray(altArr) ? altArr.map((a) => ({ source: a[0], price: a[1], href: a[2] })) : undefined,
        tags: Array.isArray(tagsArr) && !(last === tagsArr) ? tagsArr : undefined,
        best: Array.isArray(last) && last.length === 3 && typeof last[0] === 'string' ? { source: last[0], price: last[1], href: last[2] } : undefined
      };
    })() : raw);
    return {
      ...p,
      id: p.id || 'p' + i,
      price: Math.max(0, Number(p.price) || 0),
      old: p.old && Number(p.old) > Number(p.price) ? Number(p.old) : null,
      rating: p.rating ? Number(p.rating) : null
    };
  });
  const PARTNERS = window.NP_PARTNERS || [];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const money = (n) => new Intl.NumberFormat('ru-RU').format(Math.round(n)) + ' ₽';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = (id) => PRODUCTS.find((p) => p.id === id);

  const FAV_KEY = 'np_favs_v1';
  const PROMO_KEY = 'np_promo_v1';
  const state = {
    view: 'home',
    category: 'Все',
    tag: null,
    sort: 'price-asc',
    query: '',
    favorites: loadFavs(),
    quiz: null,
    searchOffset: 0
  };

  const layers = [];
  let lastFocus = null;

  const CATEGORY_ORDER = ['Новый год', 'Детям', 'Женщинам', 'Мужчинам', 'Красота', 'Здоровье', 'Дом и уют', 'Украшения', 'Кухня', 'Техника', 'Игры', 'Хобби', 'Книги', 'Питомцы', 'Дача', 'Авто', 'Одежда', 'Сумки', 'Канцелярия', 'Спорт и отдых', 'Сладкое', 'Впечатления', 'Коллегам'];

  const WHO = [
    { v: 'kid', t: 'Ребёнку', h: '3–12 лет' },
    { v: 'woman', t: 'Женщине', h: 'маме, сестре, подруге' },
    { v: 'man', t: 'Мужчине', h: 'папе, брату, другу' },
    { v: 'parents', t: 'Родителям', h: 'дом и забота' },
    { v: 'colleague', t: 'Коллеге', h: 'универсальный вариант' },
    { v: 'self', t: 'Себе', h: 'вы это заслужили' }
  ];
  const BUDGET = [
    { v: 500, t: 'До 500 ₽', h: 'приятный комплимент' },
    { v: 1000, t: 'До 1 000 ₽', h: 'оптимально' },
    { v: 3000, t: 'До 3 000 ₽', h: 'уже подарок' },
    { v: 999999, t: 'Без лимита', h: 'если хочется' }
  ];
  const VIBE = [
    { v: 'cozy', t: 'Уют', h: 'дом, тепло, атмосфера' },
    { v: 'beauty', t: 'Красота', h: 'уход и косметика' },
    { v: 'sweet', t: 'Сладкое', h: 'конфеты, чай, вкусности' },
    { v: 'wow', t: 'Впечатления', h: 'эмоции и сюрпризы' },
    { v: 'smart', t: 'Развитие', h: 'игры и наборы' }
  ];
  const WHO_CATS = {
    kid: ['Детям', 'Игры', 'Книги'],
    woman: ['Женщинам', 'Красота', 'Одежда', 'Украшения', 'Дом и уют', 'Здоровье'],
    man: ['Мужчинам', 'Коллегам', 'Техника', 'Спорт и отдых', 'Хобби', 'Авто'],
    parents: ['Дом и уют', 'Красота', 'Здоровье', 'Дача', 'Новый год'],
    colleague: ['Коллегам', 'Кухня', 'Канцелярия', 'Сладкое'],
    self: ['Красота', 'Здоровье', 'Техника', 'Впечатления', 'Книги']
  };
  const VIBE_CATS = {
    cozy: ['Дом и уют', 'Одежда', 'Кухня', 'Украшения', 'Новый год'],
    beauty: ['Красота', 'Здоровье'],
    sweet: ['Сладкое'],
    wow: ['Впечатления', 'Детям', 'Игры', 'Питомцы', 'Техника'],
    smart: ['Детям', 'Книги', 'Хобби', 'Канцелярия', 'Техника']
  };

  function loadFavs() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites)); } catch (e) {}
  }
  const isFav = (id) => state.favorites.includes(id);

  function discount(p) {
    if (p.old && p.old > p.price) return Math.round((1 - p.price / p.old) * 100);
    return 0;
  }
  function sourceClass(p) {
    return p.source === 'Ozon' ? 'is-ozon' : 'is-ym';
  }

  function cardHTML(p) {
    const d = discount(p);
    const fav = isFav(p.id);
    const better = p.best && p.best.source !== p.source && p.best.price < p.price ? p.best : (p.altPrices && p.altPrices.length ? p.altPrices.reduce((m, x) => (x.price < m.price ? x : m), { price: p.price, source: p.source, href: p.href }) : null);
    const betterThanOwn = better && better.price < p.price;
    const showPrice = better && better.price < p.price ? better.price : p.price;
    const showSource = better && better.price < p.price ? better.source : p.source;
    const savePct = betterThanOwn ? Math.round((1 - better.price / p.price) * 100) : 0;
    const buyHref = betterThanOwn ? better.href : p.href;
    return `
      <article class="card ${betterThanOwn ? 'is-best' : ''}" data-open="${p.id}" tabindex="0" role="button" aria-label="${esc(p.title)}">
        <div class="card__media">
          <div class="card__fallback"><svg class="ic"><use href="#i-gift"/></svg></div>
          <img class="card__img" src="${esc(p.img || '')}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
          <div class="card__badges">
            ${d ? `<span class="badge badge--discount">−${d}%</span>` : ''}
            ${betterThanOwn ? `<span class="badge badge--best">лучшая цена −${savePct}%</span>` : ''}
            <span class="badge badge--source ${sourceClass(p)}">${esc(showSource)}</span>
          </div>
          <button class="card__fav ${fav ? 'is-active' : ''}" type="button" data-fav="${p.id}" aria-label="${fav ? 'Убрать из избранного' : 'В избранное'}" aria-pressed="${fav}">
            <svg class="ic"><use href="#i-heart"/></svg>
          </button>
        </div>
        <div class="card__body">
          <span class="card__source">${esc(p.category)}</span>
          ${p.tags && p.tags.length ? `<div class="card__tags">${p.tags.slice(0, 2).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          <h3 class="card__title">${esc(p.title)}</h3>
          <div class="card__meta">
            ${p.rating ? `<span class="card__rating"><svg class="ic"><use href="#i-star"/></svg>${p.rating.toFixed(1)}</span>` : '<span class="card__rating">Выбор редакции</span>'}
            ${betterThanOwn ? `<span class="card__rating card__rating--offer">${esc(showSource)}</span>` : ''}
          </div>
          <div class="card__price"><b>${money(showPrice)}</b>${p.old ? `<s>${money(p.old)}</s>` : ''}</div>
          <div class="card__buy btn btn--mini" data-buy="${esc(buyHref)}">Купить на ${esc(showSource)}</div>
        </div>
      </article>`;
  }

  function renderGrid(el, items, limit) {
    const n = limit || 40;
    el.innerHTML = items.slice(0, n).map(cardHTML).join('');
    staggerCards(el);
    const btn = $('#loadMore');
    if (btn) {
      btn.hidden = items.length <= n;
      btn.dataset.offset = String(n);
    }
  }

  function renderGridAppend(el, items, offset, limit) {
    const html = items.slice(offset, offset + (limit || 40)).map(cardHTML).join('');
    el.insertAdjacentHTML('beforeend', html);
    const btn = $('#loadMore');
    if (btn) {
      btn.hidden = (offset + (limit || 40)) >= items.length;
      btn.dataset.offset = String(offset + (limit || 40));
      btn.dataset.total = String(items.length);
    }
  }

  function categories(withAll = true) {
    const counts = {};
    PRODUCTS.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const list = CATEGORY_ORDER.filter((c) => counts[c]).map((c) => ({ name: c, count: counts[c] }));
    return withAll ? [{ name: 'Все', count: PRODUCTS.length }, ...list] : list;
  }

  function chipsHTML(active, mode) {
    return categories().map((c) => {
      const isActive = c.name === active;
      return `<button class="chip ${isActive ? 'is-active' : ''}" type="button" data-${mode}="${esc(c.name)}">${esc(c.name)} <span class="chip__count">${c.count}</span></button>`;
    }).join('');
  }

  function renderHome() {
    $('#statCount').textContent = PRODUCTS.length;
    // — Радар выгоды: сколько реально можно сэкономить —
    let savings = 0, cheaperCount = 0;
    PRODUCTS.forEach((p) => {
      if (p.best && p.best.source !== p.source && p.best.price < p.price) {
        savings += p.price - p.best.price;
        cheaperCount++;
      } else if (p.altPrices && p.altPrices.length) {
        const m = p.altPrices.reduce((acc, x) => (x.price < p.price && x.price < acc ? x.price : acc), p.price);
        if (m < p.price) { savings += p.price - m; cheaperCount++; }
      }
    });
    const radar = $('#radar');
    if (radar) {
      radar.innerHTML = `<span class="radar__icon"><svg class="ic"><use href="#i-spark"/></svg></span>
        <div class="radar__text">
          <b>${money(savings)}</b>
          <span>можно сэкономить на <b>${cheaperCount}</b> товарах — мы нашли дешевле</span>
        </div>`;
      radar.hidden = cheaperCount === 0;
    }
    $('#categoryChips').innerHTML = chipsHTML('Все', 'cat');
    const sections = [
      { title: 'Хиты до 1 000 ₽', sub: 'Максимум впечатления за минимум', items: PRODUCTS.filter((p) => p.price <= 1000).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 12), cat: 'Все' },
      { title: 'Новогоднее настроение', sub: 'Подарки с праздничной упаковкой и вайбом', items: PRODUCTS.filter((p) => p.category === 'Новый год'), cat: 'Новый год' },
      { title: 'Для детей', sub: 'Игры, книги и наборы, которые правда увлекают', items: PRODUCTS.filter((p) => p.category === 'Детям'), cat: 'Детям' },
      { title: 'Красота и уход', sub: 'Готовые наборы, которые выглядят дорого', items: PRODUCTS.filter((p) => p.category === 'Красота'), cat: 'Красота' },
      { title: 'Забота о себе', sub: 'Массажёры и спа-вещи для расслабления', items: PRODUCTS.filter((p) => p.category === 'Здоровье'), cat: 'Здоровье' },
      { title: 'Для него', sub: 'Техника, инструменты и авто-находки', items: PRODUCTS.filter((p) => ['Мужчинам', 'Хобби', 'Авто', 'Техника'].includes(p.category)), cat: 'Мужчинам' },
      { title: 'Для неё', sub: 'Нежные наборы, одежда и приятные мелочи', items: PRODUCTS.filter((p) => ['Женщинам', 'Одежда'].includes(p.category)), cat: 'Женщинам' },
      { title: 'Украшения', sub: 'То, что носят каждый день и вспоминают о вас', items: PRODUCTS.filter((p) => p.category === 'Украшения'), cat: 'Украшения' },
      { title: 'Дом и уют', sub: 'То, что делает вечер теплее', items: PRODUCTS.filter((p) => p.category === 'Дом и уют'), cat: 'Дом и уют' },
      { title: 'Кухня и термо', sub: 'Кружки, термосы и вкусные мелочи', items: PRODUCTS.filter((p) => p.category === 'Кухня'), cat: 'Кухня' },
      { title: 'Гаджеты', sub: 'Техника, которую приятно распаковывать', items: PRODUCTS.filter((p) => p.category === 'Техника'), cat: 'Техника' },
      { title: 'Настольные игры', sub: 'Вечер смеха для компании и семьи', items: PRODUCTS.filter((p) => p.category === 'Игры'), cat: 'Игры' },
      { title: 'Питомцам', sub: 'Трогательные и смешные мелочи', items: PRODUCTS.filter((p) => p.category === 'Питомцы'), cat: 'Питомцы' },
      { title: 'Книги', sub: 'То, что читают с удовольствием', items: PRODUCTS.filter((p) => p.category === 'Книги'), cat: 'Книги' },
      { title: 'Дача', sub: 'Саду, огороду и шашлыкам', items: PRODUCTS.filter((p) => p.category === 'Дача'), cat: 'Дача' },
      { title: 'Спорт и отдых', sub: 'Для активных и в движении', items: PRODUCTS.filter((p) => p.category === 'Спорт и отдых'), cat: 'Спорт и отдых' },
      { title: 'Сладкие подарки', sub: 'Конфеты, чай и всё, что хочется открыть сразу', items: PRODUCTS.filter((p) => p.category === 'Сладкое'), cat: 'Сладкое' },
      { title: 'Впечатления', sub: 'Когда вещь — не главное', items: PRODUCTS.filter((p) => p.category === 'Впечатления'), cat: 'Впечатления' },
      { title: 'Коллегам', sub: 'Универсальные и нейтральные', items: PRODUCTS.filter((p) => p.category === 'Коллегам'), cat: 'Коллегам' }
    ].filter((s) => s.items.length >= 2);

    $('#homeSections').innerHTML = sections.map((s) => `
      <section class="section-block">
        <div class="section__head">
          <div><h2>${esc(s.title)}</h2><p class="section__sub">${esc(s.sub)}</p></div>
          <button class="link" type="button" data-cat="${esc(s.cat)}">Все <svg class="ic"><use href="#i-chevron"/></svg></button>
        </div>
        <div class="rail">${s.items.slice(0, 24).map(cardHTML).join('')}</div>
      </section>`).join('') + partnerSectionsHTML();
  }

  function partnerSectionsHTML() {
    const bySource = (src) => PARTNERS.filter((p) => p.source === src);
    const rows = [
      { title: 'Хиты AliExpress к Новому году', sub: 'Гирлянды, игрушки и гаджеты с доставкой', items: bySource('AliExpress') },
      { title: 'GroupPrice: подарки со скидками до 90%', sub: 'Новогодние наборы и категории, которые дешевле маркетплейсов', items: bySource('GroupPrice') },
      { title: 'Joom: мелочи для дома и ухода', sub: 'Недорогие находки для уюта и настроения', items: bySource('Joom') }
    ].filter((r) => r.items.length);
    return rows.map((r) => `
      <section class="section-block section-block--partner">
        <div class="section__head">
          <div><h2>${esc(r.title)}</h2><p class="section__sub">${esc(r.sub)}<span class="badge badge--source">партнёрские ссылки</span></p></div>
        </div>
        <div class="rail">${r.items.map(partnerCardHTML).join('')}</div>
      </section>`).join('');
  }

  function partnerCardHTML(p) {
    return `
      <article class="card card--partner" data-partner="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.title)}">
        <div class="card__media">
          <div class="card__fallback"><svg class="ic"><use href="#i-gift"/></svg></div>
          <img class="card__img" src="${esc(p.img || '')}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
          <div class="card__badges"><span class="badge badge--source">${esc(p.source)}</span></div>
        </div>
        <div class="card__body">
          <span class="card__source">Партнёрка</span>
          <h3 class="card__title">${esc(p.title)}</h3>
          <div class="card__meta"><span class="card__rating"><svg class="ic"><use href="#i-star"/></svg> выгодно</span></div>
          <div class="card__price"><b>${esc(p.price)}</b></div>
        </div>
      </article>`;
  }

  function renderCatalog() {
    let items = PRODUCTS.filter((p) => state.category === 'Все' || p.category === state.category);
    if (state.tag) items = items.filter((p) => p.tags && p.tags.includes(state.tag));
    if (state.sort === 'price-asc') items.sort((a, b) => a.price - b.price);
    else if (state.sort === 'price-desc') items.sort((a, b) => b.price - a.price);
    else if (state.sort === 'rating') items.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (state.sort === 'discount') items.sort((a, b) => discount(b) - discount(a));

    $('#catalogTitle').textContent = state.category === 'Все' ? 'Все подарки' : state.category;
    $('#catalogChips').innerHTML = chipsHTML(state.category, 'cat');
    const tagChips = tagsForCategory(state.category);
    const tagWrap = $('#catalogTags');
    if (tagWrap) {
      tagWrap.innerHTML = (tagChips.length ? [null, ...tagChips] : []).map((t) => {
        const isActive = !t ? !state.tag : state.tag === t;
        return `<button class="chip chip--tag ${isActive ? 'is-active' : ''}" type="button" data-tag="${t || ''}">${t ? esc(t) : 'Все темы'}</button>`;
      }).join('');
      tagWrap.hidden = tagChips.length === 0;
    }
    $('#catalogCount').textContent = items.length + ' идей';
    $('#sortBtn').textContent = {
      'price-asc': 'Сначала дешевле',
      'price-desc': 'Сначала дороже',
      rating: 'По рейтингу',
      discount: 'По скидке'
    }[state.sort];
    window.__catalogItems = items;
    renderGrid($('#catalogGrid'), items, 40);
  }

  function tagsForCategory(cat) {
    const counts = {};
    PRODUCTS.forEach((p) => {
      if (cat !== 'Все' && p.category !== cat) return;
      (p.tags || []).forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
    });
    return Object.keys(counts).filter((t) => counts[t] >= 3).sort((a, b) => counts[b] - counts[a]).slice(0, 12);
  }

  function renderFavorites() {
    const items = PRODUCTS.filter((p) => isFav(p.id));
    $('#favEmpty').hidden = items.length > 0;
    $('#shareWishlist').hidden = items.length === 0;
    $('#favGrid').innerHTML = items.map(cardHTML).join('');
    updateFavCount();
  }

  function updateFavCount() {
    const n = state.favorites.length;
    const el = $('#favCount');
    el.textContent = n;
    el.hidden = n === 0;
  }

  function showView(view) {
    state.view = view;
    ['home', 'catalog', 'favorites'].forEach((v) => {
      const el = $('#view-' + v);
      if (el) el.hidden = v !== view;
    });
    $$('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.nav === view));
    if (view === 'catalog') renderCatalog();
    if (view === 'favorites') renderFavorites();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openCatalog(cat) {
    state.category = cat || 'Все';
    state.tag = null;
    state.sort = 'price-asc';
    showView('catalog');
  }

  function toggleFav(id, btn) {
    const i = state.favorites.indexOf(id);
    if (i >= 0) state.favorites.splice(i, 1);
    else state.favorites.push(id);
    saveFavs();
    updateFavCount();
    $$(`[data-fav="${id}"]`).forEach((b) => {
      const active = isFav(id);
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
      b.setAttribute('aria-label', active ? 'Убрать из избранного' : 'В избранное');
      if (active && btn === b) {
        b.classList.remove('is-pop');
        void b.offsetWidth;
        b.classList.add('is-pop');
      }
    });
    if (state.view === 'favorites') renderFavorites();
    if (isFav(id)) {
      const rect = btn ? btn.getBoundingClientRect() : null;
      confetti(rect ? rect.left + rect.width / 2 : undefined, rect ? rect.top : undefined);
    }
    toast(isFav(id) ? 'Добавили в вишлист' : 'Убрали из вишлиста');
  }

  function productDescription(p) {
    const map = {
      'Сладкое': 'Сладкий подарок, который не нужно выбирать по размеру: конфеты, чай и праздничная упаковка уже внутри. Хорошо заходит и детям, и взрослым.',
      'Красота': 'Готовый набор ухода: выглядит как подарок, а не как случайная покупка. Подойдёт, если хочется сделать приятно без риска с размером.',
      'Детям': 'Проверенная идея для ребёнка: занимает надолго, развивает и не требует объяснений. Отличный вариант, если не знаете увлечений.',
      'Дом и уют': 'Полезная вещь для дома, которая делает вечер теплее. Универсальный подарок, если не хочется угадывать с личными предпочтениями.',
      'Мужчинам': 'Набор, который выглядит дороже, чем стоит. Без банальных носков и геля для бритья — то, что действительно пригодится.',
      'Женщинам': 'Готовый подарочный набор: приятные мелочи, красивая упаковка и ощущение праздника. Можно дарить маме, сестре или подруге.',
      'Коллегам': 'Универсальный вариант для рабочего обмена подарками: полезно, нейтрально и упаковано так, что вручать не неловко.',
      'Впечатления': 'Подарок-эмоция: не вещь, которая будет пылиться, а возможность выбрать что-то самому. Хорошо, когда не хотите угадывать.',
      'Новый год': 'Новогодний набор с праздничным настроением внутри. Подойдёт для обмена подарками и для тех, кто любит атмосферу.',
      'Техника': 'Полезный гаджет, который используют каждый день. Один из самых надёжных форматов подарка: редко попадает мимо.',
      'Спорт и отдых': 'Вещь для активности и свежего воздуха: термос, бутылка, мелочи для тренировок. Подойдёт тому, кто в движении.',
      'Игры': 'Настолка для компании, которая собирает всех за столом. Проверенный способ подарить вечер смеха и общения.',
      'Книги': 'Книга, которую хочется открыть сразу. Тёплый и умный подарок, который остаётся надолго.',
      'Питомцы': 'Мелочь для тех, у кого есть хвост и четыре лапы — или для тех, кто шутит про «подарок питомцу». Универсальный источник улыбок.',
      'Хобби': 'Вещь для рук и головы: инструменты, наборы, то, чем занимаются с удовольствием. Небанальный подарок тому, у кого «всё есть».',
      'Дача': 'Полезная вещь для сада, огорода и шашлыков. Порадует тех, кто живёт «на земле» и ценит практичные подарки.',
      'Авто': 'Вещь, которая пригодится в дороге: от термокружки в прикуриватель до авто-аксессуаров. Для водителя — всегда в тему.',
      'Кухня': 'Что-то вкусное и красивое для кухни: термопосуда, чай, мелочи, которые делают приём пищи приятнее.',
      'Одежда': 'Тёплая и уютная вещь, которую носят чаще всего. Подарок, который греет и физически, и в переносном смысле.',
      'Канцелярия': 'Красивые блокноты, ежедневники и ручки для записей и планов. Подарок для организованных и творческих.',
      'Здоровье': 'Вещь для заботы о себе: массажёры, орто-мелочи, спа-аксессуары. Показать человеку, что о нём заботятся.',
      'Украшения': 'Аксессуар, который носят каждый день и вспоминают о дарителе. Для тех, кому хочется красивого и личного.'
    };
    return map[p.category] || 'Идея из подборки «Навигатора покупок». Цена и наличие уточняются на маркетплейсе.';
  }

  function openProduct(id) {
    const p = byId(id);
    if (!p) return;
    const d = discount(p);
    const all = [{ source: p.source, price: p.price, href: p.href }].concat(p.altPrices || []);
    const sorted = all.filter((x) => x.price > 0).sort((a, b) => a.price - b.price);
    const best = p.best && p.best.source !== p.source && p.best.price < p.price ? p.best : (sorted.length > 1 && sorted[0].source !== p.source ? sorted[0] : null);
    const compareBlock = sorted.length > 1 ? `
      <div class="sheet__compare">
        <div class="sheet__compare-title">Где выгоднее <span class="badge badge--best">проверяем цены</span></div>
        ${sorted.map((a, idx) => `
          <button class="compare-row ${idx === 0 && best && best.price === a.price ? 'is-best' : ''}" type="button" data-buy-alt="${esc(a.href)}">
            <span class="compare-row__src">${esc(a.source)}</span>
            <span class="compare-row__price">${idx === 0 && best ? `<b>${money(a.price)}</b>` : money(a.price)}</span>
            ${idx === 0 && best ? `<span class="compare-row__tag">лучшая цена</span>` : ''}
          </button>`).join('')}
      </div>` : '';
    $('#sheetContent').innerHTML = `
      <div class="sheet__hero">
        <img class="sheet__img" src="${esc(p.img || '')}" alt="" referrerpolicy="no-referrer">
        <span class="badge badge--source ${sourceClass(p)} sheet__source">${esc(p.source)}</span>
      </div>
      <h2 class="sheet__title">${esc(p.title)}</h2>
      <div class="sheet__meta">
        ${p.rating ? `<span class="pill"><svg class="ic"><use href="#i-star"/></svg>${p.rating.toFixed(1)}</span>` : ''}
        <span class="pill">${esc(p.category)}</span>
        <span class="pill">${esc(p.source)}</span>
        ${(p.tags || []).slice(0, 3).map((t) => `<span class="pill pill--tag">${esc(t)}</span>`).join('')}
      </div>
      <div class="sheet__price">
        <b>${money(p.price)}</b>
        ${p.old ? `<s>${money(p.old)}</s>` : ''}
        ${d ? `<span class="badge badge--discount">−${d}%</span>` : ''}
      </div>
      ${compareBlock}
      <div class="sheet__desc"><p>${esc(productDescription(p))}</p></div>
      <div class="sheet__actions">
        <button class="btn btn--gold" type="button" data-buy="${best ? best.href : p.href}"><svg class="ic"><use href="#i-bag"/></svg> ${best ? `Купить на ${esc(best.source)} за ${money(best.price)}` : `Купить на ${esc(p.source)}`}</button>
        <button class="icon-btn ${isFav(p.id) ? 'is-active' : ''}" type="button" data-fav="${p.id}" aria-label="В избранное"><svg class="ic"><use href="#i-heart"/></svg></button>
        <button class="icon-btn" type="button" data-share="${p.id}" aria-label="Поделиться"><svg class="ic"><use href="#i-share"/></svg></button>
      </div>
      <p class="sheet__note">Цена и наличие могут измениться. Мы сравниваем Ozon, Wildberries, GroupPrice, Joom и AliExpress и показываем лучший вариант.</p>`;
    $('#productSheet').hidden = false;
    $('#sheetBackdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    registerLayer('product', closeProduct);
    lastFocus = document.activeElement;
    setTimeout(() => $('#sheetClose').focus(), 50);
  }

  function closeProduct() {
    $('#productSheet').hidden = true;
    $('#sheetBackdrop').hidden = true;
    document.body.style.overflow = layers.length ? 'hidden' : '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function openLink(url) {
    try {
      if (window.WebApp && typeof window.WebApp.openLink === 'function') {
        window.WebApp.openLink(url);
        return;
      }
    } catch (e) {}
    window.open(url, '_blank', 'noopener');
  }

  async function shareContent(text, link) {
    try {
      if (window.WebApp && typeof window.WebApp.shareMaxContent === 'function') {
        const r = await window.WebApp.shareMaxContent({ text, link });
        if (r && r.status === 'shared') return true;
      }
    } catch (e) {}
    if (navigator.share) {
      try { await navigator.share({ text, url: link }); return true; } catch (e) {}
    }
    try {
      await navigator.clipboard.writeText(text + '\n' + link);
      toast('Скопировали — вставьте в чат');
      return true;
    } catch (e) {
      toast('Не удалось поделиться');
      return false;
    }
  }

  function shareProduct(id) {
    const p = byId(id);
    if (!p) return;
    shareContent(`«${p.title}» — ${money(p.price)}. Смотри в «Навигаторе покупок»`, p.href);
  }

  function shareWishlist() {
    const items = PRODUCTS.filter((p) => isFav(p.id));
    if (!items.length) { toast('Сначала добавьте подарки в вишлист'); return; }
    const list = items.slice(0, 8).map((p) => `• ${p.title} — ${money(p.price)}`).join('\n');
    const text = `Мой вишлист в «Навигаторе покупок»:\n${list}${items.length > 8 ? '\n…и ещё ' + (items.length - 8) : ''}`;
    shareContent(text, 'https://max.ru/se14470149_1_bot?startapp=wishlist');
  }

  function registerLayer(id, closeFn) {
    layers.push({ id, close: closeFn });
    syncBackButton();
  }
  function closeLayer(id) {
    const i = layers.findIndex((l) => l.id === id);
    if (i >= 0) {
      const [l] = layers.splice(i, 1);
      l.close();
    }
    syncBackButton();
  }
  function closeTopLayer() {
    const l = layers[layers.length - 1];
    if (l) {
      layers.pop();
      l.close();
    }
    syncBackButton();
  }
  function syncBackButton() {
    try {
      if (window.WebApp && window.WebApp.BackButton) {
        if (layers.length) window.WebApp.BackButton.show();
        else window.WebApp.BackButton.hide();
      }
    } catch (e) {}
  }

  /* ---------------- quiz ---------------- */
  function openQuiz() {
    state.quiz = { step: 0, who: null, budget: null, vibe: null, pool: [], offset: 0 };
    renderQuiz();
    $('#quizModal').hidden = false;
    document.body.style.overflow = 'hidden';
    registerLayer('quiz', closeQuiz);
  }
  function closeQuiz() {
    $('#quizModal').hidden = true;
    document.body.style.overflow = layers.length ? 'hidden' : '';
    state.quiz = null;
  }
  function renderQuiz() {
    const q = state.quiz;
    if (!q) return;
    const progress = [0, 1, 2].map((i) => `<span class="${i < q.step ? 'is-done' : i === q.step ? 'is-active' : ''}"></span>`).join('');
    $('#quizProgress').innerHTML = progress;

    if (q.step === 0) {
      $('#quizBody').innerHTML = stepHTML('Шаг 1 из 3', 'Кому дарим?', 'Выберите получателя — покажем подходящие категории.', WHO, 'who', q.who);
    } else if (q.step === 1) {
      $('#quizBody').innerHTML = stepHTML('Шаг 2 из 3', 'Какой бюджет?', 'Не обязательно тратить много — есть сильные идеи до 500 ₽.', BUDGET, 'budget', q.budget);
    } else if (q.step === 2) {
      $('#quizBody').innerHTML = stepHTML('Шаг 3 из 3', 'Что зайдёт?', 'Последний штрих — настроение подарка.', VIBE, 'vibe', q.vibe);
    } else {
      renderQuizResults();
    }
  }
  function stepHTML(kicker, title, sub, options, key, selected) {
    const back = state.quiz.step > 0 ? `<button class="btn btn--ghost" type="button" id="quizBack"><svg class="ic"><use href="#i-back"/></svg> Назад</button>` : '';
    return `<div class="quiz__step">
      <div class="quiz__kicker">${kicker}</div>
      <h3 class="quiz__title">${title}</h3>
      <p class="quiz__sub">${sub}</p>
      <div class="quiz__options">
        ${options.map((o) => `<button class="quiz-option ${selected === o.v ? 'is-selected' : ''}" type="button" data-quiz="${key}" data-value="${o.v}"><b>${o.t}</b><span>${o.h}</span></button>`).join('')}
      </div>
      ${back ? `<div class="quiz__nav">${back}</div>` : ''}
    </div>`;
  }
  function quizPick(key, value) {
    const q = state.quiz;
    if (!q) return;
    q[key] = value;
    q.step += 1;
    if (q.step === 3) buildQuizPool();
    renderQuiz();
  }
  function buildQuizPool() {
    const q = state.quiz;
    const whoCats = WHO_CATS[q.who] || [];
    const vibeCats = VIBE_CATS[q.vibe] || [];
    const budget = q.budget || 999999;
    q.pool = PRODUCTS.map((p) => {
      let score = 0;
      if (whoCats.includes(p.category)) score += 3;
      if (vibeCats.includes(p.category)) score += 2;
      if (p.price <= budget) score += 2;
      else score -= 3;
      if ((p.rating || 0) >= 4.8) score += 1;
      if (discount(p) >= 50) score += 1;
      return { p, score };
    }).sort((a, b) => b.score - a.score || a.p.price - b.p.price);
    q.offset = 0;
  }
  function renderQuizResults() {
    const q = state.quiz;
    const pool = q.pool.length ? q.pool : PRODUCTS.map((p) => ({ p, score: 0 }));
    const start = q.offset % pool.length;
    const items = [];
    for (let i = 0; i < Math.min(6, pool.length); i++) items.push(pool[(start + i) % pool.length].p);

    $('#quizBody').innerHTML = `<div class="quiz__step">
      <div class="quiz__kicker">Готово</div>
      <h3 class="quiz__title">Вот что подойдёт</h3>
      <p class="quiz__sub">Собрали по получателю, бюджету и настроению. Можно листать дальше.</p>
      <div class="quiz__results">${items.map(cardHTML).join('')}</div>
      <div class="quiz__result-actions">
        <button class="btn btn--ghost" type="button" id="quizMore">Ещё идеи</button>
        <button class="btn btn--gold" type="button" id="quizToCatalog">В каталог</button>
      </div>
      <div class="quiz__result-actions"><button class="btn btn--ghost" type="button" id="quizReset">Начать заново</button></div>
    </div>`;
  }

  /* ---------------- search ---------------- */
  const POPULAR = ['до 1000', 'конфеты', 'косметика', 'игра', 'для детей', 'сладкое', 'новогодний набор'];

  function openSearch() {
    $('#searchModal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#searchChips').innerHTML = POPULAR.map((q) => `<button class="chip" type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('');
    $('#searchInput').value = state.query;
    renderSearch(state.query);
    registerLayer('search', closeSearch);
    setTimeout(() => $('#searchInput').focus(), 80);
  }
  function closeSearch() {
    $('#searchModal').hidden = true;
    document.body.style.overflow = layers.length ? 'hidden' : '';
  }
  function renderSearch(q) {
    const query = (q || '').trim().toLowerCase();
    let items = PRODUCTS;
    if (query) {
      const m = query.match(/до\s*(\d[\d\s]*)/);
      if (m) {
        const n = Number(m[1].replace(/\D/g, ''));
        items = PRODUCTS.filter((p) => p.price <= n);
      } else if (query.includes('для детей') || query.includes('детям') || query.includes('ребен')) {
        items = PRODUCTS.filter((p) => p.category === 'Детям');
      } else {
        items = PRODUCTS.filter((p) => (p.title + ' ' + p.category + ' ' + p.source + ' ' + p.price).toLowerCase().includes(query));
      }
    }
    $('#searchGrid').innerHTML = items.map(cardHTML).join('');
    $('#searchEmpty').hidden = items.length > 0;
  }

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  function toast(text) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
  }

  /* ---------------- спецэффекты ---------------- */
  function confetti(x, y) {
    const colors = ['#f6c56b', '#ff6b6b', '#3ddc84', '#7aa2ff', '#ff9f43', '#c084fc'];
    const count = 26;
    for (let i = 0; i < count; i++) {
      const s = document.createElement('span');
      s.className = 'confetti';
      s.style.left = (x || window.innerWidth / 2) + 'px';
      s.style.top = (y || window.innerHeight / 2) + 'px';
      s.style.background = colors[i % colors.length];
      const angle = Math.random() * Math.PI * 2;
      const dist = 70 + Math.random() * 130;
      s.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      s.style.setProperty('--dy', (Math.sin(angle) * dist - 60) + 'px');
      s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      s.style.setProperty('--delay', (Math.random() * 0.12) + 's');
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 1200);
    }
  }

  function staggerCards(container) {
    if (!container) return;
    const cards = container.querySelectorAll('.card');
    cards.forEach((c, i) => {
      if (i > 40) return;
      c.style.opacity = '0';
      c.style.transform = 'translateY(14px) scale(.99)';
      setTimeout(() => {
        c.style.transition = 'opacity .35s ease, transform .35s ease';
        c.style.opacity = '';
        c.style.transform = '';
      }, i * 18);
    });
  }

  /* ---------------- promo modal ---------------- */
  function daysToNewYear() {
    const now = new Date();
    const target = new Date(now.getFullYear() + 1, 0, 1);
    return Math.max(0, Math.ceil((target - now) / 86400000));
  }
  function maybeShowPromo() {
    try {
      if (localStorage.getItem(PROMO_KEY)) return;
    } catch (e) {}
    const days = daysToNewYear();
    $('#promoTimer').innerHTML = `<b>${days}</b><span>${days === 1 ? 'день' : days < 5 ? 'дня' : 'дней'}</span>`;
    $('#promoModal').hidden = false;
    document.body.style.overflow = 'hidden';
    registerLayer('promo', closePromo);
    setTimeout(() => $('#promoClose').focus(), 50);
  }
  function closePromo() {
    $('#promoModal').hidden = true;
    document.body.style.overflow = layers.length ? 'hidden' : '';
  }

  /* ---------------- events ---------------- */
  function bind() {
    document.addEventListener('click', (e) => {
      const fav = e.target.closest('[data-fav]');
      if (fav) { e.preventDefault(); e.stopPropagation(); toggleFav(fav.dataset.fav, fav); return; }

      const buy = e.target.closest('[data-buy]');
      if (buy) { e.preventDefault(); const href = buy.dataset.buy; if (href && href.startsWith('http')) openLink(href); else { const p = byId(buy.dataset.buy); if (p) openLink(p.href); } return; }

      const buyAlt = e.target.closest('[data-buy-alt]');
      if (buyAlt) { e.preventDefault(); openLink(buyAlt.dataset.buyAlt); return; }

      const share = e.target.closest('[data-share]');
      if (share) { e.preventDefault(); shareProduct(share.dataset.share); return; }

      const open = e.target.closest('[data-open]');
      if (open) { e.preventDefault(); openProduct(open.dataset.open); return; }

      const partner = e.target.closest('[data-partner]');
      if (partner) { e.preventDefault(); const p = PARTNERS.find((x) => x.id === partner.dataset.partner); if (p) openLink(p.href); return; }

      const nav = e.target.closest('[data-nav]');
      if (nav) { e.preventDefault(); showView(nav.dataset.nav); return; }

      const cat = e.target.closest('[data-cat]');
      if (cat) { e.preventDefault(); openCatalog(cat.dataset.cat); return; }

      const tag = e.target.closest('[data-tag]');
      if (tag) { e.preventDefault(); state.tag = tag.dataset.tag || null; renderCatalog(); return; }

      const more = e.target.closest('#loadMore');
      if (more) { e.preventDefault(); const items = window.__catalogItems || []; renderGridAppend($('#catalogGrid'), items, Number(more.dataset.offset || 0), 40); return; }

      const quiz = e.target.closest('[data-open-quiz]');
      if (quiz) { e.preventDefault(); openQuiz(); return; }

      const qOpt = e.target.closest('[data-quiz]');
      if (qOpt) { e.preventDefault(); quizPick(qOpt.dataset.quiz, qOpt.dataset.value === '500' || qOpt.dataset.value === '1000' || qOpt.dataset.value === '3000' || qOpt.dataset.value === '999999' ? Number(qOpt.dataset.value) : qOpt.dataset.value); return; }

      const q = e.target.closest('[data-q]');
      if (q) { e.preventDefault(); $('#searchInput').value = q.dataset.q; renderSearch(q.dataset.q); return; }

      if (e.target.id === 'quizModal') { closeLayer('quiz'); return; }
      if (e.target.id === 'searchModal') { closeLayer('search'); return; }
      if (e.target.id === 'sheetBackdrop' || e.target.id === 'sheetClose') { closeLayer('product'); return; }
      if (e.target.id === 'quizClose') { closeLayer('quiz'); return; }
      if (e.target.id === 'searchClose') { closeLayer('search'); return; }
      if (e.target.id === 'promoModal') { closeLayer('promo'); return; }
      if (e.target.id === 'promoClose') { closeLayer('promo'); return; }
      if (e.target.id === 'promoLater') { try { localStorage.setItem(PROMO_KEY, '1'); } catch (e) {} closeLayer('promo'); return; }
      if (e.target.closest('#promoModal [data-cat]')) { try { localStorage.setItem(PROMO_KEY, '1'); } catch (e) {} closeLayer('promo'); openCatalog('Новый год'); return; }

      if (e.target.closest('#quizBack')) { state.quiz.step = Math.max(0, state.quiz.step - 1); renderQuiz(); return; }
      if (e.target.closest('#quizMore')) { state.quiz.offset += 6; renderQuizResults(); return; }
      if (e.target.closest('#quizReset')) { state.quiz = { step: 0, who: null, budget: null, vibe: null, pool: [], offset: 0 }; renderQuiz(); return; }
      if (e.target.closest('#quizToCatalog')) { closeLayer('quiz'); openCatalog('Все'); return; }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && layers.length) { closeTopLayer(); return; }
      const card = e.target.closest('[data-open]');
      if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openProduct(card.dataset.open); }
    });

    $('#searchBtn').addEventListener('click', openSearch);
    $('#tabSearch').addEventListener('click', openSearch);
    $('#catalogSearch').addEventListener('click', openSearch);
    $('#searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderSearch(e.target.value); });
    $('#favBtn').addEventListener('click', () => showView('favorites'));
    $('#scrollCatalog').addEventListener('click', () => openCatalog('Все'));
    $('#shareWishlist').addEventListener('click', shareWishlist);
    $('#favShareTop').addEventListener('click', shareWishlist);
    $('#sortBtn').addEventListener('click', () => {
      const order = ['price-asc', 'price-desc', 'rating', 'discount'];
      state.sort = order[(order.indexOf(state.sort) + 1) % order.length];
      renderCatalog();
    });

    const wa = window.WebApp;
    if (wa && wa.BackButton) {
      try { wa.BackButton.onClick(closeTopLayer); } catch (e) {}
    }
  }

  function initSnow() {
    const root = $('#snow');
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 42; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + 'vw';
      s.style.animationDuration = 8 + Math.random() * 12 + 's';
      s.style.animationDelay = -Math.random() * 16 + 's';
      const size = 2 + Math.random() * 3.2;
      s.style.width = size + 'px';
      s.style.height = size + 'px';
      s.style.opacity = 0.2 + Math.random() * 0.45;
      s.style.setProperty('--drift', (Math.random() * 120 - 60) + 'px');
      frag.appendChild(s);
    }
    root.appendChild(frag);
  }

  function init() {
    if (!PRODUCTS.length) {
      document.body.innerHTML = '<div style="padding:40px;color:#fff;font-family:sans-serif">Каталог не загрузился. Проверьте data.js.</div>';
      return;
    }
    renderHome();
    updateFavCount();
    bind();
    initSnow();
    showView('home');
    // SEO/шаринг: открываем прямо по ?cat= или ?q=
    try {
      const params = new URLSearchParams(location.search);
      const q = params.get('q');
      const cat = params.get('cat');
      if (q) {
        state.view = 'catalog';
        state.category = 'Все';
        state.query = q;
        const ip = $('#searchInput');
        if (ip) ip.value = q;
        renderSearch(q);
        showView('catalog');
      } else if (cat) {
        openCatalog(cat);
      }
    } catch (e) {}
    setTimeout(maybeShowPromo, 450);
    if (window.WebApp && window.WebApp.initDataUnsafe && window.WebApp.initDataUnsafe.user) {
      const user = window.WebApp.initDataUnsafe.user;
      if (user.first_name) document.documentElement.dataset.user = user.first_name;
    }
  }

  init();
})();
