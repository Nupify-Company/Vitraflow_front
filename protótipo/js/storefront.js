import { createRevealObserver } from './scroll-reveal.js';
import { originalAppearance } from './mock-data.js';
import { appearanceVariables, escape as e, imageURL, money, normalize, price, primaryImage, readStore, storageKey, total } from './store.js';
import { available, card, categoriesFor, collection, photo, priceLabel, productURL } from './shop-view.js';

const state = readStore();
const productList = available(state.products);
let appearance = state.appearance;
const page = location.pathname.split('/').pop() || 'index.html';
const previewMode = page === 'index.html' && window.parent !== window
  && new URLSearchParams(location.search).get('preview') === 'appearance';
const $ = (selector, root = document) => root.querySelector(selector);
const setText = (selector, value) => { const element = $(selector); if (element) element.textContent = value; };
const empty = '<p class="shop-empty">Nenhum produto nesta seção.</p>';

let productObserver;
let revealInset;
function updateRevealArea() {
  if (!('IntersectionObserver' in window)) return;
  const orderButton = $('.floating-bag');
  const dock = $('.purchase-dock');
  const dockHeight = dock && getComputedStyle(dock).position === 'fixed' ? dock.offsetHeight : 0;
  const covered = orderButton?.offsetHeight
    ? window.innerHeight - orderButton.getBoundingClientRect().top + dockHeight
      - (parseFloat(getComputedStyle(document.body).getPropertyValue('--purchase-height')) || 0)
    : 0;
  const inset = Math.round(Math.min(window.innerHeight / 2, Math.max(0, covered)));
  if (inset === revealInset) return;
  revealInset = inset;
  productObserver?.disconnect();
  productObserver = createRevealObserver(`0px 0px -${inset}px 0px`);
  document.querySelectorAll('.reveal-pending').forEach(item => productObserver.observe(item));
}
updateRevealArea();
window.addEventListener('resize', updateRevealArea);
const purchaseDock = $('.purchase-dock');
if (purchaseDock && 'ResizeObserver' in window) new ResizeObserver(updateRevealArea).observe(purchaseDock);

function renderProductList(target, html) {
  for (const item of target.children) productObserver?.unobserve(item);
  target.innerHTML = html;
  for (const item of target.children) {
    if (productObserver && item.matches('.product-card, .sneaker-row')) {
      item.classList.add('reveal-pending');
      productObserver.observe(item);
    }
  }
}

function cards(target, products, label) {
  renderProductList(target, products.length ? products.map(product => card(product, label)).join('') : empty);
}

function productDiscovery(search, update) {
  const buttons = [...document.querySelectorAll('[data-audience]')];
  function refresh() {
    const audience = buttons.find(button => button.getAttribute('aria-pressed') === 'true').dataset.audience;
    const query = normalize(search.value);
    update(productList.filter(product =>
      (!audience || product.audience === audience || product.audience === 'Unissex') &&
      normalize(`${product.name} ${product.brand} ${product.category}`).includes(query)));
  }
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
      refresh();
    });
  }
  search.addEventListener('input', refresh);
  refresh();
  return refresh;
}

function homeProducts() {
  const bestsellers = $('#bestsellers');
  const launches = $('#new-products');
  const list = $('.sneaker-list');
  const offers = $('#home-offers .product-grid');
  productDiscovery($('#home-search'), products => {
    cards(bestsellers, collection(products, 'bestsellers'), 'MAIS VENDIDO');
    cards(launches, collection(products, 'launches'), 'NOVA SELEÇÃO');
    renderProductList(list, products.length ? collection(products, 'explore').map(row).join('') : empty);
    if (offers) cards(offers, collection(products, 'offers'));
    bestsellers.scrollLeft = launches.scrollLeft = 0;
    document.dispatchEvent(new Event('vitraflow:products-filtered'));
  });
}

function row(product) {
  return `<article class="sneaker-row ${total(product) ? '' : 'is-unavailable'}"><a href="${productURL(product)}">
    <div class="sneaker-row-copy"><span class="eyebrow">${e(product.brand)} / ${e(product.category === 'Tênis' ? 'LIFESTYLE' : product.category)}</span>
      <h3>${e(product.name)}</h3><p class="row-description">${e(product.description)}</p>
      <p class="row-sizes">${product.variants.length ? `BR ${product.variants.map(item => e(item.size)).join(' · ')}` : 'Sem numerações'}</p>
      <p class="price">${priceLabel(product)}</p></div>
    <div class="row-image">${photo(primaryImage(product), product.name)}<span class="card-arrow" aria-hidden="true">↗</span></div></a></article>`;
}

