# Browser Agent MCP

A local-first browser agent: a Chrome extension controls tabs and pages, while a small server exposes those browser actions to an agent or MCP client.

## What it can do

- List, open, switch, and close tabs
- Read visible page text from the active tab
- Click by CSS selector or visible text
- Type into fields by CSS selector
- Scroll pages
- Run a basic agent loop from the popup or HTTP API
- Expose browser tools through a minimal MCP stdio server
- Pause before sensitive actions such as password entry, payments, logins, and form submission

## Start the local server

From this folder:

```sh
npm start
```

The server listens on:

```text
http://127.0.0.1:8765
```

## Load the Chrome extension

1. Open Chrome.
2. Go to `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select this folder:

```text
/Users/alphaelectronics/Desktop/browser-agent-mcp/extension
```

Open the extension popup and press **Connect**. You should see the server status turn green.

## Optional: connect it to OpenAI

Set an API key before starting the server:

```sh
export OPENAI_API_KEY="your_key_here"
npm start
```

Then use the popup command box. Without an API key, the extension still works as a manual browser tool panel, and MCP clients can still call the tools directly.

## MCP usage

Run:

```sh
npm run mcp
```

This starts a minimal stdio MCP server. It bridges MCP tool calls to the running Chrome extension through the local server.

Available tools:

- `list_tabs`
- `active_tab`
- `open_tab`
- `switch_tab`
- `close_tab`
- `read_page`
- `click_text`
- `click_selector`
- `type_selector`
- `scroll_page`

## Safety model

The extension refuses sensitive actions unless they are explicitly confirmed. Sensitive examples include:

- entering passwords or OTP codes
- clicking submit/pay/login buttons
- submitting forms
- sending messages
- purchases, banking, legal, medical, or government workflows

This keeps the agent useful without letting it silently do irreversible things.
