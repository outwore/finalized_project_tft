async function getJSON(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(body.message || 'Request failed');
  }
  return body;
}

function iconHtml(name, url) {
  if (url) {
    return `<img class="icon" src="${url}" alt="" width="34" height="34">`;
  }
  return `<span class="icon">${name.charAt(0)}</span>`;
}

function cleanName(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findIcon(icons, name) {
  for (const key in icons) {
    if (cleanName(key) === cleanName(name)) {
      return icons[key];
    }
  }
  return null;
}

function formatDelta(delta) {
  const number = Number(delta);
  if (number > 0) {
    return '+' + number.toFixed(2) + ' ▼';
  }
  return number.toFixed(2) + ' ▲';
}

function deltaClass(delta) {
  if (Number(delta) <= 0) {
    return 'delta-good';
  }
  return 'delta-bad';
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof tippy === 'function') {
    tippy('[data-tip]', {
      content: (element) => element.getAttribute('data-tip'),
      theme: 'tft',
      maxWidth: 280,
    });
  }
});