let disposeCarousel;

function bannerCarousel(first, images) {
  const carousel = document.createElement('section');
  carousel.className = 'banner-carousel container';
  carousel.setAttribute('aria-label', 'Banners da loja');
  carousel.setAttribute('aria-roledescription', 'carrossel');
  first.before(carousel);
  const frame = document.createElement('div');
  frame.className = 'banner-frame';
  carousel.append(frame);
  const track = document.createElement('div');
  track.className = 'banner-track';
  frame.append(track);
  track.append(first);
  first.style.order = -1;
  const slides = [first];
  for (const { src, alt } of images) {
    const slide = document.createElement('div');
    slide.className = 'banner-slide';
    const image = document.createElement('img');
    image.src = imageURL(src);
    image.alt = alt;
    slide.append(image);
    slide.inert = true;
    track.append(slide);
    slides.push(slide);
  }
  const controls = document.createElement('div');
  controls.className = 'banner-controls';
  controls.innerHTML = `<button type="button" class="banner-arrow previous" data-step="-1" aria-label="Banner anterior">‹</button>
    <button type="button" class="banner-arrow next" data-step="1" aria-label="Próximo banner">›</button>
    <div class="banner-dots" role="group" aria-label="Selecionar banner">${slides.map((_, i) =>
      `<button type="button" data-slide="${i}" aria-label="Banner ${i + 1} de ${slides.length}" aria-current="${i === 0}"></button>`).join('')}</div>`;
  carousel.append(controls);
  const dots = controls.querySelectorAll('[data-slide]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer;
  function schedule() {
    clearTimeout(timer);
    if (!carousel.isConnected || carousel.hidden || document.hidden || reducedMotion.matches) return;
    timer = setTimeout(() => show(current + 1), 5000);
  }
  let movement;
  let pending;
  function show(index) {
    if (movement) { pending = index; return; }
    const next = (index + slides.length) % slides.length;
    if (next === current) { schedule(); return; }
    const forward = index > current;
    const outgoing = slides[current];
    const incoming = slides[next];
    outgoing.inert = true;
    incoming.inert = false;
    dots[current].setAttribute('aria-current', 'false');
    current = next;
    if (reducedMotion.matches) {
      outgoing.style.order = '';
      incoming.style.order = -1;
    } else {
      // Keep both panels touching, including when wrapping from last to first.
      outgoing.style.order = forward ? -2 : -1;
      incoming.style.order = forward ? -1 : -2;
      const positions = ['translateX(0%)', 'translateX(-100%)'];
      if (!forward) positions.reverse();
      movement = track.animate({ transform: positions }, {
        duration: 850, easing: 'cubic-bezier(.35, 0, .25, 1)', fill: 'both'
      });
      movement.onfinish = () => {
        outgoing.style.order = '';
        incoming.style.order = -1;
        movement.cancel();
        movement = undefined;
        if (pending !== undefined) {
          const index = pending;
          pending = undefined;
          show(index);
        }
      };
    }
    const dot = dots[current];
    dot.setAttribute('aria-current', 'true');
    const strip = dot.parentElement;
    if (strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft = dot.offsetLeft + (dot.offsetWidth - strip.clientWidth) / 2;
    }
    schedule();
  }
  controls.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button) show(button.hasAttribute('data-slide') ? Number(button.dataset.slide) : current + Number(button.dataset.step));
  });
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', schedule);
  disposeCarousel = () => {
    movement?.cancel();
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
    reducedMotion.removeEventListener('change', schedule);
  };
  schedule();
  return carousel;
}

