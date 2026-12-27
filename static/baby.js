// Maayin Baby: product filters, the bag and the order form.
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const shop = JSON.parse($('#shop-data').textContent).products;
const money = (n) => `$${n.toFixed(2)}`;
const MOST = 20; // of one item

/* ---------- the bag, kept in this browser ---------- */
let bag = [];
try {
  bag = JSON.parse(localStorage.getItem('maayin-baby-bag')) || [];
} catch {
  /* storage is blocked: the bag lasts until the page closes */
}
// Forget anything that has been removed from the shop or sold out.
bag = Array.isArray(bag) ? bag.filter((l) => shop[l.id]?.stock && Number.isInteger(l.qty) && l.qty > 0 && Array.isArray(l.picks) && l.picks.length === shop[l.id].options.length) : [];
const save = () => {
  try {
    localStorage.setItem('maayin-baby-bag', JSON.stringify(bag));
  } catch {
    /* see above */
  }
  const n = bag.reduce((sum, l) => sum + l.qty, 0);
  $$('[data-bag-count]').forEach((e) => (e.textContent = n));
};
save();

let toastTimer;
function toast(text) {
  const t = $('[data-toast]');
  t.textContent = text;
  const link = document.createElement('a');
  link.href = '/baby/bag/';
  link.textContent = 'See bag';
  t.append(link);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 5000);
}

/* ---------- product page ---------- */
const add = $('[data-add]');
if (add) {
  add.noValidate = true;
  add.addEventListener('change', (e) => e.target.closest('fieldset')?.querySelector('.error').setAttribute('hidden', ''));
  add.addEventListener('submit', (e) => {
    e.preventDefault();
    const groups = $$('fieldset', add);
    const missing = groups.filter((g) => !$('input:checked', g));
    groups.forEach((g) => ($('.error', g).hidden = !missing.includes(g)));
    if (missing.length) return $('input', missing[0]).focus();
    const id = add.dataset.add;
    const picks = groups.map((g) => $('input:checked', g).value);
    const same = bag.find((l) => l.id === id && l.picks.join('|') === picks.join('|'));
    if (same) same.qty = Math.min(MOST, same.qty + 1);
    else bag.push({ id, picks, qty: 1 });
    save();
    toast('Added to your bag.');
  });
}

/* ---------- shop filters ---------- */
const cards = $('[data-cards]');
if (cards) {
  const all = $$('.card', cards);
  const search = $('[data-search]');
  const sort = $('[data-sort]');
  const buttons = $$('[data-show]');
  $('[data-filters]').hidden = false;
  let category = '';
  const draw = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((c) => (!category || c.dataset.category === category) && words.every((w) => c.dataset.text.includes(w)));
    const order = [...all];
    if (sort.value) order.sort((a, b) => (sort.value === 'low' ? 1 : -1) * (a.dataset.price - b.dataset.price));
    order.forEach((c) => {
      c.hidden = !shown.includes(c);
      cards.append(c);
    });
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.show === category));
    $('[data-count]').textContent = `${shown.length} ${shown.length === 1 ? 'product' : 'products'}`;
    $('[data-empty]').hidden = shown.length > 0;
  };
  const fromAddress = () => {
    const wanted = decodeURIComponent(location.hash.slice(1));
    category = buttons.some((b) => b.dataset.show === wanted) ? wanted : '';
    draw();
  };
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      category = b.dataset.show;
      history.replaceState(null, '', category ? `#${category}` : location.pathname);
      draw();
    }),
  );
  search.addEventListener('input', draw);
  sort.addEventListener('change', draw);
  addEventListener('hashchange', fromAddress);
  fromAddress();
}

