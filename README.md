# BrowserAgent AI

> Intelligent AI-powered Chrome extension for bookmark organization, tab grouping, and browsing workflow analysis using Google Gemini.

---

## Overview

BrowserAgent AI is a Chrome Extension built on **Manifest V3** that transforms a cluttered browser into an organized productivity workspace.

Instead of using rigid rule-based sorting, BrowserAgent AI sends bookmark titles, URLs, and tab metadata to **Google Gemini Generative AI** models, allowing the extension to understand semantic meaning and reorganize the user's browser context intelligently.

This means the extension can:

* classify bookmarks into meaningful folders,
* group open tabs by project/topic,
* analyze browsing behavior,
* generate productivity insights,
* reduce browser chaos with one-click AI actions.

BrowserAgent AI uses a hardened multi-model Gemini fallback architecture to ensure resilient AI communication even when one endpoint is unavailable.

---

# Core Features

## 1. AI Bookmark Organization

Scans all Chrome bookmarks and restructures them into semantic categories.

Example:

* Development Resources
* Gaming & Entertainment
* Shopping
* Learning
* Social Platforms

## 2. AI Tab Grouping

Reads all currently open tabs and groups them by context:

* Work
* Research
* Media
* Communication
* Miscellaneous

## 3. Browsing Session Analysis

Provides quick insight into the user’s active browsing behavior and digital productivity patterns.

## 4. Gemini AI Multi-Model Fallback

Automatically attempts:

* gemini-2.5-flash
* gemini-2.0-flash
* gemini-1.5-flash-latest

to guarantee model availability.

## 5. Persistent Settings & Diagnostics

Securely stores API keys and user preferences with transparent extension-side diagnostics.

---

# System Architecture Diagram

```text
┌─────────────────────┐
│   Chrome Popup UI   │
└─────────┬───────────┘
          │ user action
          ▼
┌─────────────────────┐
│ Background Worker   │
│ background.js       │
└─────────┬───────────┘
          │ collects data
          ▼
┌─────────────────────┐
│ Chrome APIs Layer   │
│ bookmarks/tabs      │
└─────────┬───────────┘
          │ structured prompt
          ▼
┌─────────────────────┐
│ Google Gemini API   │
│ semantic reasoning  │
└─────────┬───────────┘
          │ JSON result
          ▼
┌─────────────────────┐
│ JSON Sanitizer      │
│ + Parser Engine     │
└─────────┬───────────┘
          │ clean output
          ▼
┌─────────────────────┐
│ Chrome Rebuilder    │
│ folders/groups/ui   │
└─────────────────────┘
```

---

# Installation Guide (Step by Step)

## Step 1 — Clone Repository

```bash
git clone https://github.com/yourusername/browseragent-ai.git
cd browseragent-ai
```

---

## Step 2 — Open Chrome Extensions

In Chrome browser navigate to:

```text
chrome://extensions/
```

Enable:

* Developer Mode

(top-right corner)

---

## Step 3 — Load Unpacked Extension

Click:

```text
Load unpacked
```

Then select the cloned `browseragent-ai` project folder.

Chrome will now install BrowserAgent AI locally.

---

## Step 4 — Open Extension Settings

Click BrowserAgent AI icon → Settings.

You will see the Gemini configuration page.

Enter your Google Gemini API Key.

You can obtain one from Google AI Studio.

Save settings.

---

## Step 5 — Use BrowserAgent AI

Available actions:

* Organize Bookmarks
* Group Tabs
* Analyze Browsing

Each button triggers Gemini-powered browser intelligence.

---

# Visual Workflow Figures

## Figure A — User Interaction Flow

```text
User clicks AI action
        ↓
Popup sends message
        ↓
Background Worker receives task
        ↓
Chrome metadata collected
        ↓
Gemini API analyzes content
        ↓
JSON parsed and sanitized
        ↓
Browser reorganized automatically
```

---

## Figure B — Gemini Processing Logic

```text
Bookmarks/Tabs Titles + URLs
            ↓
Prompt Engineering Layer
            ↓
Google Gemini Semantic Classification
            ↓
Structured JSON Categories Returned
            ↓
Chrome API executes foldering/grouping
```

---

# Project Structure

```text
browseragent-ai/
│
├── manifest.json
├── popup.html
├── popup.js
├── options.html
├── options.js
├── background.js
├── icons/
└── README.md
```

---

# Technologies Used

* Chrome Manifest V3
* JavaScript
* Chrome Bookmarks API
* Chrome Tabs API
* Chrome Storage API
* Google Gemini Generative AI API
* Service Worker Messaging

---

# Why Gemini?

Traditional browser extensions sort content using hardcoded rules.

BrowserAgent AI instead uses **Google Gemini large language models** to understand:

* semantic topic relationships,
* intent behind URLs,
* contextual meaning of bookmarks,
* workflow relevance of tabs.

This allows far more human-like and accurate organization than static scripts.

---

# Current Development Status

* Gemini integration active
* Manifest V3 compliant
* parser hardening in progress
* Chrome Web Store deployment planned

---

# Future Roadmap

* Smart browsing memory
* AI duplicate bookmark detection
* Auto workspace restoration
* Productivity scoring dashboard
* Chrome Web Store public release

---

# License

MIT License

---

# Author

Developed as an AI productivity browser intelligence project.