function home(customized) {
  const targets = {
    banner: $('.store-banner'), categories: $('.discovery-bar'),
    bestsellers: $('#bestsellers')?.closest('section'), launches: $('#new-products')?.closest('section'),
    explore: $('#explore')
  };
  if (!customized) return;
  const banner = targets.banner;
  if (appearance.imageOnly) {
    const artwork = imageURL(appearance.bannerArtwork);
    const mobile = imageURL(appearance.mobileCover);
    banner.classList.add('artwork-banner');
    banner.removeAttribute('aria-labelledby');
    banner.setAttribute('aria-label', 'Banner da loja');
    banner.innerHTML = artwork ? `<picture>
      ${mobile ? `<source media="(max-width: 767px)" srcset="${e(mobile)}">` : ''}
      <img src="${e(artwork)}" alt="${e(appearance.artworkAlt || '')}" fetchpriority="high">
    </picture>` : '';
  } else {
    const title = $('#store-banner-title');
    if (appearance.title !== originalAppearance.title) {
      title.classList.add('shop-edited-title');
      const [first, ...rest] = appearance.title.split('\n');
      title.replaceChildren(document.createTextNode(first));
      if (rest.length) {
        const span = document.createElement('span');
        span.textContent = rest.join(' ');
        title.append(document.createElement('br'), span);
      }
    }
    setText('.banner-copy p', appearance.subtitle);
    const button = $('.banner-link');
    button.firstChild.textContent = `${appearance.buttonLabel} `;
    button.hidden = !appearance.showButton || !appearance.buttonLabel.trim();
    if (!appearance.sections.find(item => item.id === 'explore').enabled) button.href = 'catalogo.html';
    if (appearance.align !== originalAppearance.align) {
      $('.banner-copy').dataset.align = appearance.align;
      banner.classList.add('shop-aligned-banner');
    }
    const desktop = imageURL(appearance.bannerImage || (appearance.cover !== originalAppearance.cover ? appearance.cover : ''));
    const mobile = imageURL(appearance.mobileCover);
    if (desktop || mobile || !appearance.cover) {
      banner.classList.add(desktop || !appearance.cover ? 'shop-custom-cover' : 'shop-mobile-cover');
      if (desktop || mobile) banner.insertAdjacentHTML('afterbegin', `<picture class="shop-banner-picture">
        ${mobile ? `<source media="(max-width: 767px)" srcset="${e(mobile)}">` : ''}
        <img src="${e(desktop || mobile)}" alt=""></picture>`);
    }
  }
  if (appearance.bannerSlides.length) targets.banner = bannerCarousel(banner, appearance.bannerSlides);
  const offerSection = document.createElement('section');
  offerSection.id = 'home-offers';
  offerSection.className = 'collection';
  offerSection.innerHTML = '<div class="section-head"><h2>Ofertas</h2></div><div class="product-grid"></div>';
  targets.offers = offerSection;
  const explore = targets.explore;
  if (appearance.sections.find(item => item.id === 'offers').enabled) explore.before(offerSection);
  const originalOrder = originalAppearance.sections.map(item => item.id).join(',');
  if (appearance.sections.map(item => item.id).join(',') !== originalOrder) {
    const main = $('#main');
    const layout = document.createElement('div');
    layout.className = 'shop-section-order';
    main.prepend(layout);
    for (const { id, enabled } of appearance.sections) {
      const target = targets[id];
      target.hidden = !enabled;
      if (['banner', 'categories'].includes(id)) layout.append(target);
      else {
        const wrapper = document.createElement('div');
        wrapper.className = 'container shop-section';
        wrapper.hidden = !enabled;
        wrapper.append(target);
        layout.append(wrapper);
      }
      if (id === 'banner') layout.append($('.store-profile'));
    }
  } else {
    for (const { id, enabled } of appearance.sections) targets[id].hidden = !enabled;
  }
}

function catalog() {
  const panel = $('#catalog-filters');
  const toggle = $('.filter-button');
  const category = $('[name="category"]', panel);
  const brand = $('[name="brand"]', panel);
  const size = $('[name="size"]', panel);
  const sort = $('#catalog-sort');
  const grid = $('.product-grid');
  const count = $('.results-bar > span');
  const sorted = values => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  for (const [select, values] of [
    [category, categoriesFor(productList)],
    [brand, sorted(productList.map(product => product.brand))],
    [size, sorted(productList.flatMap(product => product.variants.map(variant => variant.size)))]
  ]) {
    for (const value of values) select.add(new Option(value, value));
  }
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
  });
  const refresh = productDiscovery($('#catalog-search'), products => {
    const matches = products.filter(product =>
      (!category.value || product.category === category.value) &&
      (!brand.value || product.brand === brand.value) &&
      (!size.value || product.variants.some(variant => variant.size === size.value)));
    const compare = {
      featured: (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
      newest: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      lowest: (a, b) => price(a) - price(b),
      highest: (a, b) => price(b) - price(a)
    };
    cards(grid, matches.sort(compare[sort.value]));
    count.textContent = `${matches.length} ${matches.length === 1 ? 'produto' : 'produtos'} · seleção ilustrativa`;
  });
  panel.addEventListener('change', refresh);
  sort.addEventListener('change', refresh);
}