/* ---------- bag page ---------- */
const lines = $('[data-lines]');
const total = () => bag.reduce((sum, l) => sum + Math.round(shop[l.id].price * 100) * l.qty, 0) / 100;
const picksText = (l) => l.picks.map((p, i) => `${shop[l.id].options[i]}: ${p}`).join(', ');
function drawBag() {
  $('[data-bag-empty]').hidden = bag.length > 0;
  $('[data-bag-full]').hidden = bag.length === 0;
  $('[data-subtotal]').textContent = money(total());
  lines.replaceChildren(
    ...bag.map((l, i) => {
      const p = shop[l.id];
      const li = document.createElement('li');
      li.innerHTML = '<div class="thumb"><img alt=""></div><div class="what"><a></a><span></span></div><div class="sum"></div><div class="qty"><button type="button" data-less>&minus;</button><output></output><button type="button" data-more>+</button><button type="button" class="drop">Remove</button></div>';
      if (p.photo) $('img', li).src = p.photo.includes('images.unsplash.com') ? `${p.photo}&w=240` : p.photo;
      $('.what a', li).textContent = p.name;
      $('.what a', li).href = p.url;
      $('.what span', li).textContent = picksText(l);
      $('.sum', li).textContent = money(p.price * l.qty);
      $('output', li).textContent = l.qty;
      const change = (by, focus) => {
        l.qty = Math.min(MOST, l.qty + by);
        if (l.qty < 1) bag.splice(i, 1);
        save();
        drawBag();
        (focus && lines.children[i] ? $(focus, lines.children[i]) : $('[data-bag-title]')).focus?.();
      };
      $('[data-less]', li).setAttribute('aria-label', `One less ${p.name}`);
      $('[data-more]', li).setAttribute('aria-label', `One more ${p.name}`);
      $('.drop', li).setAttribute('aria-label', `Remove ${p.name}`);
      $('[data-more]', li).disabled = l.qty >= MOST;
      $('[data-less]', li).addEventListener('click', () => change(-1, '[data-less]'));
      $('[data-more]', li).addEventListener('click', () => change(1, '[data-more]'));
      $('.drop', li).addEventListener('click', () => change(-l.qty, '.drop'));
      return li;
    }),
  );
}
if (lines) drawBag();

/* ---------- order form ---------- */
const form = $('form.order');
if (form) {
  const usDigits = (v) => {
    if (/[^\d+().\-\s]/.test(v)) return '';
    const d = v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^(\d)\1+$/.test(d) ? d : '';
  };
  const goodEmail = (v) => v.length <= 254 && /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i.test(v);
  const checks = {
    name: (v) => (v ? '' : 'Enter your name.'),
    phone: (v) => (usDigits(v) ? '' : 'Enter a 10-digit US phone number, such as (215) 555-0123.'),
    email: (v) => (goodEmail(v) ? '' : 'Enter an email address, such as name@example.com.'),
    address: (v) => (v ? '' : 'Enter your street address.'),
    city: (v) => (v ? '' : 'Enter your city.'),
    state: (v) => (/^[a-z .]{2,20}$/i.test(v) ? '' : 'Enter your state.'),
    zip: (v) => (/^\d{5}(-\d{4})?$/.test(v) ? '' : 'Enter a 5-digit ZIP code.'),
  };
  const check = (id) => {
    const input = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    input.value = input.value.trim();
    error.textContent = checks[id](input.value);
    error.hidden = !error.textContent;
    if (error.hidden) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
    if (id === 'phone' && error.hidden) input.value = usDigits(input.value).replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
    return error.hidden;
  };
  form.noValidate = true;
  Object.keys(checks).forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener('blur', () => input.value && check(id));
    // Clear the message while typing, so the button does not move under the pointer.
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid') && !checks[id](input.value.trim())) {
        input.removeAttribute('aria-invalid');
        document.getElementById(`${id}-error`).hidden = true;
      }
    });
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = Object.keys(checks).filter((id) => !check(id));
    if (wrong.length) {
      const first = document.getElementById(wrong[0]);
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center' });
      return;
    }
    const button = $('[type="submit"]', form);
    const failed = $('[data-form-error]');
    failed.hidden = true;
    button.disabled = true;
    const order = new FormData(form);
    order.set(
      'order',
      bag.map((l) => `${l.qty} x ${shop[l.id].name}${l.picks.length ? ` (${picksText(l)})` : ''}: ${money(shop[l.id].price * l.qty)}`).join('\n'),
    );
    order.set('subtotal', money(total()));
    try {
      const response = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(order).toString() });
      if (!response.ok) throw new Error(response.status);
      bag = [];
      save();
      $('[data-bag-title]').hidden = true;
      $('[data-bag-full]').hidden = true;
      const sent = $('[data-sent]');
      sent.hidden = false;
      sent.focus();
      scrollTo(0, 0);
    } catch {
      failed.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}
