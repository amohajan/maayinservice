// Builds the Maayin Baby shop: /baby/, /baby/shop/, /baby/bag/ and one page per product.
import { mkdirSync, writeFileSync } from 'node:fs';

export function buildBaby({ shop, catalogue, settings, esc, when, paragraphs, img, slug, telHref, absolute }) {
  const open = shop.accept_orders === true;
  const brand = shop.brand_name || 'Maayin Baby';
  const money = (n) => `$${Number(n || 0).toFixed(2)}`;

  const used = new Set(['shop', 'bag']); // addresses the shop itself uses
  const categories = (catalogue.categories ?? [])
    .filter((c) => c.name && c.visible !== false)
    .map((c) => {
      const id = slug(c.name);
      const products = (c.products ?? [])
        .filter((p) => p.name && p.visible !== false)
        .map((p) => {
          let pid = slug(p.name);
          for (let n = 2; used.has(pid); n++) pid = `${slug(p.name)}-${n}`;
          used.add(pid);
          const options = (p.options ?? []).filter((o) => o.name && o.choices?.length);
          return { ...p, options, id: pid, price: Number(p.price) || 0, stock: p.in_stock !== false, category: c.name, categoryId: id, url: `/baby/${pid}/` };
        });
      return { ...c, id, products };
    })
    .filter((c) => c.products.length);
  const products = categories.flatMap((c) => c.products);

  // What the bag needs to know about each product.
  const data = JSON.stringify({
    products: Object.fromEntries(
      products.map((p) => [p.id, { name: p.name, price: p.price, url: p.url, photo: p.photo, stock: p.stock, options: p.options.map((o) => o.name) }]),
    ),
  }).replace(/</g, '\\u003c');

  const card = (p) => `
<li class="card" data-category="${p.categoryId}" data-price="${p.price}" data-text="${esc(`${p.name} ${p.category} ${p.summary ?? ''} ${p.material ?? ''}`.toLowerCase())}">
  <a href="${p.url}">
    <span class="card-photo">${when(p.photo, img(p.photo, '', { sizes: '(max-width: 700px) 50vw, 25vw' }))}</span>
    <span class="card-name">${esc(p.name)}</span>
    <span class="card-price">${money(p.price)}${when(!p.stock, ' <em>Sold out</em>')}</span>
  </a>
</li>`;

  const shell = (title, body, { description = shop.seo_description, photo = shop.photo, current = '' } = {}) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${when(photo, `<meta property="og:image" content="${esc(absolute(photo ?? ''))}">`)}
${when(!open, '<meta name="robots" content="noindex">')}
<meta name="theme-color" content="#E6EEDF">
<link rel="icon" href="${esc(settings.logo || '/favicon.svg')}">
<link rel="preload" href="/fonts/gabarito-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/baby.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${when(!open && shop.closed_message, `<p class="notice">${esc(shop.closed_message)}</p>`)}
<header class="top"><div class="wrap">
  <a class="brand" href="/baby/">${when(settings.logo, `<img src="${esc(settings.logo)}" alt="">`)}<span>${esc(brand)}</span></a>
  <nav aria-label="Main"><a href="/baby/shop/"${when(current === 'shop', ' aria-current="page"')}>Shop all</a><a href="/baby/#categories">Categories</a><a href="/">All of Maayin</a></nav>
  <a class="bag-link" href="/baby/bag/"${when(current === 'bag', ' aria-current="page"')}>Bag <span class="bag-count" data-bag-count>0</span></a>
</div></header>
<main id="main">${body}</main>
<footer class="bottom"><div class="wrap">
  <p>&copy; ${new Date().getFullYear()} ${esc(brand)}</p>
  <p>${[settings.phone && `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`, settings.email && `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`].filter(Boolean).join('')}</p>
</div></footer>
<p class="toast" role="status" data-toast hidden></p>
<script type="application/json" id="shop-data">${data}</script>
<script src="/baby.js" defer></script>
</body>
</html>`;

  const write = (path, html) => {
    mkdirSync(`dist${path}`, { recursive: true });
    writeFileSync(`dist${path}index.html`, html);
  };

  /* ---------- shop front ---------- */
  const featured = products.filter((p) => p.featured);
  write(
    '/baby/',
    shell(
      shop.seo_title || brand,
      `
<section class="hero"><div class="wrap">
  <div class="hero-text">
    <h1>${esc(shop.heading)}</h1>
    ${paragraphs(shop.text)}
    <a class="button" href="/baby/shop/">${esc(shop.button_label || 'Shop everything')}</a>
  </div>
  <div class="rainbow"><div><div><div><div class="rainbow-photo">${when(shop.photo, img(shop.photo, shop.photo_description, { sizes: '(max-width: 800px) 70vw, 32vw', eager: true }))}</div></div></div></div></div>
</div></section>
<section class="wrap section" id="categories">
  <h2>Shop by category</h2>
  <ul class="arches">${categories
    .map(
      (c) => `
    <li><a href="/baby/shop/#${c.id}"><span class="arch">${when(c.photo, img(c.photo, '', { sizes: '(max-width: 700px) 50vw, 16vw' }))}</span><strong>${esc(c.name)}</strong>${when(c.text, `<span>${esc(c.text)}</span>`)}</a></li>`,
    )
    .join('')}
  </ul>
</section>
${when(
  featured.length,
  `<section class="wrap section"><div class="row"><h2>${esc(shop.featured_heading || 'Favorites')}</h2><a href="/baby/shop/">See all ${products.length} products</a></div><ul class="cards">${featured.map(card).join('')}</ul></section>`,
)}
${when(shop.note_heading, `<section class="note"><div class="wrap"><h2>${esc(shop.note_heading)}</h2>${paragraphs(shop.note_text)}</div></section>`)}
${when(
  shop.steps?.length,
  `<section class="wrap section"><h2>${esc(shop.steps_heading)}</h2><ol class="steps">${(shop.steps ?? []).map((s) => `<li><h3>${esc(s.title)}</h3>${paragraphs(s.text)}</li>`).join('')}</ol></section>`,
)}`,
    ),
  );

  /* ---------- all products ---------- */
  write(
    '/baby/shop/',
    shell(
      `Shop all | ${brand}`,
      `
<section class="wrap section shop">
  <h1>Shop all</h1>
  <div class="filters" data-filters hidden>
    <div class="chips" role="group" aria-label="Category"><button type="button" data-show="" aria-pressed="true">Everything</button>${categories.map((c) => `<button type="button" data-show="${c.id}" aria-pressed="false">${esc(c.name)}</button>`).join('')}</div>
    <div class="tools">
      <label>Search <input type="search" data-search></label>
      <label>Sort by <select data-sort><option value="">Our order</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
    </div>
  </div>
  <p class="count" data-count role="status">${products.length} products</p>
  <ul class="cards" data-cards>${products.map(card).join('')}</ul>
  <p class="empty" data-empty hidden>Nothing matches. Try another word or category.</p>
</section>`,
      { current: 'shop' },
    ),
  );

  /* ---------- product pages ---------- */
  for (const p of products) {
    const more = categories.find((c) => c.id === p.categoryId).products.filter((x) => x !== p);
    const others = [...more, ...products.filter((x) => x.categoryId !== p.categoryId && x.featured)].slice(0, 4);
    write(
      p.url,
      shell(
        `${p.name} | ${brand}`,
        `
<section class="wrap section product">
  <div class="product-photo">${when(p.photo, img(p.photo, p.photo_description, { sizes: '(max-width: 800px) 100vw, 50vw', eager: true }))}</div>
  <div>
    <p class="crumb"><a href="/baby/shop/#${p.categoryId}">${esc(p.category)}</a></p>
    <h1>${esc(p.name)}</h1>
    <p class="price">${money(p.price)}</p>
    ${paragraphs(p.summary)}
    <form data-add="${p.id}">
      ${p.options
        .map(
          (o, i) => `<fieldset><legend>${esc(o.name)}</legend><div class="choices">${o.choices
            .map((c) => `<label><input type="radio" name="option-${i}" value="${esc(c)}" required${o.choices.length === 1 ? ' checked' : ''}><span>${esc(c)}</span></label>`)
            .join('')}</div><p class="error" hidden>Choose a ${esc(o.name.toLowerCase())}.</p></fieldset>`,
        )
        .join('')}
      ${p.stock ? '<button class="button" type="submit">Add to bag</button>' : '<p class="sold">Sold out for now</p>'}
    </form>
    ${paragraphs(p.details)}
    ${when(p.material, `<dl><dt>Made from</dt><dd>${esc(p.material)}</dd></dl>`)}
  </div>
</section>
${when(others.length, `<section class="wrap section"><h2>You might also like</h2><ul class="cards">${others.map(card).join('')}</ul></section>`)}`,
        { description: p.summary || shop.seo_description, photo: p.photo },
      ),
    );
  }

  /* ---------- bag and order form ---------- */
  const field = (id, label, attrs = '', optional = false) =>
    `<div class="field"><label for="${id}">${label}${optional ? ' (optional)' : ''}</label><input id="${id}" name="${id}" ${attrs}${optional ? '' : ` required aria-describedby="${id}-error"`}>${optional ? '' : `<p class="error" id="${id}-error" hidden></p>`}</div>`;
  write(
    '/baby/bag/',
    shell(
      `Your bag | ${brand}`,
      `
<section class="wrap section bag">
  <h1 data-bag-title>Your bag</h1>
  <noscript><p>The bag needs JavaScript. Please turn it on in your browser, or contact us to order.</p></noscript>
  <div data-bag-empty hidden><p>Your bag is empty.</p><a class="button" href="/baby/shop/">Shop everything</a></div>
  <div class="bag-grid" data-bag-full hidden>
    <div><ul class="lines" data-lines></ul><p class="subtotal">Subtotal <strong data-subtotal></strong></p><p class="small">${esc(shop.checkout_note)}</p></div>
    ${
      open
        ? `<form class="order" name="baby-order" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
      <h2>Send your order</h2>
      <input type="hidden" name="form-name" value="baby-order"><input type="hidden" name="subject" value="New Maayin Baby order"><input type="hidden" name="order"><input type="hidden" name="subtotal">
      <p hidden><label>Leave this empty <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
      ${field('name', 'Name', 'autocomplete="name"')}
      <div class="pair">${field('phone', 'Phone', 'type="tel" autocomplete="tel"')}${field('email', 'Email', 'type="email" autocomplete="email"')}</div>
      ${field('address', 'Street address', 'autocomplete="address-line1"')}
      ${field('apartment', 'Apartment or unit', 'autocomplete="address-line2"', true)}
      <div class="trio">${field('city', 'City', 'autocomplete="address-level2"')}${field('state', 'State', 'autocomplete="address-level1" maxlength="20"')}${field('zip', 'ZIP code', 'autocomplete="postal-code" inputmode="numeric" maxlength="10"')}</div>
      <div class="field"><label for="notes">Anything we should know? (optional)</label><textarea id="notes" name="notes" rows="3" maxlength="500"></textarea></div>
      <button class="button" type="submit">Send order</button>
      <p class="error" data-form-error role="alert" hidden>Your order was not sent. Check your connection and try again${settings.phone ? `, or call ${esc(settings.phone)}` : ''}.</p>
    </form>`
        : `<div class="order closed"><h2>Orders open soon</h2>${paragraphs(shop.closed_message)}${when(settings.email, `<p>Questions? Write to <a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>.</p>`)}</div>`
    }
  </div>
  <div class="sent" data-sent tabindex="-1" hidden><h1>${esc(shop.success_heading || 'Order sent')}</h1>${paragraphs(shop.success_text)}<a class="button" href="/baby/">Back to the shop</a></div>
</section>`,
      { current: 'bag' },
    ),
  );
  console.log(`Built /baby/ with ${categories.length} categories and ${products.length} products. Orders are ${open ? 'open' : 'closed (preview)'}.`);
}