function details() {
  const requested = new URLSearchParams(location.search).get('id');
  const product = productList.find(item => item.id === (requested ?? 'produto-1')) || (!requested && productList[0]);
  if (!product) {
    $('#main').innerHTML = '<section class="container page-section"><h1>Produto indisponível</h1><p>Este produto não está disponível na vitrine.</p><a class="text-link" href="catalogo.html">Voltar ao catálogo</a></section>';
    document.title = `Produto indisponível | ${appearance.name}`;
    return;
  }
  const name = product.name;
  document.title = `${name} | ${appearance.name}`;
  const breadcrumb = $('.breadcrumb');
  breadcrumb.lastChild.textContent = ` / ${name}`;
  $('.product-info > .eyebrow').textContent = `${product.brand.toUpperCase()} / ${product.category === 'Tênis' ? 'LIFESTYLE' : product.category.toUpperCase()}`;
  setText('.product-info h1', name);
  $('.detail-price').innerHTML = priceLabel(product);
  setText('.description', product.description);
  const stock = $('.stock-status');
  stock.innerHTML = total(product) ? '<span class="availability-dot" aria-hidden="true"></span> Disponível · exemplo ilustrativo' : 'Esgotado';
  const images = product.images.length ? product.images : [primaryImage(product)];
  $('#main-visual').innerHTML = photo(images[0], name, false);
  $('.thumbnails').innerHTML = images.map((image, index) => `<button class="thumb ${index === 0 ? 'selected' : ''}" type="button" data-product-image="${index}" aria-pressed="${index === 0}" aria-label="Imagem ${index + 1} de ${e(name)}">${photo(image)}</button>`).join('');
  $('.thumbnails').addEventListener('click', event => {
    const button = event.target.closest('[data-product-image]');
    if (!button) return;
    document.querySelectorAll('[data-product-image]').forEach(thumb => {
      thumb.classList.toggle('selected', thumb === button);
      thumb.setAttribute('aria-pressed', String(thumb === button));
    });
    $('#main-visual').innerHTML = photo(images[Number(button.dataset.productImage)], name, false);
  });
  const selected = product.variants.find(item => item.size === '40' && item.quantity > 0) || product.variants.find(item => item.quantity > 0);
  const choices = $('.sizes > div');
  choices.innerHTML = product.variants.map(item => `<button class="size ${item === selected ? 'selected' : ''}" type="button" ${item.quantity ? '' : 'disabled'} data-size-value="${e(item.size)}" aria-pressed="${item === selected}">${e(item.size)}</button>`).join('') || '<p class="muted">Sem numerações cadastradas.</p>';
  const sizeLabel = item => item ? `BR ${item} · 1 unidade ilustrativa` : 'Sem estoque disponível';
  setText('.purchase-summary strong', money.format(price(product)));
  setText('.purchase-size', sizeLabel(selected?.size));
  updateInterest([{ product, size: selected?.size }]);
  choices.addEventListener('click', event => {
    const button = event.target.closest('[data-size-value]');
    if (!button || button.disabled) return;
    choices.querySelectorAll('button').forEach(item => {
      item.classList.toggle('selected', item === button);
      item.setAttribute('aria-pressed', String(item === button));
    });
    setText('.purchase-size', sizeLabel(button.dataset.sizeValue));
    updateInterest([{ product, size: button.dataset.sizeValue }]);
  });
  setText('.product-info details:first-of-type p', product.description);
  if (!total(product)) document.querySelectorAll('.purchase-buttons button').forEach(button => { button.disabled = true; });
  cards($('.product-grid'), productList.filter(item => item.id !== product.id).slice(0, 4));
  if (appearance.delivery) setText('.product-info details:last-child p', appearance.delivery);
}

const bagItems = [
  { id: 'produto-1', size: '40' }, { id: 'produto-4', size: '39' }
].flatMap(item => {
  const product = productList.find(record => record.id === item.id);
  return product ? [{ ...item, product }] : [];
});

const bagTotal = money.format(bagItems.reduce((sum, item) => sum + price(item.product), 0));

