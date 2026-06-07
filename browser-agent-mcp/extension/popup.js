const statusEl = document.querySelector("#status");
const outputEl = document.querySelector("#output");
const commandEl = document.querySelector("#command");
const urlEl = document.querySelector("#url");

document.querySelector("#connect").addEventListener("click", connect);
document.querySelector("#run").addEventListener("click", runAgent);
document.querySelector("#open").addEventListener("click", () => runTool("open_tab", { url: urlEl.value }));

for (const button of document.querySelectorAll("[data-tool]")) {
  button.addEventListener("click", () => {
    const tool = button.dataset.tool;
    const args = tool === "scroll_page" ? { y: 700 } : {};
    runTool(tool, args);
  });
}

connect();

async function connect() {
  statusEl.textContent = "Connecting...";
  statusEl.className = "";
  const response = await chrome.runtime.sendMessage({ type: "connect" });
  if (response?.ok) {
    statusEl.textContent = "Connected to local server";
    statusEl.className = "ok";
    return;
  }
  statusEl.textContent = response?.error || "Server offline";
  statusEl.className = "bad";
}

async function runAgent() {
  const command = commandEl.value.trim();
  if (!command) return writeOutput({ error: "Write a command first." });
  writeOutput({ working: true, command });
  const response = await chrome.runtime.sendMessage({ type: "agent", command });
  writeOutput(response);
}

async function runTool(tool, args) {
  try {
    const confirmedArgs = await maybeConfirm(tool, args);
    const response = await chrome.runtime.sendMessage({ type: "tool", tool, args: confirmedArgs });
    writeOutput(response);
  } catch (error) {
    writeOutput({ ok: false, error: error.message });
  }
}

async function maybeConfirm(tool, args) {
  const sensitive = JSON.stringify({ tool, args }).toLowerCase();
  const needsConfirm = ["password", "otp", "pay", "submit", "send", "login", "sign in", "register"].some((word) =>
    sensitive.includes(word)
  );
  if (!needsConfirm) return args;
  const ok = confirm("This looks sensitive. Do you want the browser agent to continue?");
  if (!ok) throw new Error("User cancelled sensitive action.");
  return { ...args, confirm: true };
}

function writeOutput(value) {
  outputEl.textContent = JSON.stringify(value, null, 2);
}
