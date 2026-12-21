Chart.defaults.color = '#f0f0f5';
Chart.defaults.borderColor = '#44445a';

const patchSelect = document.getElementById('patch');
const rankSelect = document.getElementById('rank');
const regionSelect = document.getElementById('region');

let icons = {};
let chart = null;

function fillSelect(select, values) {
  select.innerHTML = '';
  values.forEach((value) => {
    select.innerHTML += `<option value="${value}">${value}</option>`;
  });
}

async function loadFilters() {
  const filters = await getJSON('/api/filters');
  fillSelect(patchSelect, filters.patches);
  fillSelect(rankSelect, filters.ranks);
  fillSelect(regionSelect, filters.regions);
}

async function loadIcons() {
  try {
    const iconData = await getJSON('/api/ddragon/items');
    icons = iconData.icons;
  } catch (err) {
    icons = {};
  }
}

function showTable(rows) {
  const body = document.getElementById('statsBody');
  body.innerHTML = '';

  rows.forEach((row) => {
    const tr = document.createElement('tr');
    tr.className = 'clickable';
    tr.innerHTML = `
      <td>
        <div class="aug">
          ${iconHtml(row.augment_name, findIcon(icons, row.augment_name))}
          <span>${row.augment_name}</span>
        </div>
      </td>
      <td class="num">${Number(row.avg_place).toFixed(2)}</td>
      <td class="num ${deltaClass(row.delta)}">${formatDelta(row.delta)}</td>
    `;
    tr.addEventListener('click', () => showDetail(tr, row));
    body.appendChild(tr);
  });
}

function showDetail(tr, row) {
  document.querySelectorAll('#statsBody tr').forEach((other) => other.classList.remove('selected'));
  tr.classList.add('selected');

  let word = 'worse';
  if (Number(row.delta) <= 0) {
    word = 'better';
  }

  document.getElementById('detail').innerHTML = `
    <strong>${row.augment_name}</strong>: average placement ${Number(row.avg_place).toFixed(2)},
    ${Math.abs(Number(row.delta)).toFixed(2)} places ${word} than the 4.50 average.
    Picked in ${Number(row.pick_rate).toFixed(1)}% of games (${row.sample_size} games sampled).
  `;
}

function showChart(rows) {
  const labels = [];
  const values = [];
  const colors = [];

  rows.forEach((row) => {
    labels.push(row.augment_name);
    values.push(Number(row.delta));
    if (Number(row.delta) <= 0) {
      colors.push('#3ddc97');
    } else {
      colors.push('#ff6378');
    }
  });

  document.getElementById('chartBox').style.height = rows.length * 34 + 70 + 'px';

  if (chart) {
    chart.destroy();
  }

  chart = new Chart(document.getElementById('deltaChart'), {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{ data: values, backgroundColor: colors }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          min: -1,
          max: 1,
          title: { display: true, text: 'Delta (Δ) vs. 4.50 average placement' },
        },
      },
      plugins: {
        legend: { display: false },
      },
    },
  });
}

async function loadStats() {
  const params = new URLSearchParams({
    patch: patchSelect.value,
    rank: rankSelect.value,
    region: regionSelect.value,
  });

  try {
    const rows = await getJSON('/api/stats?' + params);
    showTable(rows);
    showChart(rows);

    let games = 0;
    if (rows.length > 0) {
      games = rows[0].sample_size;
    }
    document.getElementById('sampleSize').textContent = `Sample Size: ${games} games`;
    document.getElementById('detail').textContent = 'Select an item to see its details.';
  } catch (err) {
    document.getElementById('statsBody').innerHTML = '';
    document.getElementById('detail').textContent = 'Could not load the stats: ' + err.message;
  }
}

async function saveView() {
  const status = document.getElementById('saveStatus');

  try {
    await getJSON('/api/snapshot', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        patch: patchSelect.value,
        rank: rankSelect.value,
        region: regionSelect.value,
        note: document.getElementById('note').value,
      }),
    });

    document.getElementById('note').value = '';
    status.className = 'status ok';
    status.textContent = 'View saved.';
    loadSnapshots();
  } catch (err) {
    status.className = 'status error';
    status.textContent = 'Could not save: ' + err.message;
  }
}

async function loadSnapshots() {
  const list = document.getElementById('savedList');

  try {
    const views = await getJSON('/api/snapshots');
    list.innerHTML = '';

    if (views.length === 0) {
      list.innerHTML = '<li class="muted">No saved views yet.</li>';
      return;
    }

    views.forEach((view) => {
      const when = new Date(view.created_at).toLocaleString();

      const title = document.createElement('strong');
      title.textContent = `Patch ${view.patch}, ${view.rank}, ${view.region}`;

      const info = document.createElement('div');
      info.className = 'muted small';
      if (view.note) {
        info.textContent = `${view.note} (${when})`;
      } else {
        info.textContent = when;
      }

      const li = document.createElement('li');
      li.appendChild(title);
      li.appendChild(info);
      list.appendChild(li);
    });
  } catch (err) {
    list.innerHTML = '<li class="muted">Could not load the saved views.</li>';
  }
}

async function loadLadder() {
  const body = document.getElementById('ladderBody');
  const status = document.getElementById('ladderStatus');

  let platform = 'na1';
  if (regionSelect.value === 'EUW') {
    platform = 'euw1';
  }

  status.className = 'status';
  status.textContent = 'Loading...';
  body.innerHTML = '';

  try {
    const ladder = await getJSON('/api/riot/ladder?platform=' + platform);
    status.textContent = `Top 10 of the ${ladder.tier} ladder (${regionSelect.value}), live from Riot.`;

    ladder.entries.forEach((entry) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="num">#${entry.position}</td>
        <td class="num">${entry.leaguePoints} LP</td>
        <td class="num">${entry.wins}-${entry.losses}</td>
        <td class="num">${entry.winRate}%</td>
      `;
      body.appendChild(tr);
    });
  } catch (err) {
    status.className = 'status error';
    status.textContent = 'Live ladder unavailable: ' + err.message;
  }
}

async function start() {
  try {
    await loadFilters();
    await loadIcons();
    await loadStats();
  } catch (err) {
    document.getElementById('detail').textContent = 'Could not start: ' + err.message;
  }

  loadSnapshots();
  loadLadder();
}

patchSelect.addEventListener('change', loadStats);
rankSelect.addEventListener('change', loadStats);
regionSelect.addEventListener('change', () => {
  loadStats();
  loadLadder();
});
document.getElementById('saveButton').addEventListener('click', saveView);

window.addEventListener('load', start);
