// Turns the files in /content into the finished website in /dist.
// Netlify runs this by itself every time something is saved in /admin or pushed to GitHub.
import { readFileSync, writeFileSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { buildBaby } from './baby.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`./content/${name}.json`, import.meta.url), 'utf8'));
const settings = read('settings');
const allServices = (read('services').services ?? []).filter((s) => s.name && s.visible !== false);
const allPhotos = (read('gallery').photos ?? []).filter((p) => p.photo);

// The main page asks visitors to choose; each choice leads to its own page.
const pages = {
  home: { ...read('home'), url: '/' },
  improvement: { ...read('improvement'), url: '/home-improvement/', form: 'enquiry' },
  interior: { ...read('interior'), url: '/home-interior/', form: 'interior-enquiry' },
};
const babyShop = read('baby');
// Each side also has a page for people who want to work with the company.
for (const side of ['improvement', 'interior']) {
  const jobs = read(`${side}-jobs`);
  if (jobs.visible === false) continue; // not taking applications: no page and no links to it
  pages[`${side}Jobs`] = { ...jobs, url: `${pages[side].url}work-with-us/`, form: `${side}-application`, side, parent: pages[side] };
  pages[side].jobs = pages[`${side}Jobs`];
}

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

for (const [i, s] of allServices.entries()) s.id = `service-${i + 1}-${slug(s.name)}`;

// What the page being built contains. openPage() fills these in, one page at a time.
let current, sections, services, photos, contactId, menu;
function openPage(key) {
  current = pages[key];
  sections = (current.sections ?? []).filter((s) => s.visible !== false);
  const side = current.side ?? key;
  services = allServices.filter((s) => s.kind === side || (s.kind === 'form' && !current.parent));
  photos = allPhotos.filter((p) => !p.page || p.page === 'both' || p.page === side);
  const used = new Set();
  for (const s of sections) {
    const base = s.type === 'contact' ? 'enquiry' : slug(s.menu_label || s.heading || s.type);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    s.id = id;
  }
  contactId = sections.find((s) => s.type === 'contact')?.id;
  menu = sections.filter((s) => s.menu_label);
}

/* ---------- sections ---------- */

const intro = (s) =>
  when(
    s.heading || s.text,
    `<div class="intro">${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}</div>`,
  );

// Lays any number of rooms out in full rows, like walls in a floor plan.
function planRows(items) {
  const rowCount = Math.ceil(items.length / 3);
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

  choices: (s) => `
<section class="wrap choose" id="${s.id}">
  <div class="intro"><h1>${esc(s.heading)}</h1>${paragraphs(s.text)}</div>
  <div class="choices-plan">${(s.items ?? [])
    .filter((x) => x.page !== 'baby' || babyShop.visible !== false)
    .map(
      (x) => `
    <a class="choice" href="${esc(x.page === 'baby' ? '/baby/' : (pages[x.page]?.url ?? '/'))}">
      <span class="room-photo">${when(x.photo, img(x.photo, x.photo_description, { sizes: '(max-width: 760px) 100vw, 55vw', eager: true }))}</span>
      <span class="tape">${esc(x.title)}</span>
      <span class="choice-text"><span>${esc(x.text)}</span><span class="button">${esc(x.button_label || x.title)}</span></span>
    </a>`,
    )
    .join('')}
  </div>
</section>`,

  services(s) {
    const items = services.filter((x) => x.kind !== 'form');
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
        ${when(x.summary || x.highlight, `<span class="room-text"><span>${esc(x.summary)}</span>${when(x.highlight, `<strong>${esc(x.highlight)}</strong>`)}</span>`)}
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
      ${when(x.button_label, `<a class="button" href="${esc(href)}"${when(contactId && !x.button_link && x.form_choice, service ? ` data-pick="${service.id}"` : ` data-answer="${esc(x.form_choice)}"`)}>${esc(x.button_label)}</a>`)}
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

  work_with_us: (s) =>
    when(
      current.jobs,
      `
<section class="wrap" id="${s.id}">
  <div class="join">
    <div>${when(s.heading, `<h2>${esc(s.heading)}</h2>`)}${paragraphs(s.text)}</div>
    <a class="button" href="${current.jobs?.url}">${esc(s.button_label || 'Work with us')}</a>
  </div>
</section>`,
    ),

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
    const uploads = (s.uploads ?? []).filter((u) => u.label);
    const upload = (u, i) => {
      const types = u.kind === 'document' ? '.pdf,.doc,.docx,.jpg,.jpeg,.png' : '.pdf,.jpg,.jpeg,.png,.webp,.heic';
      return `<div class="field upload"><label for="upload-${i}">${esc(u.label)}${u.required ? '' : ' (optional)'}</label>
            <div><input id="upload-${i}" name="${esc(u.label)}" type="file" accept="${types}"${u.required ? ' required' : ''} aria-describedby="uploads-note uploads-error"><button type="button" class="remove" aria-label="Remove ${esc(u.label)}" hidden>Remove</button></div></div>`;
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
      <form name="${current.form}" class="enquiry-form" method="POST"${when(uploads.length, ' enctype="multipart/form-data"')} action="/thanks.html" data-netlify="true" netlify-honeypot="company-website">
        <input type="hidden" name="form-name" value="${current.form}">
        <input type="hidden" name="subject" value="${esc(s.email_subject || 'New website enquiry')}">
        <input type="hidden" name="services">
        <p hidden><label>Leave this empty <input name="company-website" tabindex="-1" autocomplete="off"></label></p>
        <div class="field"><label for="name">Name</label><input id="name" name="name" autocomplete="name" required aria-describedby="name-error"><p class="error" id="name-error" hidden></p></div>
        <div class="pair">
          <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="(215) 555-0123" required aria-describedby="phone-error" pattern="[0-9+().\\-\\s]{10,20}" title="A 10-digit US phone number"><p class="error" id="phone-error" hidden></p></div>
          <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" placeholder="name@example.com" required aria-describedby="email-error" pattern="[^\\s@]+@[^\\s@]+\\.[A-Za-z]{2,}" title="An email address such as name@example.com"><p class="error" id="email-error" hidden></p></div>
        </div>
        <fieldset aria-describedby="services-error">
          <legend>${esc(s.services_label || 'Services required')}</legend>
          <div class="choices">${services.map((x) => `<label><input type="checkbox" name="services[]" value="${esc(x.name)}" data-for="${x.id}"><span>${esc(x.name)}</span></label>`).join('')}</div>
          <p class="error" id="services-error" hidden>${esc(s.services_error || 'Choose at least one service.')}</p>
        </fieldset>
        ${when(
          s.message_label,
          `<div class="field"><label for="message">${esc(s.message_label)} (optional)</label><textarea id="message" name="message" rows="5" maxlength="${limit}" aria-describedby="message-count"></textarea><p class="count" id="message-count">Up to ${limit} characters</p></div>`,
        )}
        ${(s.extra_questions ?? []).map(extra).join('')}
        ${when(
          uploads.length,
          `<div class="uploads">${uploads.map(upload).join('')}
          <p class="count" id="uploads-note">PDF, Word or photos, one file per box, up to 7 MB altogether. Large photos are made smaller for you.</p>
          <p class="error" id="uploads-error" role="alert" hidden></p></div>`,
        )}
        <button class="button" type="submit">${esc(s.button_label || 'Send enquiry')}</button>
        <p class="error" id="form-error" role="alert" hidden>Your details were not sent. Check your connection and try again${settings.phone ? `, or call ${esc(settings.phone)}` : ''}.</p>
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

const dialogs = () => services
  .filter((x) => x.kind !== 'form' && sections.some((s) => s.type === 'services'))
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
  bg: hex(c.background, '#FDFEFE'),
  top: hex(c.background_top, '#DBE8F1'),
  middle: hex(c.background_middle, '#E2ECE1'),
  bottom: hex(c.background_bottom, '#F3EADC'),
  ink: hex(c.text, '#20272B'),
  tape: hex(c.tape, '#76AEE8'),
  button: hex(c.button, '#174E96'),
};
const theme = `:root{--bg:${colours.bg};--page-top:${colours.top};--page-middle:${colours.middle};--page-bottom:${colours.bottom};--ink:${colours.ink};--tape:${colours.tape};--on-tape:${readableOn(colours.tape)};--button:${colours.button};--on-button:${readableOn(colours.button)}}`;
const shareImage = settings.seo?.share_image || allServices.find((s) => s.photo)?.photo;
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

const page = ({ title, body, home, brand = name }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${
  home
    ? `<meta name="description" content="${esc(current.seo_description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(current.seo_description)}">
<meta property="og:type" content="website">
${when(shareImage, `<meta property="og:image" content="${esc(absolute(shareImage ?? ''))}">`)}
<script type="application/ld+json">${JSON.stringify(business).replace(/</g, '\\u003c')}</script>`
    : '<meta name="robots" content="noindex">'
}
<meta name="theme-color" content="${colours.top}">
<link rel="icon" href="${esc(settings.logo || '/favicon.svg')}">
<link rel="preload" href="/fonts/schibsted-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${theme}</style>
<link rel="stylesheet" href="/style.css">
</head>
<body${when(home && current === pages.home, ' class="home"')}>
<a class="skip" href="#main">Skip to content</a>
${when(settings.announcement, `<p class="announcement">${esc(settings.announcement)}</p>`)}
<header class="site-header"><div class="wrap header-row">
  <a class="brand" href="/">${when(settings.logo, `<img src="${esc(settings.logo)}" alt="${settings.show_name === false ? esc(brand) : ''}">`)}${when(!settings.logo || settings.show_name !== false, `<span>${esc(brand)}</span>`)}</a>
  ${when(
    current.parent && home,
    `<nav aria-label="Main">${[pages.improvement, pages.interior].map((p) => `<a href="${p.url}">${esc(p.menu_name)}</a>`).join('')}</nav>`,
  )}
  ${when(
    home && current !== pages.home && !current.parent,
    `<nav aria-label="Main">${menu.map((s) => `<a href="#${s.id}">${esc(s.menu_label)}</a>`).join('')}${when(current.jobs, `<a class="jobs-link" href="${current.jobs?.url}">${esc(current.jobs?.menu_name)}</a>`)}${[pages.improvement, pages.interior]
      .filter((p) => p !== current)
      .map((p) => `<a class="switch" href="${p.url}">${esc(p.menu_name).replace(/^Home /, '<span>Home </span>')}</a>`)
      .join('')}</nav>`,
  )}
  <div class="header-actions">
    ${when(settings.phone, `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`)}
    ${when(home && contactId && settings.header_button, `<a class="button small" href="#${contactId}">${esc(current.parent ? 'Apply' : settings.header_button)}</a>`)}
  </div>
</div></header>
<main id="main">${body}</main>
<footer class="wrap site-footer">
  <p>&copy; ${new Date().getFullYear()} ${esc(brand)}${when(settings.registration, `<br>Pennsylvania Home Improvement Contractor registration: ${esc(settings.registration)}`)}</p>
  ${when(
    settings.phone || settings.email,
    `<p class="footer-contact">${when(settings.phone, `<a href="${esc(telHref(settings.phone))}">${esc(settings.phone)}</a>`)}${when(settings.email, `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>`)}</p>`,
  )}
  ${when(
    home && !current.parent,
    `<p class="footer-contact">${(current.jobs ? [current] : current === pages.home ? [pages.improvement, pages.interior] : [])
      .filter((p) => p.jobs)
      .map((p) => `<a href="${p.jobs.url}">${esc(p.jobs.menu_name)}${current === pages.home ? `: ${esc(p.menu_name).toLowerCase()}` : ''}</a>`)
      .join('')}</p>`,
  )}
  ${when(social.length, `<ul>${social.map((x) => `<li><a href="${esc(link(x.url))}" rel="noopener">${esc(x.name)}</a></li>`).join('')}</ul>`)}
</footer>
${home && current !== pages.home ? `${dialogs()}<dialog class="photo-dialog" aria-label="Photo"><img alt=""><button class="close" type="button" data-close aria-label="Close">&times;</button></dialog><script src="/script.js" defer></script>` : ''}
</body>
</html>`;

/* ---------- write the site ---------- */

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
cpSync('static', 'dist', { recursive: true });

for (const key of Object.keys(pages)) {
  openPage(key);
  const body = sections
    .map((s) => {
      if (render[s.type]) return render[s.type](s);
      console.warn(`Skipped a section with an unknown type: ${s.type}`);
      return '';
    })
    .join('');
  mkdirSync(`dist${current.url}`, { recursive: true });
  writeFileSync(`dist${current.url}index.html`, page({ title: current.seo_title || name, body, home: true, brand: current.brand_name || name }));
  console.log(`Built ${current.url} with ${sections.length} sections, ${services.length} services and ${photos.length} photos.`);
}

if (babyShop.visible !== false) {
  buildBaby({ shop: babyShop, catalogue: read('baby-products'), settings, esc, when, paragraphs, img, slug, telHref, absolute });
}

openPage('home');
const contact = pages.improvement.sections.find((s) => s.type === 'contact');
writeFileSync(
  'dist/thanks.html',
  page({
    title: `Enquiry sent | ${name}`,
    body: `<section class="wrap hero"><h1>${esc(contact?.success_heading || 'Enquiry sent')}</h1><div class="hero-side">${paragraphs(contact?.success_text)}<a class="button" href="/">Back to the website</a></div></section>`,
  }),
);

writeFileSync(
  'dist/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="${colours.button}"/><text x="16" y="23" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="20" fill="${readableOn(colours.button)}">${esc([...name][0] ?? '')}</text></svg>`,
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