function updateInterest(items) {
  $('.confirm-items').innerHTML = items.map(({ product, size }) => {
    const amount = money.format(price(product));
    return `<div class="confirm-item">${photo(primaryImage(product), product.name)}
      <div><span class="eyebrow">${e(product.brand)}</span><strong>${e(product.name)}</strong>
      <p>${size ? `Numeração BR ${e(size)} · Quantidade 1` : 'Sem estoque disponível'}</p><p>${amount} / un.</p>
      <p class="confirm-subtotal">Subtotal ${amount}</p></div></div>`;
  }).join('');
  setText('#interest-dialog .total-line strong', money.format(items.reduce((sum, { product }) => sum + price(product), 0)));
}

function bag() {
  document.querySelectorAll('.bag-item').forEach((item, index) => {
    const entry = bagItems.find(record => record.id === (index ? 'produto-4' : 'produto-1'));
    if (!entry) { item.remove(); return; }
    const { product, size } = entry;
    item.querySelectorAll('a').forEach(link => { link.href = productURL(product); });
    const [imageLink] = item.querySelectorAll('a');
    imageLink.innerHTML = photo(primaryImage(product), product.name);
    setTextIn(item, 'h2 a', product.name);
    setTextIn(item, '.eyebrow', `${product.brand} / ${product.category === 'Tênis' ? 'Lifestyle' : product.category}`);
    setTextIn(item, '.muted', `Numeração BR ${size} · ${money.format(price(product))} / un.`);
    setTextIn(item, '.item-subtotal strong', money.format(price(product)));
    const remove = $('.remove', item);
    remove.setAttribute('aria-label', `Remover ${product.name}, demonstração`);
  });
  updateInterest(bagItems);
  const count = `${bagItems.length} ${bagItems.length === 1 ? 'item ilustrativo' : 'itens ilustrativos'}`;
  setText('.title-count', bagItems.length);
  setText('.bag-summary .total-line:first-of-type span:first-child', count);
  setText('.bag-summary .total-line:first-of-type span:last-child', bagTotal);
  setText('.bag-summary .total-line strong:last-child', bagTotal);
  setText('.bag-checkout-dock .purchase-summary .small', `Total estimado · ${count}`);
  setText('.bag-checkout-dock .purchase-summary strong', bagTotal);
  if (!bagItems.length) document.querySelectorAll('.bag-layout [data-open-interest]').forEach(button => { button.disabled = true; });
}

function setTextIn(root, selector, value) {
  const element = $(selector, root);
  if (element) element.textContent = value;
}

function applyAppearance() {
  const root = document.documentElement;
  appearanceVariables(root, appearance);
  if (JSON.stringify(appearance.colors) !== JSON.stringify(originalAppearance.colors)) root.classList.add('shop-custom-colors');
  if (appearance.font !== originalAppearance.font) root.classList.add('shop-custom-font');
  const name = appearance.name;
  document.title = document.title.replace(/RN Imports$/, () => name);
  document.querySelector('meta[name="description"]').content = appearance.description;
  document.querySelectorAll('.brand-logo').forEach(image => {
    image.alt = name;
    image.closest('a').setAttribute('aria-label', `${name}, início`);
    const source = imageURL(appearance.logo);
    image.hidden = !source;
    if (source && appearance.logo !== originalAppearance.logo) {
      image.src = source;
      image.classList.add('shop-custom-logo');
    }
    if (!source && !image.parentElement.querySelector('.shop-name')) image.parentElement.append(document.createTextNode(name));
  });
  if (appearance.logo !== originalAppearance.logo) {
    document.querySelectorAll('.store-monogram img').forEach(image => {
      const source = imageURL(appearance.logo);
      if (source && appearance.logo !== originalAppearance.logo) {
      image.src = source;
      image.classList.add('shop-custom-logo');
    }
      else image.parentElement.hidden = true;
    });
  }
  setText('.shop-name', name);
  setText('.banner-copy .eyebrow', `COLEÇÃO ${name.toUpperCase()}`);
  setText('#store-name', name);
  $('.store-profile-link')?.setAttribute('aria-label', `${name}, informações da loja`);
  setText('#store-info-title', name);
  setText('.store-information-heading .eyebrow', `CONHEÇA A ${name.toUpperCase()}`);
  setText('.store-profile-copy p', appearance.slogan);
  setText('.store-information-heading p', appearance.slogan);
  setText('.announcement', appearance.slogan.toUpperCase());
  if (appearance.slogan !== originalAppearance.slogan) setText('.footer-brand p', appearance.slogan);
  setText('.footer-column:last-child h2', name);
  setText('.footer-column:last-child a', `Sobre ${name}`);
  setText('.footer-bottom > span', `© 2026 ${name}.`);
  setText('.store-description p', appearance.description);
  const contact = $('.store-contact-card');
  if (contact) {
    if (appearance.service) setTextIn(contact, '.muted', appearance.service);
    if (appearance.whatsapp || appearance.instagram || appearance.delivery) {
      contact.querySelector('[data-store-contact-pending]').hidden = Boolean(appearance.whatsapp);
      const list = document.createElement('ul');
      list.className = 'shop-contact';
      [appearance.whatsapp && `WhatsApp: ${appearance.whatsapp}`, appearance.instagram && `Instagram: ${appearance.instagram}`, appearance.delivery]
        .filter(Boolean).forEach(value => { const li = document.createElement('li'); li.textContent = value; list.append(li); });
      contact.append(list);
    }
  }
  if (appearance.delivery && page === 'sacola.html') setText('.bag-summary > p', appearance.delivery);
}

