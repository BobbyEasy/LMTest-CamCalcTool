const canvas = document.getElementById('topView');
const ctx = canvas.getContext('2d');
const lensList = document.getElementById('lensList');
const stats = document.getElementById('stats');

const palette = ['#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ec4899', '#14b8a6', '#6366f1'];

let state = { lenses: [] };

function deg2rad(deg) {
  return (deg * Math.PI) / 180;
}

function normalize(angle) {
  let a = angle % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  return a;
}

function buildDefaultLenses(count = 3) {
  const spacing = Number(document.getElementById('globalSpacing').value) || 1.2;
  const range = Number(document.getElementById('globalRange').value) || 60;
  const start = -((count - 1) * spacing) / 2;
  return Array.from({ length: count }).map((_, i) => ({
    id: crypto.randomUUID(),
    name: `Lens ${i + 1}`,
    x: Number((start + i * spacing).toFixed(2)),
    y: 0,
    yaw: i === 0 ? -28 : i === 1 ? 0 : 28,
    hfov: i === 1 ? 70 : 60,
    range,
    enabled: true,
    showArea: true,
    color: palette[i % palette.length],
  }));
}

function splitToIntervals(start, end) {
  const s = normalize(start);
  const e = normalize(end);
  if (s <= e) return [[s, e]];
  return [[-180, e], [s, 180]];
}

function intervalOverlap(intervalA, intervalB) {
  const left = Math.max(intervalA[0], intervalB[0]);
  const right = Math.min(intervalA[1], intervalB[1]);
  return right > left ? [left, right] : null;
}

function lensCoverage(lens) {
  const start = lens.yaw - lens.hfov / 2;
  const end = lens.yaw + lens.hfov / 2;
  return splitToIntervals(start, end);
}

function computePairwiseOverlaps(activeLenses) {
  const results = [];
  for (let i = 0; i < activeLenses.length; i += 1) {
    for (let j = i + 1; j < activeLenses.length; j += 1) {
      const a = activeLenses[i];
      const b = activeLenses[j];
      const ai = lensCoverage(a);
      const bi = lensCoverage(b);
      let overlapDeg = 0;
      ai.forEach((x) => {
        bi.forEach((y) => {
          const o = intervalOverlap(x, y);
          if (o) overlapDeg += o[1] - o[0];
        });
      });
      const overlapRange = overlapDeg > 0 ? Math.min(a.range, b.range) : 0;
      results.push({ a, b, overlapDeg, overlapRange });
    }
  }
  return results;
}

