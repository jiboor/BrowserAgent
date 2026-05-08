// options.js - BrowserAgent v3

async function loadSettings() {
  const data = await chrome.storage.local.get(['apiKey', 'autoOrganize', 'showNotifs']);
  if (data.apiKey) {
    document.getElementById('apiKey').value = data.apiKey;
    showKeyStatus('✅ API key is saved', 'ok');
  }
  document.getElementById('autoOrg').checked = !!data.autoOrganize;
  document.getElementById('notifs').checked = data.showNotifs !== false;
}

function showKeyStatus(msg, type) {
  const el = document.getElementById('keyStatus');
  el.textContent = msg;
  el.className = 'key-status ' + type;
}

function showSaveMsg(msg, type) {
  const el = document.getElementById('saveMsg');
  el.textContent = msg;
  el.className = 'save-msg ' + type;
  setTimeout(() => { el.textContent = ''; el.className = 'save-msg'; }, 3000);
}

document.getElementById('saveBtn').addEventListener('click', async () => {
  const key = document.getElementById('apiKey').value.trim();
  const autoOrg = document.getElementById('autoOrg').checked;
  const notifs = document.getElementById('notifs').checked;

  if (!key) {
    showSaveMsg('❌ Please enter your Gemini API key first.', 'err');
    return;
  }

  // Save to storage.local
  await chrome.storage.local.set({
    apiKey: key,
    autoOrganize: autoOrg,
    showNotifs: notifs
  });

  // Verify it was actually saved
  const verify = await chrome.storage.local.get('apiKey');
  if (verify.apiKey === key) {
    showKeyStatus('✅ API key saved successfully', 'ok');
    showSaveMsg('✅ Settings saved! You can close this tab.', 'ok');
  } else {
    showSaveMsg('❌ Save failed — please try again.', 'err');
  }
});

// Load on page ready
document.addEventListener('DOMContentLoaded', loadSettings);
