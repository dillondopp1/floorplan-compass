(() => {
  'use strict';

  // ---------- State ----------
  const STORAGE_KEY = 'floorplan-compass-v1';

  let state = {
    unit: 'ft', // 'ft' or 'm'
    calOffset: 0, // degrees added to raw sensor heading
    snap: 45,
    rooms: [
      { name: 'Room 1', segments: [] } // segment: {heading, lengthM, openings:[{offsetM, widthM, type}]}
    ],
    activeRoom: 0
  };

  let rawHeading = null; // last raw heading from sensor, 0-360
  let rawBeta = null; // front-back tilt, degrees
  let rawGamma = null; // left-right tilt, degrees
  let manualMode = false;
  let pendingOpeningForSegment = null;

  // ---------- Persistence ----------
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.rooms) state = parsed;
      }
    } catch (e) {}
  }

  // ---------- Unit helpers ----------
  const M_PER_FT = 0.3048;

  function parseLength(str) {
    str = (str || '').trim();
    if (!str) return null;
    if (state.unit === 'ft') {
      // formats: 10'6"  10' 6"  10'  10  10.5
      const m = str.match(/^(\d+(?:\.\d+)?)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/);
      if (m) {
        const ft = parseFloat(m[1]);
        const inch = m[2] ? parseFloat(m[2]) : 0;
        return (ft + inch / 12) * M_PER_FT;
      }
      const num = parseFloat(str);
      if (isNaN(num)) return null;
      return num * M_PER_FT;
    } else {
      const num = parseFloat(str);
      if (isNaN(num)) return null;
      return num;
    }
  }

  function formatLength(meters) {
    if (state.unit === 'ft') {
      let totalInches = Math.round((meters / M_PER_FT) * 12);
      let ft = Math.floor(totalInches / 12);
      let inch = totalInches % 12;
      return `${ft}' ${inch}"`;
    } else {
      return `${meters.toFixed(2)} m`;
    }
  }

  function cardinal(deg) {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const idx = Math.round(deg / 22.5) % 16;
    return dirs[idx];
  }

  function snapHeading(deg) {
    if (!state.snap) return deg;
    const snapped = Math.round(deg / state.snap) * state.snap;
    return ((snapped % 360) + 360) % 360;
  }

  function currentHeading() {
    let h;
    if (manualMode) {
      h = parseFloat(el.manualHeading.value);
      if (isNaN(h)) h = 0;
    } else {
      h = rawHeading == null ? 0 : rawHeading;
      h = (h + state.calOffset + 360) % 360;
    }
    return snapHeading(h);
  }

  // ---------- Compass sensor ----------
  function computeCompassHeading(alpha, beta, gamma) {
    const aRad = alpha * (Math.PI / 180);
    const bRad = beta * (Math.PI / 180);
    const gRad = gamma * (Math.PI / 180);

    const cA = Math.cos(aRad), sA = Math.sin(aRad);
    const cB = Math.cos(bRad), sB = Math.sin(bRad);
    const cG = Math.cos(gRad), sG = Math.sin(gRad);

    const rA = -cA * sG - sA * sB * cG;
    const rB = -sA * sG + cA * sB * cG;

    let heading = Math.atan(rA / rB);
    if (rB < 0) heading += Math.PI;
    else if (rA < 0) heading += 2 * Math.PI;

    return heading * (180 / Math.PI);
  }

  function handleOrientation(event) {
    let heading = null;
    if (typeof event.webkitCompassHeading === 'number') {
      heading = event.webkitCompassHeading;
    } else if (event.alpha != null && event.beta != null && event.gamma != null) {
      heading = computeCompassHeading(event.alpha, event.beta, event.gamma);
    }
    if (event.beta != null) rawBeta = event.beta;
    if (event.gamma != null) rawGamma = event.gamma;
    if (heading != null && !isNaN(heading)) {
      rawHeading = heading;
      if (!manualMode) updateHeadingDisplay();
    }
  }

  function addOrientationListener() {
    if ('ondeviceorientationabsolute' in window) {
      window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    } else {
      window.addEventListener('deviceorientation', handleOrientation, true);
    }
  }

  function startCompass() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().then(resp => {
        if (resp === 'granted') {
          addOrientationListener();
          el.startCompassBtn.textContent = 'Compass Active';
        } else {
          alert('Compass permission denied. You can still use manual heading entry.');
        }
      }).catch(err => {
        alert('Could not start compass: ' + err.message);
      });
    } else {
      addOrientationListener();
      el.startCompassBtn.textContent = 'Compass Active';
    }
  }

  // ---------- Geometry ----------
  function computePoints(segments) {
    let x = 0, y = 0;
    const pts = [{ x, y }];
    for (const seg of segments) {
      const rad = seg.heading * (Math.PI / 180);
      x += seg.lengthM * Math.sin(rad);
      y -= seg.lengthM * Math.cos(rad); // north (0deg) = up = decreasing y
      pts.push({ x, y });
    }
    return pts;
  }

  function boundingBoxAll() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let any = false;
    state.rooms.forEach((room, i) => {
      const pts = computePoints(room.segments);
      const offsetX = room._offsetX || 0;
      pts.forEach(p => {
        any = true;
        minX = Math.min(minX, p.x + offsetX);
        maxX = Math.max(maxX, p.x + offsetX);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      });
    });
    if (!any) { minX = -1; maxX = 1; minY = -1; maxY = 1; }
    return { minX, minY, maxX, maxY };
  }

  // ---------- Canvas rendering ----------
  const canvas = document.getElementById('plan');
  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
  }

  function render() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    const bbox = boundingBoxAll();
    const spanX = Math.max(bbox.maxX - bbox.minX, 1);
    const spanY = Math.max(bbox.maxY - bbox.minY, 1);
    const pad = 40;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY, 200);
    const cx = w / 2, cy = h / 2;
    const midX = (bbox.minX + bbox.maxX) / 2;
    const midY = (bbox.minY + bbox.maxY) / 2;

    function toScreen(x, y) {
      return { sx: cx + (x - midX) * scale, sy: cy + (y - midY) * scale };
    }

    // north arrow
    ctx.save();
    ctx.strokeStyle = '#3a4656';
    ctx.fillStyle = '#5b6b80';
    ctx.font = '11px sans-serif';
    ctx.beginPath();
    ctx.moveTo(28, 36);
    ctx.lineTo(28, 12);
    ctx.moveTo(22, 18);
    ctx.lineTo(28, 12);
    ctx.lineTo(34, 18);
    ctx.stroke();
    ctx.fillText('N', 24, 48);
    ctx.restore();

    state.rooms.forEach((room, ri) => {
      const pts = computePoints(room.segments);
      const offsetX = room._offsetX || 0;
      const active = ri === state.activeRoom;

      ctx.strokeStyle = active ? '#4fa3ff' : '#5b6b80';
      ctx.lineWidth = active ? 3 : 2;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const s = toScreen(p.x + offsetX, p.y);
        if (i === 0) ctx.moveTo(s.sx, s.sy);
        else ctx.lineTo(s.sx, s.sy);
      });
      ctx.stroke();

      // openings
      room.segments.forEach((seg, si) => {
        if (!seg.openings || !seg.openings.length) return;
        const p0 = pts[si], p1 = pts[si + 1];
        seg.openings.forEach(op => {
          const t0 = op.offsetM / seg.lengthM;
          const t1 = (op.offsetM + op.widthM) / seg.lengthM;
          const a = { x: p0.x + (p1.x - p0.x) * t0 + offsetX, y: p0.y + (p1.y - p0.y) * t0 };
          const b = { x: p0.x + (p1.x - p0.x) * t1 + offsetX, y: p0.y + (p1.y - p0.y) * t1 };
          const sa = toScreen(a.x, a.y), sb = toScreen(b.x, b.y);
          ctx.strokeStyle = op.type === 'door' ? '#d97b3f' : '#4fa3ff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sa.sx, sa.sy);
          ctx.lineTo(sb.sx, sb.sy);
          ctx.stroke();
        });
      });

      // length labels
      ctx.fillStyle = '#8a96a6';
      ctx.font = '11px sans-serif';
      room.segments.forEach((seg, si) => {
        const p0 = pts[si], p1 = pts[si + 1];
        const mx = (p0.x + p1.x) / 2 + offsetX;
        const my = (p0.y + p1.y) / 2;
        const s = toScreen(mx, my);
        ctx.fillText(formatLength(seg.lengthM), s.sx + 4, s.sy - 4);
      });

      // start point
      if (pts.length) {
        const s0 = toScreen(pts[0].x + offsetX, pts[0].y);
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(s0.sx, s0.sy, 5, 0, Math.PI * 2);
        ctx.fill();

        const last = pts[pts.length - 1];
        const sl = toScreen(last.x + offsetX, last.y);
        ctx.fillStyle = active ? '#ff6b6b' : '#5b6b80';
        ctx.beginPath();
        ctx.arc(sl.sx, sl.sy, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function layoutRoomOffsets() {
    // simple left-to-right layout so multiple rooms don't overlap visually
    let cursor = 0;
    state.rooms.forEach(room => {
      const pts = computePoints(room.segments);
      let minX = 0, maxX = 0;
      pts.forEach(p => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); });
      room._offsetX = cursor - minX;
      cursor += (maxX - minX) + 3; // 3m gap
    });
  }

  // ---------- UI ----------
  const el = {};
  ['secureWarning', 'roomLabel', 'headingDeg', 'headingCard', 'needle', 'tiltStatus',
    'startCompassBtn', 'manualToggle', 'manualHeading', 'distanceInput', 'unitToggle',
    'addWallBtn', 'undoBtn', 'openingBtn', 'snapSelect', 'calInput', 'calSetBtn', 'calClearBtn',
    'calStatus', 'newRoomBtn', 'deleteRoomBtn', 'roomList', 'exportPngBtn', 'exportJsonBtn',
    'importJsonBtn', 'importFile', 'clearAllBtn', 'wallLog'
  ].forEach(id => { el[id] = document.getElementById(id); });

  function updateHeadingDisplay() {
    const h = currentHeading();
    el.headingDeg.textContent = Math.round(h) + '°';
    el.headingCard.textContent = cardinal(h);
    el.needle.style.transform = `translate(-50%, -100%) rotate(${h}deg)`;
    updateTiltStatus();
  }

  function updateTiltStatus() {
    if (manualMode || rawBeta == null || rawGamma == null) {
      el.tiltStatus.textContent = '';
      el.tiltStatus.className = 'tilt-status';
      return;
    }
    // Distance from "lying flat, screen up" (beta=0, gamma=0).
    const betaDelta = Math.min(Math.abs(rawBeta), Math.abs(180 - Math.abs(rawBeta)));
    const tilt = Math.sqrt(betaDelta * betaDelta + rawGamma * rawGamma);
    if (tilt < 15) {
      el.tiltStatus.textContent = 'Flat — stable reading';
      el.tiltStatus.className = 'tilt-status ok';
    } else {
      el.tiltStatus.textContent = `Tilted ~${Math.round(tilt)}° — lay it flatter`;
      el.tiltStatus.className = 'tilt-status warn';
    }
  }

  function activeRoom() { return state.rooms[state.activeRoom]; }

  function refreshAll() {
    layoutRoomOffsets();
    resizeOrRenderOnly();
    renderRoomList();
    renderWallLog();
    el.roomLabel.textContent = activeRoom().name;
    el.calStatus.textContent = state.calOffset
      ? `Offset: ${state.calOffset.toFixed(0)}°`
      : 'No calibration offset set.';
    el.unitToggle.textContent = state.unit === 'ft' ? 'ft/in' : 'meters';
    el.snapSelect.value = String(state.snap);
    save();
  }

  function resizeOrRenderOnly() { render(); }

  function renderRoomList() {
    el.roomList.innerHTML = '';
    state.rooms.forEach((room, i) => {
      const div = document.createElement('div');
      div.className = 'room-item' + (i === state.activeRoom ? ' active' : '');
      const label = document.createElement('span');
      label.textContent = `${room.name} (${room.segments.length} walls)`;
      const btn = document.createElement('button');
      btn.className = 'btn tiny';
      btn.textContent = 'Select';
      btn.onclick = () => { state.activeRoom = i; refreshAll(); };
      div.appendChild(label);
      div.appendChild(btn);
      el.roomList.appendChild(div);
    });
  }

  function renderWallLog() {
    el.wallLog.innerHTML = '';
    const room = activeRoom();
    room.segments.forEach((seg, i) => {
      const div = document.createElement('div');
      div.className = 'log-item';
      let text = `#${i + 1} · ${cardinal(seg.heading)} ${Math.round(seg.heading)}° · ${formatLength(seg.lengthM)}`;
      div.innerHTML = `<span>${text}</span>`;
      if (seg.openings && seg.openings.length) {
        const op = document.createElement('div');
        op.className = 'opening';
        op.textContent = seg.openings.map(o => `${o.type} @ ${formatLength(o.offsetM)} (${formatLength(o.widthM)} wide)`).join(', ');
        div.appendChild(op);
      }
      el.wallLog.appendChild(div);
    });
  }

  // ---------- Actions ----------
  function addWall() {
    const lengthM = parseLength(el.distanceInput.value);
    if (lengthM == null || lengthM <= 0) {
      alert('Enter a valid length, e.g. 10\'6" or 3.2m');
      return;
    }
    const heading = currentHeading();
    activeRoom().segments.push({ heading, lengthM, openings: [] });
    el.distanceInput.value = '';
    refreshAll();
  }

  function undoLast() {
    const room = activeRoom();
    if (!room.segments.length) return;
    room.segments.pop();
    refreshAll();
  }

  function openOpeningForm() {
    const room = activeRoom();
    if (!room.segments.length) {
      alert('Add a wall first, then mark a door/window on it.');
      return;
    }
    const lastIndex = room.segments.length - 1;
    const existing = document.getElementById('openingFormInline');
    if (existing) existing.remove();

    const form = document.createElement('div');
    form.className = 'opening-form';
    form.id = 'openingFormInline';
    form.innerHTML = `
      <div class="hint">Marking opening on wall #${lastIndex + 1} (${formatLength(room.segments[lastIndex].lengthM)} long)</div>
      <div class="row">
        <select id="opType"><option value="door">Door</option><option value="window">Window</option></select>
        <input type="text" id="opOffset" placeholder="offset from start">
        <input type="text" id="opWidth" placeholder="width">
      </div>
      <div class="row two">
        <button class="btn" id="opCancel">Cancel</button>
        <button class="btn primary" id="opSave">Save Opening</button>
      </div>
    `;
    el.openingBtn.insertAdjacentElement('afterend', form);

    document.getElementById('opCancel').onclick = () => form.remove();
    document.getElementById('opSave').onclick = () => {
      const offsetM = parseLength(document.getElementById('opOffset').value);
      const widthM = parseLength(document.getElementById('opWidth').value);
      const type = document.getElementById('opType').value;
      const seg = room.segments[lastIndex];
      if (offsetM == null || widthM == null || offsetM < 0 || widthM <= 0 || offsetM + widthM > seg.lengthM) {
        alert('Check offset/width — the opening must fit within the wall length.');
        return;
      }
      seg.openings.push({ offsetM, widthM, type });
      form.remove();
      refreshAll();
    };
  }

  function newRoom() {
    const name = prompt('Name for new room:', `Room ${state.rooms.length + 1}`);
    if (name === null) return;
    state.rooms.push({ name: name || `Room ${state.rooms.length + 1}`, segments: [] });
    state.activeRoom = state.rooms.length - 1;
    refreshAll();
  }

  function deleteRoom() {
    if (state.rooms.length <= 1) {
      if (!confirm('This is the only room. Clear its walls?')) return;
      state.rooms[0].segments = [];
      refreshAll();
      return;
    }
    if (!confirm(`Delete "${activeRoom().name}"?`)) return;
    state.rooms.splice(state.activeRoom, 1);
    state.activeRoom = 0;
    refreshAll();
  }

  function exportPng() {
    render();
    const link = document.createElement('a');
    link.download = 'floorplan.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = 'floorplan.json';
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.rooms) throw new Error('bad file');
        state = parsed;
        state.activeRoom = state.activeRoom || 0;
        refreshAll();
      } catch (e) {
        alert('Could not read that file as a floor plan JSON.');
      }
    };
    reader.readAsText(file);
  }

  function clearAll() {
    if (!confirm('Clear all rooms and start over?')) return;
    state = { unit: state.unit, calOffset: 0, snap: state.snap, rooms: [{ name: 'Room 1', segments: [] }], activeRoom: 0 };
    refreshAll();
  }

  // ---------- Wire up events ----------
  el.startCompassBtn.addEventListener('click', startCompass);

  el.manualToggle.addEventListener('change', () => {
    manualMode = el.manualToggle.checked;
    el.manualHeading.classList.toggle('hidden', !manualMode);
    if (manualMode) el.manualHeading.value = Math.round(currentHeading());
    updateHeadingDisplay();
  });
  el.manualHeading.addEventListener('input', updateHeadingDisplay);

  el.unitToggle.addEventListener('click', () => {
    state.unit = state.unit === 'ft' ? 'm' : 'ft';
    refreshAll();
  });

  el.addWallBtn.addEventListener('click', addWall);
  el.undoBtn.addEventListener('click', undoLast);
  el.openingBtn.addEventListener('click', openOpeningForm);

  el.snapSelect.addEventListener('change', () => {
    state.snap = parseInt(el.snapSelect.value, 10);
    updateHeadingDisplay();
    save();
  });

  el.calSetBtn.addEventListener('click', () => {
    const target = parseFloat(el.calInput.value);
    if (isNaN(target)) { alert('Enter the actual heading in degrees (0-359).'); return; }
    const raw = manualMode ? parseFloat(el.manualHeading.value) || 0 : (rawHeading || 0);
    state.calOffset = ((target - raw) % 360 + 360) % 360;
    updateHeadingDisplay();
    refreshAll();
  });
  el.calClearBtn.addEventListener('click', () => {
    state.calOffset = 0;
    updateHeadingDisplay();
    refreshAll();
  });
  document.querySelectorAll('.quick-cardinal [data-deg]').forEach(btn => {
    btn.addEventListener('click', () => { el.calInput.value = btn.dataset.deg; });
  });

  el.newRoomBtn.addEventListener('click', newRoom);
  el.deleteRoomBtn.addEventListener('click', deleteRoom);

  el.exportPngBtn.addEventListener('click', exportPng);
  el.exportJsonBtn.addEventListener('click', exportJson);
  el.importJsonBtn.addEventListener('click', () => el.importFile.click());
  el.importFile.addEventListener('change', e => {
    if (e.target.files[0]) importJson(e.target.files[0]);
    el.importFile.value = '';
  });
  el.clearAllBtn.addEventListener('click', clearAll);

  window.addEventListener('resize', resizeCanvas);

  // ---------- Init ----------
  load();
  if (!window.isSecureContext) el.secureWarning.classList.remove('hidden');
  updateHeadingDisplay();
  refreshAll();
  resizeCanvas();

  // live-refresh heading readout at ~10fps even without new events (manual mode edits, etc.)
  setInterval(updateHeadingDisplay, 150);
})();
