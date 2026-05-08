// popup.js - BrowserAgent v3

async function init() {
  const data = await chrome.storage.local.get('apiKey');
  const hasKey = data.apiKey && data.apiKey.length > 5;
  const dot = document.getElementById('dot');
  dot.className = 'dot ' + (hasKey ? 'green' : 'red');
  document.getElementById('noKey').style.display = hasKey ? 'none' : 'block';
  document.getElementById('main').style.display = hasKey ? 'block' : 'none';
}

function openSettings() {
  chrome.runtime.openOptionsPage();
}

document.getElementById('btnSettings').addEventListener('click', openSettings);
document.getElementById('fSettings').addEventListener('click', openSettings);

function setBusy(btnId, arrId, busy, busyText) {
  const btn = document.getElementById(btnId);
  const arr = document.getElementById(arrId);
  btn.disabled = busy;
  if (busy) {
    arr.textContent = '↻';
    arr.classList.add('spinning');
  } else {
    arr.textContent = '›';
    arr.classList.remove('spinning');
  }
}

function showResult(elId, html, type) {
  const el = document.getElementById(elId);
  el.className = 'result show ' + type;
  el.innerHTML = html;
}

function showWorking(elId, msg) {
  const el = document.getElementById(elId);
  el.className = 'result show info';
  el.textContent = msg;
}

// ── Bookmarks ────────────────────────────────────────────────────────────────
document.getElementById('bBM').addEventListener('click', async () => {
  setBusy('bBM', 'arrBM', true);
  showWorking('rBM', '⏳ Asking Gemini to organize your bookmarks… this may take 10-20 seconds.');
  try {
    const r = await chrome.runtime.sendMessage({ action: 'organizeBookmarks' });
    if (r.status === 'done') {
      showResult('rBM', `✅ Done! Created <strong>${r.categories} folders</strong> with ${r.total} bookmarks.<br><small style="color:#668866">Look for "🤖 BrowserAgent" in your bookmarks bar.</small>`, 'ok');
    } else if (r.status === 'no_key') {
      showResult('rBM', '⚠️ No API key saved. Open Settings and save your Gemini key.', 'err');
    } else if (r.status === 'no_bookmarks') {
      showResult('rBM', '📭 No bookmarks found in your browser.', 'err');
    } else {
      showResult('rBM', `❌ ${r.message || r.status || 'Unknown error'}`, 'err');
    }
  } catch (e) {
    showResult('rBM', `❌ ${e.message}`, 'err');
  }
  setBusy('bBM', 'arrBM', false);
});

// ── Tabs ─────────────────────────────────────────────────────────────────────
document.getElementById('bTB').addEventListener('click', async () => {
  setBusy('bTB', 'arrTB', true);
  showWorking('rTB', '⏳ Grouping your tabs…');
  try {
    const r = await chrome.runtime.sendMessage({ action: 'groupTabs' });
    if (r.status === 'done') {
      showResult('rTB', `✅ Created <strong>${r.groups} tab groups</strong>!`, 'ok');
    } else if (r.status === 'too_few') {
      showResult('rTB', '📭 Open at least 2 http tabs to group.', 'err');
    } else if (r.status === 'no_key') {
      showResult('rTB', '⚠️ No API key. Open Settings.', 'err');
    } else {
      showResult('rTB', `❌ ${r.message || r.status}`, 'err');
    }
  } catch (e) {
    showResult('rTB', `❌ ${e.message}`, 'err');
  }
  setBusy('bTB', 'arrTB', false);
});

// ── History ───────────────────────────────────────────────────────────────────
document.getElementById('bHX').addEventListener('click', async () => {
  setBusy('bHX', 'arrHX', true);
  showWorking('rHX', '⏳ Analyzing your browsing history…');
  try {
    const r = await chrome.runtime.sendMessage({ action: 'analyzeHistory' });
    if (r.status === 'done') {
      const siteRows = (r.topSites || []).slice(0, 6)
        .map(([d, c]) => `<div class="site-row"><span class="site-n">${d}</span><span class="site-v">${c}×</span></div>`)
        .join('');
      showResult('rHX',
        `<div style="margin-bottom:8px;color:#b0b0d0">${r.insight}</div>` +
        `<div class="site-list">${siteRows}</div>`,
        'info'
      );
    } else if (r.status === 'no_key') {
      showResult('rHX', '⚠️ No API key. Open Settings.', 'err');
    } else {
      showResult('rHX', `❌ ${r.message || r.status}`, 'err');
    }
  } catch (e) {
    showResult('rHX', `❌ ${e.message}`, 'err');
  }
  setBusy('bHX', 'arrHX', false);
});

init();
