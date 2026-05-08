// BrowserAgent v3 - background.js
const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

async function callGemini(userPrompt, systemPrompt) {
  const data = await chrome.storage.local.get('apiKey');
  const apiKey = data.apiKey;
  if (!apiKey) return { error: 'no_key' };

  let res;
  try {
    res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { maxOutputTokens: 8192, temperature: 0.1 }
      })
    });
  } catch (e) {
    return { error: 'network', message: e.message };
  }

  const json = await res.json();
  if (!res.ok) return { error: 'api', message: json.error?.message || `HTTP ${res.status}` };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return { error: 'empty_response' };
  return { text };
}

function extractJSON(raw) {
  let s = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  try { return JSON.parse(s); } catch {}
  const start = s.indexOf('{');
  if (start !== -1) {
    s = s.slice(start);
    try { return JSON.parse(s); } catch {}
    // Repair truncated JSON
    let inStr = false, escape = false;
    let opens = [];
    let fixed = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      fixed += c;
      if (escape) { escape = false; continue; }
      if (c === '\\' && inStr) { escape = true; continue; }
      if (c === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (c === '{') opens.push('}');
      else if (c === '[') opens.push(']');
      else if (c === '}' || c === ']') opens.pop();
    }
    if (inStr) fixed += '"';
    fixed += opens.reverse().join('');
    try { return JSON.parse(fixed); } catch {}
  }
  return null;
}

// ── Organize Bookmarks ──────────────────────────────────────────────────────
async function organizeBookmarks() {
  const tree = await chrome.bookmarks.getTree();
  const flat = [];

  function walk(nodes) {
    for (const n of nodes) {
      if (n.url && (n.url.startsWith('http://') || n.url.startsWith('https://'))) {
        flat.push({ title: (n.title || n.url).slice(0, 60), url: n.url });
      }
      if (n.children) walk(n.children);
    }
  }
  walk(tree);
  if (flat.length === 0) return { status: 'no_bookmarks' };

  const seen = new Set();
  const unique = flat.filter(b => {
    if (seen.has(b.url)) return false;
    seen.add(b.url); return true;
  });

  // Send only titles+index, get back {index: category}
  const BATCH = 40;
  const categoryMap = {};

  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = unique.slice(i, i + BATCH);
    const lines = batch.map((b, j) => `${i + j}:${b.title}`).join('\n');

    const r = await callGemini(
      lines,
      `Categorize each numbered bookmark title into ONE category.
Return ONLY a JSON object like {"0":"Gaming","1":"Social Media"}
Use ONLY these categories: Gaming, Social Media, Crypto & Finance, Programming & Dev, AI & Tech, Networking & Systems, Entertainment, News, Shopping, Tools & Utilities, Education, Design, Work, Other
No markdown. No explanation. Just the JSON.`
    );

    if (r.error) return { status: r.error, message: r.message };
    const parsed = extractJSON(r.text);
    if (!parsed) return { status: 'parse_error', message: 'AI returned invalid response. Please try again.' };
    Object.assign(categoryMap, parsed);
  }

  const groups = {};
  unique.forEach((b, i) => {
    const cat = categoryMap[String(i)] || 'Other';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(b);
  });

  const sortedCats = Object.keys(groups).sort();
  for (const cat of sortedCats) groups[cat].sort((a, b) => a.title.localeCompare(b.title));

  const existing = await chrome.bookmarks.search({ title: '🤖 BrowserAgent' });
  for (const f of existing) { try { await chrome.bookmarks.removeTree(f.id); } catch {} }

  const root = await chrome.bookmarks.create({ title: '🤖 BrowserAgent' });
  let total = 0;
  for (const cat of sortedCats) {
    const folder = await chrome.bookmarks.create({ parentId: root.id, title: cat });
    for (const b of groups[cat]) {
      await chrome.bookmarks.create({ parentId: folder.id, title: b.title, url: b.url });
      total++;
    }
  }

  return { status: 'done', categories: sortedCats.length, total };
}

// ── Group Tabs ──────────────────────────────────────────────────────────────
async function groupTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const real = tabs.filter(t => t.url && t.url.startsWith('http'));
  if (real.length < 2) return { status: 'too_few' };

  const lines = real.map(t => `${t.id}:${(t.title || '').slice(0, 60)}`).join('\n');
  const r = await callGemini(
    lines,
    `Group these browser tabs by topic. Return ONLY valid JSON:
{"groups":[{"name":"Group Name","color":"blue","tabIds":[123,456]}]}
Colors: blue, red, yellow, green, pink, purple, cyan, orange, grey.
Use exact integer tab IDs. Make 2-5 groups. No markdown, just JSON.`
  );

  if (r.error) return { status: r.error, message: r.message };
  const parsed = extractJSON(r.text);
  if (!parsed) return { status: 'parse_error', message: 'Could not parse AI response.' };

  let count = 0;
  for (const g of (parsed.groups || [])) {
    const ids = (g.tabIds || []).map(Number).filter(id => real.find(t => t.id === id));
    if (!ids.length) continue;
    try {
      const gid = await chrome.tabs.group({ tabIds: ids });
      await chrome.tabGroups.update(gid, { title: g.name || 'Group', color: g.color || 'blue' });
      count++;
    } catch {}
  }
  return { status: 'done', groups: count };
}

// ── Analyze History ─────────────────────────────────────────────────────────
async function analyzeHistory() {
  const week = 1000 * 60 * 60 * 24 * 7;
  const items = await chrome.history.search({ text: '', maxResults: 300, startTime: Date.now() - week });
  const counts = {};
  for (const item of items) {
    try {
      const domain = new URL(item.url).hostname.replace('www.', '');
      counts[domain] = (counts[domain] || 0) + (item.visitCount || 1);
    } catch {}
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const topStr = top.map(([d, c]) => `${d}: ${c} visits`).join('\n');

  const r = await callGemini(
    topStr,
    `You are a friendly productivity coach. In 3-4 short sentences analyze these browsing habits, note any concerns, give 2 tips. Plain text only, no markdown.`
  );

  if (r.error) return { status: r.error, message: r.message };
  return { status: 'done', insight: r.text, topSites: top.slice(0, 8) };
}

// ── Message Listener ────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handlers = { organizeBookmarks, groupTabs, analyzeHistory };
  if (handlers[msg.action]) {
    handlers[msg.action]()
      .then(sendResponse)
      .catch(e => sendResponse({ status: 'error', message: e.message }));
    return true;
  }
});

chrome.alarms.create('daily', { periodInMinutes: 1440 });
chrome.alarms.onAlarm.addListener(async alarm => {
  if (alarm.name !== 'daily') return;
  const d = await chrome.storage.local.get('autoOrganize');
  if (!d.autoOrganize) return;
  const r = await organizeBookmarks();
  if (r.status === 'done') {
    chrome.notifications.create({
      type: 'basic', iconUrl: 'icons/icon48.png',
      title: 'BrowserAgent', message: `Organized ${r.total} bookmarks into ${r.categories} folders!`
    });
  }
});
