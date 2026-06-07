const SERVER = process.env.BROWSER_AGENT_URL || "http://127.0.0.1:8765";

const tools = [
  { name: "list_tabs", description: "List browser tabs.", inputSchema: { type: "object", properties: {} } },
  { name: "active_tab", description: "Return the active browser tab.", inputSchema: { type: "object", properties: {} } },
  {
    name: "open_tab",
    description: "Open a new browser tab.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] }
  },
  {
    name: "switch_tab",
    description: "Switch to a browser tab.",
    inputSchema: { type: "object", properties: { tabId: { type: "number" } }, required: ["tabId"] }
  },
  {
    name: "close_tab",
    description: "Close a browser tab.",
    inputSchema: { type: "object", properties: { tabId: { type: "number" } }, required: ["tabId"] }
  },
  { name: "read_page", description: "Read visible text from the active tab.", inputSchema: { type: "object", properties: {} } },
  {
    name: "click_text",
    description: "Click an element that contains visible text.",
    inputSchema: { type: "object", properties: { text: { type: "string" }, confirm: { type: "boolean" } }, required: ["text"] }
  },
  {
    name: "click_selector",
    description: "Click an element by CSS selector.",
    inputSchema: { type: "object", properties: { selector: { type: "string" }, confirm: { type: "boolean" } }, required: ["selector"] }
  },
  {
    name: "type_selector",
    description: "Type into a field by CSS selector.",
    inputSchema: {
      type: "object",
      properties: { selector: { type: "string" }, text: { type: "string" }, confirm: { type: "boolean" } },
      required: ["selector", "text"]
    }
  },
  {
    name: "scroll_page",
    description: "Scroll the active tab.",
    inputSchema: { type: "object", properties: { x: { type: "number" }, y: { type: "number" } } }
  }
];

let buffer = "";

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handle(message) {
  const { id, method, params } = message;

  if (method === "initialize") {
    return send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "browser-agent-mcp", version: "0.1.0" }
      }
    });
  }

  if (method === "notifications/initialized") return;

  if (method === "tools/list") {
    return send({ jsonrpc: "2.0", id, result: { tools } });
  }

  if (method === "tools/call") {
    try {
      const response = await fetch(`${SERVER}/api/tool`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tool: params.name,
          args: params.arguments || {}
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Browser tool call failed.");
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        }
      });
    } catch (error) {
      return send({
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: error.message || String(error) }
      });
    }
  }

  send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method: ${method}` } });
}

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() || "";
  for (const line of lines) {
    if (!line.trim()) continue;
    handle(JSON.parse(line)).catch((error) => {
      send({ jsonrpc: "2.0", id: null, error: { code: -32000, message: error.message || String(error) } });
    });
  }
});
