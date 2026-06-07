const SERVER = "http://127.0.0.1:8765";
const SENSITIVE_WORDS = [
  "password",
  "passcode",
  "otp",
  "2fa",
  "credit card",
  "card number",
  "cvv",
  "pay",
  "purchase",
  "buy",
  "submit",
  "send",
  "login",
  "sign in",
  "register",
  "government",
  "bank",
  "medical",
  "legal"
];

let clientId = null;
let polling = false;

chrome.runtime.onInstalled.addListener(() => {
  connect().catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  connect().catch(() => {});
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "connect") {
    connect().then(sendResponse).catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message.type === "tool") {
    runTool(message.tool, message.args || {})
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message.type === "agent") {
    callAgent(message.command)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  return false;
});

async function connect() {
  const stored = await chrome.storage.local.get(["clientId"]);
  clientId = stored.clientId || crypto.randomUUID();
  await chrome.storage.local.set({ clientId });

  const response = await fetch(`${SERVER}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId, name: "Chrome Browser Agent" })
  });

  if (!response.ok) throw new Error("Local server is not reachable.");
  if (!polling) pollJobs();
  return { ok: true, clientId };
}

async function pollJobs() {
  polling = true;
  while (polling) {
    try {
      if (!clientId) await connect();
      const response = await fetch(`${SERVER}/api/jobs?clientId=${encodeURIComponent(clientId)}`);
      if (response.ok) {
        const { jobs } = await response.json();
        for (const job of jobs) await completeJob(job);
      }
    } catch (_error) {
      await sleep(1500);
    }
    await sleep(500);
  }
}

async function completeJob(job) {
  let payload;
  try {
    payload = {
      jobId: job.id,
      ok: true,
      result: await runTool(job.tool, job.args || {})
    };
  } catch (error) {
    payload = {
      jobId: job.id,
      ok: false,
      error: error.message || String(error)
    };
  }

  await fetch(`${SERVER}/api/results`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
}

async function callAgent(command) {
  await connect();
  const response = await fetch(`${SERVER}/api/agent`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId, command })
  });
  return response.json();
}

async function runTool(tool, args) {
  enforceSafety(tool, args);

  if (tool === "list_tabs") return listTabs();
  if (tool === "active_tab") return activeTab();
  if (tool === "open_tab") return openTab(args.url);
  if (tool === "switch_tab") return switchTab(args.tabId);
  if (tool === "close_tab") return closeTab(args.tabId);
  if (tool === "read_page") return readPage();
  if (tool === "click_text") return clickText(args.text);
  if (tool === "click_selector") return clickSelector(args.selector);
  if (tool === "type_selector") return typeSelector(args.selector, args.text);
  if (tool === "scroll_page") return scrollPage(args.x || 0, args.y || 600);

  throw new Error(`Unknown tool: ${tool}`);
}

function enforceSafety(tool, args) {
  const joined = JSON.stringify({ tool, args }).toLowerCase();
  const sensitive = SENSITIVE_WORDS.some((word) => joined.includes(word));
  if (sensitive && args.confirm !== true) {
    throw new Error("This action needs user confirmation before the browser will do it.");
  }
}

async function listTabs() {
  const tabs = await chrome.tabs.query({});
  return tabs.map(cleanTab);
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return cleanTab(tab);
}

async function openTab(url) {
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return cleanTab(await chrome.tabs.create({ url, active: true }));
}

async function switchTab(tabId) {
  const tab = await chrome.tabs.update(Number(tabId), { active: true });
  if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true });
  return cleanTab(tab);
}

async function closeTab(tabId) {
  await chrome.tabs.remove(Number(tabId));
  return { closed: Number(tabId) };
}

async function readPage() {
  const tab = await getExecutableTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      title: document.title,
      url: location.href,
      text: document.body?.innerText?.replace(/\n{3,}/g, "\n\n").slice(0, 20000) || ""
    })
  });
  return result.result;
}

async function clickText(text) {
  const tab = await getExecutableTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [text],
    func: (needle) => {
      const normalizedNeedle = needle.trim().toLowerCase();
      const candidates = [...document.querySelectorAll("button,a,input,[role='button'],label,summary")];
      const element = candidates.find((node) => {
        const value = node.innerText || node.value || node.getAttribute("aria-label") || "";
        return value.trim().toLowerCase().includes(normalizedNeedle);
      });
      if (!element) return { clicked: false, reason: "No matching visible text found." };
      element.scrollIntoView({ block: "center", inline: "center" });
      element.click();
      return { clicked: true, text: element.innerText || element.value || element.getAttribute("aria-label") || "" };
    }
  });
  return result.result;
}

async function clickSelector(selector) {
  const tab = await getExecutableTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [selector],
    func: (cssSelector) => {
      const element = document.querySelector(cssSelector);
      if (!element) return { clicked: false, reason: "Selector did not match anything." };
      element.scrollIntoView({ block: "center", inline: "center" });
      element.click();
      return { clicked: true, selector: cssSelector };
    }
  });
  return result.result;
}

async function typeSelector(selector, text) {
  const tab = await getExecutableTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [selector, text],
    func: (cssSelector, value) => {
      const element = document.querySelector(cssSelector);
      if (!element) return { typed: false, reason: "Selector did not match anything." };
      element.focus();
      element.value = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return { typed: true, selector: cssSelector };
    }
  });
  return result.result;
}

async function scrollPage(x, y) {
  const tab = await getExecutableTab();
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [x, y],
    func: (scrollX, scrollY) => {
      window.scrollBy(scrollX, scrollY);
      return { x: window.scrollX, y: window.scrollY };
    }
  });
  return result.result;
}

async function getExecutableTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab found.");
  if (/^(chrome|edge|brave|about):/i.test(tab.url || "")) {
    throw new Error("Browser system pages cannot be controlled by extensions.");
  }
  return tab;
}

function cleanTab(tab) {
  if (!tab) return null;
  return {
    id: tab.id,
    title: tab.title,
    url: tab.url,
    active: tab.active,
    windowId: tab.windowId
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
