function showCards(container, rows, icons) {
  container.innerHTML = '';

  rows.forEach((row) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      ${iconHtml(row.augment_name, findIcon(icons, row.augment_name))}
      <div>
        <strong>${row.augment_name}</strong>
        <span class="${deltaClass(row.delta)}">${formatDelta(row.delta)}</span>
        <span class="muted small">avg place ${Number(row.avg_place).toFixed(2)}</span>
      </div>
    `;
    container.appendChild(card);
  });
}

async function loadHome() {
  const label = document.getElementById('patchLabel');

  try {
    const filters = await getJSON('/api/filters');

    if (filters.patches.length === 0) {
      label.textContent = 'No data yet.';
      return;
    }

    const patch = filters.patches[0];
    const rank = filters.ranks[0];
    let region = filters.regions[0];
    if (filters.regions.includes('NA')) {
      region = 'NA';
    }

    const params = new URLSearchParams({ patch: patch, rank: rank, region: region });
    const rows = await getJSON('/api/stats?' + params);

    let icons = {};
    try {
      const iconData = await getJSON('/api/ddragon/items');
      icons = iconData.icons;
    } catch (err) {
      icons = {};
    }

    label.textContent = `Patch ${patch} · ${rank} · ${region}`;
    showCards(document.getElementById('best'), rows.slice(0, 3), icons);
    showCards(document.getElementById('worst'), rows.slice(-3).reverse(), icons);
  } catch (err) {
    label.textContent = 'Could not load the items: ' + err.message;
  }
}

window.addEventListener('load', loadHome);
