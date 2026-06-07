import http from "node:http";
import { randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT || 8765);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";

const clients = new Map();
const pendingResults = new Map();

const tools = [
  {
    name: "list_tabs",
    description: "List browser tabs.",
    input_schema: { type: "object", properties: {} }
  },
  {
    name: "active_tab",
    description: "Return the active browser tab.",
    input_schema: { type: "object", properties: {} }
  },
  {
    name: "open_tab",
    description: "Open a new browser tab.",
    input_schema: {
      type: "object",
      properties: { url: { type: "string" } },
      required: ["url"]
    }
  },
  {
    name: "switch_tab",
    description: "Switch to a browser tab.",
    input_schema: {
      type: "object",
      properties: { tabId: { type: "number" } },
      required: ["tabId"]
    }
  },
  {
    name: "close_tab",
    description: "Close a browser tab.",
    input_schema: {
      type: "object",
      properties: { tabId: { type: "number" } },
      required: ["tabId"]
    }
  },
  {
    name: "read_page",
    description: "Read visible text from the active tab.",
    input_schema: { type: "object", properties: {} }
  },
  {
    name: "click_text",
    description: "Click an element that contains visible text.",
    input_schema: {
      type: "object",
      properties: { text: { type: "string" }, confirm: { type: "boolean" } },
      required: ["text"]
    }
  },
  {
    name: "click_selector",
    description: "Click an element by CSS selector.",
    input_schema: {
      type: "object",
      properties: { selector: { type: "string" }, confirm: { type: "boolean" } },
      required: ["selector"]
    }
  },
  {
    name: "type_selector",
    description: "Type into a field by CSS selector.",
    input_schema: {
      type: "object",
      properties: {
        selector: { type: "string" },
        text: { type: "string" },
        confirm: { type: "boolean" }
      },
      required: ["selector", "text"]
    }
  },
  {
    name: "scroll_page",
    description: "Scroll the active tab.",
    input_schema: {
      type: "object",
      properties: { x: { type: "number" }, y: { type: "number" } }
    }
  }
];

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getClient(clientId) {
  if (!clientId) return [...clients.values()].at(-1);
  return clients.get(clientId);
}

function enqueueToolCall(clientId, tool, args = {}) {
  const client = getClient(clientId);
  if (!client) throw new Error("No browser extension is connected.");

  const job = { id: randomUUID(), tool, args, createdAt: Date.now() };
  client.jobs.push(job);
  return job;
}

function waitForResult(jobId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (pendingResults.has(jobId)) {
        clearInterval(timer);
        const result = pendingResults.get(jobId);
        pendingResults.delete(jobId);
        resolve(result);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timed out waiting for browser result: ${jobId}`));
      }
    }, 100);
  });
}

export async function callBrowserTool({ clientId, tool, args }) {
  const job = enqueueToolCall(clientId, tool, args);
  return waitForResult(job.id);
}

async function runAgent(command, clientId) {
  if (!OPENAI_API_KEY) {
    return {
      message: "OPENAI_API_KEY is not set. You can still use direct tools, but agent planning is disabled.",
      actions: []
    };
  }

  const activePage = await callBrowserTool({ clientId, tool: "read_page", args: {} }).catch(() => null);
  const activeTab = await callBrowserTool({ clientId, tool: "active_tab", args: {} }).catch(() => null);

  const system = [
    "You are a careful browser agent controller.",
    "Return JSON only with shape {\"message\":\"...\",\"actions\":[{\"tool\":\"...\",\"args\":{...}}]}.",
    "Use only available browser tools.",
    "Never include passwords, payment details, OTP codes, or private credentials.",
    "For sensitive clicks or typing, set args.confirm to false so the browser requires user confirmation.",
    "Prefer reading the page before acting when unsure."
  ].join(" ");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "authorization": `Bearer ${OPENAI_API_KEY}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      input: [
        { role: "system", content: system },
        {
          role: "user",
          content: JSON.stringify({
            command,
            available_tools: tools.map(({ name, description, input_schema }) => ({ name, description, input_schema })),
            active_tab: activeTab,
            visible_page_excerpt: activePage?.result?.text?.slice(0, 8000) || ""
          })
        }
      ],
      text: { format: { type: "json_object" } }
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI request failed: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  const text = data.output_text || data.output?.flatMap((item) => item.content || []).map((part) => part.text || "").join("");
  const plan = JSON.parse(text || "{\"message\":\"No plan returned.\",\"actions\":[]}");

  const results = [];
  for (const action of plan.actions || []) {
    results.push({
      action,
      result: await callBrowserTool({ clientId, tool: action.tool, args: action.args || {} })
    });
  }

  return { ...plan, results };
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") return json(res, 200, { ok: true });

    const url = new URL(req.url || "/", `http://${req.headers.host}`);

    if (req.method === "GET" && url.pathname === "/health") {
      return json(res, 200, {
        ok: true,
        connectedClients: clients.size,
        openaiEnabled: Boolean(OPENAI_API_KEY),
        tools: tools.map((tool) => tool.name)
      });
    }

    if (req.method === "GET" && url.pathname === "/api/tools") {
      return json(res, 200, { tools });
    }

    if (req.method === "POST" && url.pathname === "/api/register") {
      const body = await readJson(req);
      const clientId = body.clientId || randomUUID();
      clients.set(clientId, {
        id: clientId,
        name: body.name || "Chrome Extension",
        jobs: [],
        updatedAt: Date.now()
      });
      return json(res, 200, { ok: true, clientId });
    }

    if (req.method === "GET" && url.pathname === "/api/jobs") {
      const clientId = url.searchParams.get("clientId");
      const client = clients.get(clientId);
      if (!client) return json(res, 404, { error: "Unknown client." });
      client.updatedAt = Date.now();
      const jobs = client.jobs.splice(0, 10);
      return json(res, 200, { jobs });
    }

    if (req.method === "POST" && url.pathname === "/api/results") {
      const body = await readJson(req);
      pendingResults.set(body.jobId, body);
      return json(res, 200, { ok: true });
    }

    if (req.method === "POST" && url.pathname === "/api/tool") {
      const body = await readJson(req);
      const result = await callBrowserTool({ clientId: body.clientId, tool: body.tool, args: body.args || {} });
      return json(res, 200, result);
    }

    if (req.method === "POST" && url.pathname === "/api/agent") {
      const body = await readJson(req);
      const result = await runAgent(body.command || "", body.clientId);
      return json(res, 200, result);
    }

    return json(res, 404, { error: "Not found." });
  } catch (error) {
    return json(res, 500, { error: error.message || String(error) });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Browser Agent MCP server running at http://127.0.0.1:${PORT}`);
});
