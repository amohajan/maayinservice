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

  // Phone: a real US number has 10 digits, and neither the area code nor the
  // next three digits can start with 0 or 1. A leading +1 is fine.
  const usDigits = (value) => {
    if (/[^\d+().\-\s]/.test(value)) return '';
    const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) && !/^(\d)\1+$/.test(digits) ? digits : '';
  };
  const validEmail = (value) =>
    value.length <= 254 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i.test(value);
  const checks = {
    name: (v) => (v ? '' : 'Enter your name.'),
    phone: (v) => (!v ? 'Enter your phone number.' : usDigits(v) ? '' : 'Enter a valid 10-digit US phone number, such as (215) 555-0123.'),
    email: (v) => (!v ? 'Enter your email address.' : validEmail(v) ? '' : 'Enter a valid email address, such as name@example.com.'),
  };
  const check = (id) => {
    const input = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    input.value = input.value.trim();
    const message = checks[id](input.value);
    error.textContent = message;
    error.hidden = !message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    if (id === 'phone' && !message) input.value = usDigits(input.value).replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
    return !message;
  };
  form.noValidate = true; // the messages above replace the browser's own
  for (const id of Object.keys(checks)) {
    const input = document.getElementById(id);
    input.addEventListener('blur', () => input.value && check(id));
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid') && !checks[id](input.value.trim())) {
        input.removeAttribute('aria-invalid');
        document.getElementById(`${id}-error`).hidden = true;
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;
    const failed = Object.keys(checks).filter((id) => !check(id));
    if (failed.length) {
      const first = document.getElementById(failed[0]);
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'center' });
      return;
    }
    if (!form.reportValidity()) return;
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
