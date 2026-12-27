// Turns the files in /content into the finished website in /dist.
// Netlify runs this by itself every time something is saved in /admin or pushed to GitHub.
import { readFileSync, writeFileSync, cpSync, rmSync, mkdirSync } from 'node:fs';

const read = (name) => JSON.parse(readFileSync(new URL(`./content/${name}.json`, import.meta.url), 'utf8'));
const settings = read('settings');
const services = (read('services').services ?? []).filter((s) => s.name && s.visible !== false);
const photos = (read('gallery').photos ?? []).filter((p) => p.photo);
const sections = (read('page').sections ?? []).filter((s) => s.visible !== false);

/* ---------- helpers ---------- */

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slug = (v) =>
  String(v ?? '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';
const when = (value, html) => (value ? html : '');
const paragraphs = (text, cls = '') =>
  String(text ?? '')
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p${when(cls, ` class="${cls}"`)}>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
const link = (url) => (/^(https?:|mailto:|tel:|#|\/)/i.test(url ?? '') ? url : `https://${url}`);
const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;
const absolute = (url) => (/^https?:/.test(url) ? url : `${process.env.URL ?? ''}${url}`);

// Unsplash can resize its own photos, so phones download small ones.
// Photos uploaded in /admin are already shrunk by the editor.
function img(src, alt, { sizes = '100vw', eager = false } = {}) {
  let srcset = '';
  let url = src;
  if (/^https:\/\/images\.unsplash\.com\//.test(src)) {
    const at = (w) => {
      const u = new URL(src);
      u.searchParams.set('w', w);
      return u.href;
    };
    srcset = ` srcset="${[480, 800, 1200, 1800].map((w) => `${esc(at(w))} ${w}w`).join(', ')}" sizes="${sizes}"`;
    url = at(1200);
  }
  return `<img src="${esc(url)}"${srcset} alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

// Picks dark or light text, whichever is easier to read on the chosen colour.
const hex = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback);
function luminance(colour) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colour.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const readableOn = (colour) => (luminance(colour) > 0.22 ? '#14191C' : '#FFFFFF');

/* ---------- page ids and menu ---------- */

const used = new Set();
for (const s of sections) {
  const base = s.type === 'contact' ? 'enquiry' : slug(s.menu_label || s.heading || s.type);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  s.id = id;
}
const contactId = sections.find((s) => s.type === 'contact')?.id;
const menu = sections.filter((s) => s.menu_label);
for (const [i, s] of services.entries()) s.id = `service-${i + 1}-${slug(s.name)}`;

/* ---------- sections ---------- */

const intro = (s) =>
  when(
    s.heading || s.text,
    `<div class="intro">${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}</div>`,
  );

// Lays any number of rooms out in full rows, like walls in a floor plan.
function planRows(items) {
  const rowCount = Math.ceil(items.length / 4);
  const rows = [];
  let start = 0;
  for (let r = 0; r < rowCount; r++) {
    const take = Math.floor((items.length - start) / (rowCount - r));
    rows.push(items.slice(start, start + take));
    start += take;
  }
  return rows;
}
const WIDTH = { small: 1, medium: 1.35, large: 1.8 };

const render = {
  hero: (s) => `
<section class="hero wrap" id="${s.id}">
  <h1>${esc(s.heading)}</h1>
  <div class="hero-side">
    ${paragraphs(s.text)}
    ${when(s.button_label && contactId, `<a class="button" href="#${contactId}">${esc(s.button_label)}</a>`)}
  </div>
  ${when(s.photo, `<div class="hero-photo">${img(s.photo, s.photo_description, { eager: true })}</div>`)}
</section>`,

  services(s) {
    const items = services.filter((x) => x.kind !== 'form' && (!s.show || s.show === 'all' || x.kind === s.show));
    if (!items.length) return '';
    const opener = (x) => `href="#${contactId ?? s.id}" data-open="${x.id}"`;
    const plan = () => `
  <div class="plan">
    ${planRows(items)
      .map(
        (row) => `<div class="plan-row">${row
          .map(
            (x) => `
      <a class="room" ${opener(x)} style="flex-grow:${WIDTH[x.size] ?? WIDTH.medium}">
        <span class="room-photo">${when(x.photo, img(x.photo, '', { sizes: '(max-width: 760px) 100vw, 40vw', eager: true }))}</span>
        <span class="tape">${esc(x.name)}</span>
        ${when(x.summary, `<span class="room-text">${esc(x.summary)}</span>`)}
      </a>`,
          )
          .join('')}</div>`,
      )
      .join('')}
  </div>`;
    const list = () => `
  <ul class="trades">
    ${items
      .map(
        (x) => `<li><a class="trade" ${opener(x)}>
      <span class="trade-photo">${when(x.photo, img(x.photo, '', { sizes: '240px' }))}</span>
      <span class="trade-text"><strong>${esc(x.name)}</strong><span>${esc(x.summary)}</span></span>
    </a></li>`,
      )
      .join('')}
  </ul>`;
    return `
<section class="wrap services services-${s.layout === 'list' ? 'list' : 'plan'}" id="${s.id}">
  ${intro(s)}
  ${s.layout === 'list' ? list() : plan()}
</section>`;
  },

  offers: (s) => `
<section class="wrap" id="${s.id}">
  ${intro(s)}
  <div class="offers">${(s.items ?? [])
    .map((x) => {
      const service = services.find((v) => v.name === x.form_choice);
      const href = x.button_link ? link(x.button_link) : `#${contactId ?? ''}`;
      return `
    <div class="offer">
      <h3>${esc(x.title)}</h3>
      ${paragraphs(x.text)}
      ${when(x.prices?.length, `<dl>${(x.prices ?? []).map((p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.price)}</dd></div>`).join('')}</dl>`)}
      ${when(x.button_label, `<a class="button" href="${esc(href)}"${when(service && contactId && !x.button_link, ` data-pick="${service?.id}"`)}>${esc(x.button_label)}</a>`)}
    </div>`;
    })
    .join('')}</div>
</section>`,

  gallery: (s) =>
    when(
      photos.length,
      `
<section class="wrap" id="${s.id}">
  ${intro(s)}
  <div class="gallery">
    ${photos
      .map(
        (p) => `<figure><button type="button" data-photo="${esc(p.photo)}" aria-label="Enlarge photo: ${esc(p.photo_description || p.caption || 'gallery photo')}">${img(p.photo, p.photo_description, { sizes: '(max-width: 760px) 100vw, 33vw' })}</button>${when(p.caption, `<figcaption>${esc(p.caption)}</figcaption>`)}</figure>`,
      )
      .join('')}
  </div>
</section>`,
    ),

  text_photo: (s) => `
<section class="wrap split${s.photo_side === 'left' ? ' photo-left' : ''}${s.photo ? '' : ' no-photo'}" id="${s.id}">
  <div>
    ${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}
    ${paragraphs(s.text)}
    ${when(s.button_label, `<a class="button" href="${esc(s.button_link ? link(s.button_link) : `#${contactId ?? ''}`)}">${esc(s.button_label)}</a>`)}
  </div>
  ${when(s.photo, `<div class="split-photo">${img(s.photo, s.photo_description, { sizes: '(max-width: 760px) 100vw, 50vw' })}</div>`)}
</section>`,

  steps: (s) => `
<section class="wrap" id="${s.id}">
  ${intro(s)}
  <ol class="steps">${(s.items ?? []).map((x) => `<li><h3>${esc(x.title)}</h3>${paragraphs(x.text)}</li>`).join('')}</ol>
</section>`,

  reviews: (s) => `
<section class="wrap" id="${s.id}">
  ${intro(s)}
  <div class="reviews">${(s.items ?? [])
    .map(
      (x) => `<figure><blockquote>${paragraphs(x.quote)}</blockquote><figcaption>${esc(x.name)}${when(x.detail, `<span>${esc(x.detail)}</span>`)}</figcaption></figure>`,
    )
    .join('')}</div>
</section>`,

  faq: (s) => `
<section class="wrap" id="${s.id}">
  ${intro(s)}
  <div class="faq">${(s.items ?? []).map((x) => `<details><summary>${esc(x.question)}</summary>${paragraphs(x.answer)}</details>`).join('')}</div>
</section>`,

  contact(s) {
    const details = [
      settings.phone && ['Phone', `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`],
      settings.email && ['Email', `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`],
      settings.address && ['Address', esc(settings.address).replace(/\n/g, '<br>')],
      settings.service_area && ['Areas covered', esc(settings.service_area).replace(/\n/g, '<br>')],
      settings.registration && ['PA contractor registration', esc(settings.registration)],
      settings.hours && ['Hours', esc(settings.hours).replace(/\n/g, '<br>')],
    ].filter(Boolean);
    const limit = Number(s.message_limit) > 0 ? Math.floor(Number(s.message_limit)) : 500;
    const extra = (q, i) => {
      if (!q.label) return '';
      const id = `extra-${i}`;
      const attrs = `id="${id}" name="${esc(q.label)}"${q.required ? ' required' : ''}`;
      const field =
        q.kind === 'long'
          ? `<textarea ${attrs} rows="4"></textarea>`
          : q.kind === 'choice'
            ? `<select ${attrs}><option value="">Choose one</option>${(q.choices ?? []).map((c) => `<option>${esc(c)}</option>`).join('')}</select>`
            : `<input ${attrs} type="${q.kind === 'date' ? 'date' : 'text'}">`;
      return `<div class="field"><label for="${id}">${esc(q.label)}${q.required ? '' : ' (optional)'}</label>${field}</div>`;
    };
    return `
<section class="contact" id="${s.id}">
  <div class="wrap contact-grid">
    <div class="contact-text">
      <h2>${esc(s.heading)}</h2>
      ${paragraphs(s.text)}
      ${when(details.length, `<dl>${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`)}
    </div>
    <div class="form-card">
      <form name="enquiry" method="POST" action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
        <input type="hidden" name="form-name" value="enquiry">
        <input type="hidden" name="subject" value="New website enquiry">
        <input type="hidden" name="services">
        <p hidden><label>Leave this empty <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
        <div class="field"><label for="name">Name</label><input id="name" name="name" autocomplete="name" required></div>
        <div class="pair">
          <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" autocomplete="tel" required></div>
          <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required></div>
        </div>
        <fieldset aria-describedby="services-error">
          <legend>Services required</legend>
          <div class="choices">${services.map((x) => `<label><input type="checkbox" name="services[]" value="${esc(x.name)}" data-for="${x.id}"><span>${esc(x.name)}</span></label>`).join('')}</div>
          <p class="error" id="services-error" hidden>Choose at least one service.</p>
        </fieldset>
        ${when(
          s.message_label,
          `<div class="field"><label for="message">${esc(s.message_label)} (optional)</label><textarea id="message" name="message" rows="5" maxlength="${limit}" aria-describedby="message-count"></textarea><p class="count" id="message-count">Up to ${limit} characters</p></div>`,
        )}
        ${(s.extra_questions ?? []).map(extra).join('')}
        <button class="button" type="submit">${esc(s.button_label || 'Send enquiry')}</button>
        <p class="error" id="form-error" role="alert" hidden>Your enquiry was not sent. Check your connection and try again${settings.phone ? `, or call ${esc(settings.phone)}` : ''}.</p>
      </form>
      <div class="sent" tabindex="-1" hidden>
        <h3>${esc(s.success_heading || 'Enquiry sent')}</h3>
        ${paragraphs(s.success_text)}
      </div>
    </div>
  </div>
</section>`;
  },
};

const shownKinds = new Set(sections.filter((s) => s.type === 'services').map((s) => s.show || 'all'));
const dialogs = services
  .filter((x) => x.kind !== 'form' && (shownKinds.has('all') || shownKinds.has(x.kind)))
  .map(
    (x) => `
<dialog class="service-dialog" id="${x.id}" aria-labelledby="${x.id}-title">
  ${when(x.photo, `<div class="dialog-photo">${img(x.photo, x.photo_description, { sizes: '(max-width: 760px) 100vw, 460px' })}</div>`)}
  <div class="dialog-text">
    <h2 id="${x.id}-title">${esc(x.name)}</h2>
    ${paragraphs(x.details || x.summary)}
    ${when(x.includes?.length, `<ul${x.includes?.length > 6 ? ' class="long"' : ''}>${(x.includes ?? []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`)}
    ${when(contactId, `<a class="button" href="#${contactId}" data-pick="${x.id}">Add to enquiry</a>`)}
  </div>
  <button class="close" type="button" data-close aria-label="Close">&times;</button>
</dialog>`,
  )
  .join('');

/* ---------- page shell ---------- */

const name = settings.company_name || 'Home improvement';
const c = settings.colours ?? {};
const colours = {
  bg: hex(c.background, '#F7F9FA'),
  ink: hex(c.text, '#20272B'),
  tape: hex(c.tape, '#76AEE8'),
  button: hex(c.button, '#174E96'),
};
const theme = `:root{--bg:${colours.bg};--ink:${colours.ink};--tape:${colours.tape};--on-tape:${readableOn(colours.tape)};--button:${colours.button};--on-button:${readableOn(colours.button)}}`;
const shareImage = settings.seo?.share_image || services.find((s) => s.photo)?.photo;
const social = (settings.social ?? []).filter((x) => x.url && x.name);
const business = {
  '@context': 'https://schema.org',
  '@type': 'HomeAndConstructionBusiness',
  name,
  url: process.env.URL,
  telephone: settings.phone || undefined,
  email: settings.email || undefined,
  address: settings.address || undefined,
  areaServed: settings.service_area || undefined,
  image: shareImage ? absolute(shareImage) : undefined,
  sameAs: social.length ? social.map((x) => link(x.url)) : undefined,
};

const page = ({ title, body, home }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${
  home
    ? `<meta name="description" content="${esc(settings.seo?.description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(settings.seo?.description)}">
<meta property="og:type" content="website">
${when(shareImage, `<meta property="og:image" content="${esc(absolute(shareImage ?? ''))}">`)}
<script type="application/ld+json">${JSON.stringify(business).replace(/</g, '\\u003c')}</script>`
    : '<meta name="robots" content="noindex">'
}
<meta name="theme-color" content="${colours.bg}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/schibsted-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${theme}</style>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${when(settings.announcement, `<p class="announcement">${esc(settings.announcement)}</p>`)}
<header class="site-header wrap">
  <a class="brand" href="/">${settings.logo ? `<img src="${esc(settings.logo)}" alt="${esc(name)}">` : esc(name)}</a>
  ${when(home && menu.length, `<nav aria-label="Main">${menu.map((s) => `<a href="#${s.id}">${esc(s.menu_label)}</a>`).join('')}</nav>`)}
  <div class="header-actions">
    ${when(settings.phone, `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`)}
    ${when(home && contactId && settings.header_button, `<a class="button small" href="#${contactId}">${esc(settings.header_button)}</a>`)}
  </div>
</header>
<main id="main">${body}</main>
<footer class="wrap site-footer">
  <p>&copy; ${new Date().getFullYear()} ${esc(name)}${when(settings.registration, `<br>Pennsylvania Home Improvement Contractor registration: ${esc(settings.registration)}`)}</p>
  ${when(social.length, `<ul>${social.map((x) => `<li><a href="${esc(link(x.url))}" rel="noopener">${esc(x.name)}</a></li>`).join('')}</ul>`)}
</footer>
${home ? `${dialogs}<dialog class="photo-dialog" aria-label="Photo"><img alt=""><button class="close" type="button" data-close aria-label="Close">&times;</button></dialog><script src="/script.js" defer></script>` : ''}
</body>
</html>`;

/* ---------- write the site ---------- */

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('static', 'dist', { recursive: true });

const body = sections
  .map((s) => {
    if (render[s.type]) return render[s.type](s);
    console.warn(`Skipped a section with an unknown type: ${s.type}`);
    return '';
  })
  .join('');
writeFileSync('dist/index.html', page({ title: settings.seo?.title || name, body, home: true }));

const contact = sections.find((s) => s.type === 'contact');
writeFileSync(
  'dist/thanks.html',
  page({
    title: `Enquiry sent | ${name}`,
    body: `<section class="wrap hero"><h1>${esc(contact?.success_heading || 'Enquiry sent')}</h1><div class="hero-side">${paragraphs(contact?.success_text)}<a class="button" href="/">Back to the website</a></div></section>`,
  }),
);

writeFileSync(
  'dist/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="${colours.ink}"/><rect x="3" y="8" width="26" height="17" fill="${colours.tape}" transform="rotate(-5 16 16)"/><text x="16" y="22" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="15" fill="${readableOn(colours.tape)}">${esc([...name][0] ?? '')}</text></svg>`,
);

// Connects the /admin editor to whichever GitHub repository Netlify is building from.
const repo =
  process.env.CMS_REPO || (process.env.REPOSITORY_URL ?? '').match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/)?.[1];
const branch = process.env.CMS_BRANCH || (process.env.CONTEXT === 'production' && process.env.BRANCH) || 'main';
if (!repo) console.warn('No GitHub repository found, so /admin cannot save yet. This is normal on your own computer.');
const config = readFileSync('static/admin/config.yml', 'utf8')
  .replace('__REPO__', () => repo ?? 'owner/repository')
  .replace('__BRANCH__', () => branch);
writeFileSync('dist/admin/config.yml', config);

console.log(`Built ${sections.length} sections, ${services.length} services and ${photos.length} gallery photos.`);