function updateWhatsAppLink() {
  const link = $('.floating-whatsapp');
  const input = (appearance.whatsapp || '').trim();
  let number = input.replace(/\D/g, '');
  if (input.startsWith('00')) number = number.slice(2);
  else if (!input.startsWith('+') && /^\d{10,11}$/.test(number)) number = '55' + number;

  const hasContact = /^[1-9]\d{7,14}$/.test(number);
  const label = hasContact ? 'Conversar com a loja no WhatsApp' : 'Compartilhar a loja pelo WhatsApp';
  const destination = new URL('https://wa.me/' + (hasContact ? number : ''));
  if (!hasContact) destination.searchParams.set('text', appearance.name + ' — ' + new URL('index.html', location.href).href);
  link.href = destination.href;
  link.title = label;
  link.setAttribute('aria-label', label);
}

function renderStorefront(customized) {
  updateWhatsAppLink();
  if (customized) applyAppearance();
  setText('.floating-bag .order-total', bagTotal);
  document.querySelectorAll('.bag-count').forEach(badge => {
    badge.textContent = bagItems.length;
    if (badge.hasAttribute('aria-label')) badge.setAttribute('aria-label', `${bagItems.length} itens ilustrativos`);
    if (badge.closest('.bag-link')) badge.closest('a').setAttribute('aria-label', `Ver sacola ilustrativa com ${bagItems.length} itens`);
  });
  if (page === 'index.html') {
    home(customized);
    homeProducts();
  }
  if (page === 'catalogo.html') catalog();
  if (page === 'produto.html') details();
  if (page === 'sacola.html') bag();
}

function connectPreview() {
  const selectors = ['#header', '#main', '#footer'];
  const templates = selectors.map(selector => $(selector).cloneNode(true));
  const originalTitle = document.title;
  const meta = $('meta[name="description"]');
  const originalDescription = meta.content;
  const root = document.documentElement;
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent
      || event.data?.type !== 'vitraflow:appearance-preview' || !event.data.appearance) return;
    const scrollTop = window.scrollY;
    const railPositions = new Map([...document.querySelectorAll('.product-rail')].map(rail => [rail.id, rail.scrollLeft]));
    productObserver?.disconnect();
    disposeCarousel?.();
    disposeCarousel = undefined;
    selectors.forEach((selector, index) => $(selector).replaceWith(templates[index].cloneNode(true)));
    document.title = originalTitle;
    meta.content = originalDescription;
    root.classList.remove('shop-custom-colors', 'shop-custom-font');
    appearance = event.data.appearance;
    renderStorefront(JSON.stringify(appearance) !== JSON.stringify(originalAppearance));
    for (const rail of document.querySelectorAll('.product-rail')) rail.scrollLeft = railPositions.get(rail.id) || 0;
    window.scrollTo({ top: scrollTop, behavior: 'instant' });
    document.dispatchEvent(new Event('vitraflow:preview-rendered'));
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault();
  });
}

if (previewMode) connectPreview();
renderStorefront(state.appearanceSaved);

window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) location.reload();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && JSON.stringify(readStore()) !== JSON.stringify(state)) location.reload();
});
