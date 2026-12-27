// Service pop-ups, photo enlarging and the enquiry form.
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const form = document.querySelector('.enquiry-form');

$$('[data-open]').forEach((opener) => {
  opener.setAttribute('role', 'button');
  opener.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      e.preventDefault();
      opener.click();
    }
  });
  opener.addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById(opener.dataset.open)?.showModal();
  });
});

$$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$$('dialog').forEach((d) => d.addEventListener('click', (e) => e.target === d && d.close()));

// "Add to enquiry" ticks that service in the form, then goes to it.
$$('[data-pick]').forEach((a) =>
  a.addEventListener('click', (e) => {
    e.preventDefault();
    a.closest('dialog')?.close();
    const box = $$('[data-for]').find((x) => x.dataset.for === a.dataset.pick);
    if (box) box.checked = true;
    document.getElementById('services-error')?.setAttribute('hidden', '');
    document.querySelector(a.getAttribute('href')).scrollIntoView();
    document.getElementById('name')?.focus({ preventScroll: true });
  }),
);

// Consultation buttons choose the matching answer in the form.
$$('[data-answer]').forEach((a) =>
  a.addEventListener('click', () => {
    const option = $$('option', form ?? document).find((o) => o.text === a.dataset.answer);
    if (option) option.selected = true;
  }),
);

const viewer = document.querySelector('.photo-dialog');
$$('[data-photo]').forEach((b) =>
  b.addEventListener('click', () => {
    const small = b.querySelector('img');
    const big = viewer.querySelector('img');
    const url = new URL(b.dataset.photo, location.href);
    if (url.hostname === 'images.unsplash.com') url.searchParams.set('w', '1600');
    big.src = url.href;
    big.alt = small.alt;
    viewer.showModal();
  }),
);

if (form) {
  const servicesError = document.getElementById('services-error');
  const formError = document.getElementById('form-error');
  const boxes = $$('input[name="services[]"]', form);
  const button = form.querySelector('[type="submit"]');
  boxes.forEach((b) => b.addEventListener('change', () => (servicesError.hidden = true)));

  const message = document.getElementById('message');
  const count = document.getElementById('message-count');
  message?.addEventListener('input', () => {
    const left = message.maxLength - message.value.length;
    count.textContent = `${left} ${left === 1 ? 'character' : 'characters'} left`;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;
    if (boxes.length && !boxes.some((b) => b.checked)) {
      servicesError.hidden = false;
      boxes[0].focus();
      return;
    }
    button.disabled = true;
    // Send the ticked services as one readable line, such as "Kitchen, Painting".
    const data = new FormData(form);
    data.set('services', data.getAll('services[]').join(', '));
    data.delete('services[]');
    try {
      const response = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(data).toString(),
      });
      if (!response.ok) throw new Error(response.status);
      const sent = document.querySelector('.sent');
      form.hidden = true;
      sent.hidden = false;
      sent.focus();
    } catch {
      formError.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}