function computeGlobalCoverage(activeLenses) {
  const points = [];
  activeLenses.forEach((lens) => {
    lensCoverage(lens).forEach(([s, e]) => {
      points.push([s, 1]);
      points.push([e, -1]);
    });
  });
  points.sort((m, n) => (m[0] === n[0] ? n[1] - m[1] : m[0] - n[0]));

  let count = 0;
  let start = null;
  let total = 0;
  points.forEach(([angle, type]) => {
    const prev = count;
    count += type;
    if (prev === 0 && count > 0) start = angle;
    if (prev > 0 && count === 0 && start !== null) {
      total += angle - start;
      start = null;
    }
  });
  return Math.max(0, Math.min(360, total));
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const ox = canvas.width / 2;
  const oy = canvas.height * 0.72;
  const meterScale = 8;

  ctx.strokeStyle = '#c6d3e6';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(canvas.width, oy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ox, 0); ctx.lineTo(ox, canvas.height); ctx.stroke();

  const activeLenses = state.lenses.filter((l) => l.enabled);
  state.lenses.forEach((lens) => {
    const x = ox + lens.x * meterScale;
    const y = oy - lens.y * meterScale;

    if (lens.showArea && lens.enabled) {
      ctx.fillStyle = `${lens.color}44`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const start = deg2rad(-(lens.yaw + lens.hfov / 2) + 90);
      const end = deg2rad(-(lens.yaw - lens.hfov / 2) + 90);
      ctx.arc(x, y, lens.range * meterScale, start, end, false);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = lens.enabled ? lens.color : '#9ca3af';
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();

    const dx = Math.sin(deg2rad(lens.yaw)) * 20;
    const dy = -Math.cos(deg2rad(lens.yaw)) * 20;
    ctx.strokeStyle = lens.enabled ? lens.color : '#9ca3af';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  });

  const overlaps = computePairwiseOverlaps(activeLenses);
  const maxCoverage = computeGlobalCoverage(activeLenses);

  stats.innerHTML = `
    <div><strong>有效镜头数：</strong>${activeLenses.length}</div>
    <div><strong>最大覆盖角度范围（并集）：</strong>${maxCoverage.toFixed(2)}°</div>
    <div><strong>两两重叠：</strong>${overlaps.length ? '' : '无（需要至少 2 个启用镜头）'}</div>
    ${overlaps.map((o) => `
      <div>
        <span class="badge" style="background:${o.a.color}">${o.a.name}</span>
        <span class="badge" style="background:${o.b.color}">${o.b.name}</span>
        重叠角度 ${o.overlapDeg.toFixed(2)}°，重叠可视距离 ${o.overlapRange.toFixed(2)}m
      </div>
    `).join('')}
  `;
}

function bindFieldEvents(lens, key, rangeInput, numberInput) {
  const update = (value) => {
    lens[key] = Number(value);
    rangeInput.value = value;
    numberInput.value = value;
    draw();
  };

  rangeInput.addEventListener('input', (e) => update(e.target.value));
  numberInput.addEventListener('change', (e) => update(e.target.value));
}

function renderLensControls() {
  lensList.innerHTML = '';

  state.lenses.forEach((lens, index) => {
    const card = document.createElement('div');
    card.className = 'lens-card';
    card.style.borderLeftColor = lens.color;

    card.innerHTML = `
      <div class="lens-header">
        <strong>${lens.name}</strong>
        <label><input type="checkbox" ${lens.enabled ? 'checked' : ''} data-key="enabled" /> 启用</label>
        <label><input type="checkbox" ${lens.showArea ? 'checked' : ''} data-key="showArea" /> 显示可视区域</label>
      </div>

      <div class="field">
        <label>X(m)</label>
        <input type="range" min="-20" max="20" step="0.1" value="${lens.x}" data-field="x-range" />
        <input type="number" min="-20" max="20" step="0.01" value="${lens.x}" data-field="x-number" />
      </div>

      <div class="field">
        <label>Yaw</label>
        <input type="range" min="-180" max="180" step="0.1" value="${lens.yaw}" data-field="yaw-range" />
        <input type="number" min="-180" max="180" step="0.01" value="${lens.yaw}" data-field="yaw-number" />
      </div>

      <div class="field">
        <label>HFOV</label>
        <input type="range" min="1" max="180" step="0.1" value="${lens.hfov}" data-field="hfov-range" />
        <input type="number" min="1" max="180" step="0.01" value="${lens.hfov}" data-field="hfov-number" />
      </div>

      <div class="field">
        <label>Range</label>
        <input type="range" min="1" max="500" step="0.5" value="${lens.range}" data-field="range-range" />
        <input type="number" min="1" max="500" step="0.01" value="${lens.range}" data-field="range-number" />
      </div>

      <div class="field">
        <label>颜色</label>
        <input type="color" value="${lens.color}" data-field="color" />
        <span>#${index + 1}</span>
      </div>
    `;

    card.querySelectorAll('input[data-key]').forEach((input) => {
      input.addEventListener('change', (e) => {
        lens[e.target.dataset.key] = e.target.checked;
        draw();
      });
    });

    bindFieldEvents(
      lens,
      'x',
      card.querySelector('input[data-field="x-range"]'),
      card.querySelector('input[data-field="x-number"]')
    );
    bindFieldEvents(
      lens,
      'yaw',
      card.querySelector('input[data-field="yaw-range"]'),
      card.querySelector('input[data-field="yaw-number"]')
    );
    bindFieldEvents(
      lens,
      'hfov',
      card.querySelector('input[data-field="hfov-range"]'),
      card.querySelector('input[data-field="hfov-number"]')
    );
    bindFieldEvents(
      lens,
      'range',
      card.querySelector('input[data-field="range-range"]'),
      card.querySelector('input[data-field="range-number"]')
    );

    card.querySelector('input[data-field="color"]').addEventListener('input', (e) => {
      lens.color = e.target.value;
      card.style.borderLeftColor = lens.color;
      draw();
    });

    lensList.appendChild(card);
  });
}

function applyLensCount() {
  const count = Math.max(1, Math.min(12, Number(document.getElementById('lensCount').value) || 3));
  state.lenses = buildDefaultLenses(count);
  renderLensControls();
  draw();
}

document.getElementById('applyLensCount').addEventListener('click', applyLensCount);
document.getElementById('resetExample').addEventListener('click', () => {
  document.getElementById('lensCount').value = 3;
  state.lenses = buildDefaultLenses(3);
  renderLensControls();
  draw();
});

state.lenses = buildDefaultLenses(3);
renderLensControls();
draw();
