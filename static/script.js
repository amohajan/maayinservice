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

  // Uploads: Netlify refuses anything over 8 MB in total, so photos are made
  // smaller in the browser and the total is checked before sending.
  const MAX_TOTAL = 7 * 1024 * 1024;
  const files = $$('input[type="file"]', form);
  const uploadsError = document.getElementById('uploads-error');
  const showUploadError = (text) => {
    uploadsError.textContent = text;
    uploadsError.hidden = !text;
  };
  const wrongType = (input) => {
    const file = input.files[0];
    return file && !input.accept.split(',').includes(`.${file.name.split('.').pop().toLowerCase()}`);
  };
  const typeError = (input) => `${input.files[0].name} cannot be used here. Choose one of these: ${input.accept.replaceAll('.', '').replaceAll(',', ', ')}.`;
  files.forEach((input) => {
    const remove = input.parentElement.querySelector('.remove');
    input.addEventListener('change', () => {
      remove.hidden = !input.files.length;
      showUploadError(wrongType(input) ? typeError(input) : '');
    });
    remove.addEventListener('click', () => {
      input.value = '';
      remove.hidden = true;
      showUploadError('');
      input.focus();
    });
  });
  async function smaller(file) {
    if (!/\.(jpe?g|png|webp|heic)$/i.test(file.name) || file.size < 900 * 1024) return file;
    try {
      const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, 2000 / Math.max(picture.width, picture.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      const ink = canvas.getContext('2d');
      ink.fillStyle = '#fff';
      ink.fillRect(0, 0, canvas.width, canvas.height);
      ink.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
    } catch {
      return file; // a photo this browser cannot open is sent as it is
    }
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
    const wrong = files.find(wrongType);
    if (wrong) {
      showUploadError(typeError(wrong));
      wrong.focus();
      return;
    }
    const buttonText = button.textContent;
    button.disabled = true;
    // Send the ticked services as one readable line, such as "Kitchen, Painting".
    const data = new FormData(form);
    data.set('services', data.getAll('services[]').join(', '));
    data.delete('services[]');
    try {
      let total = 0;
      for (const input of files) {
        if (!input.files.length) {
          data.delete(input.name);
          continue;
        }
        button.textContent = 'Sending your files…';
        const file = await smaller(input.files[0]);
        total += file.size;
        data.set(input.name, file, file.name);
      }
      if (total > MAX_TOTAL) {
        showUploadError(`Your files add up to ${(total / 1048576).toFixed(1)} MB. The limit is 7 MB, so remove one or choose smaller files.`);
        return;
      }
      const response = await fetch('/', {
        method: 'POST',
        // With files, the browser has to set the content type itself.
        ...(files.length
          ? { body: data }
          : { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data).toString() }),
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
      button.textContent = buttonText;
    }
  });
}
