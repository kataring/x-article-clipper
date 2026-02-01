# X Article Clipper

A Chrome extension that converts X (Twitter) long-form posts to Obsidian-ready Markdown with one click.

## Installation

1. Open `chrome://extensions` in Chrome
2. Enable "Developer mode" in the top right corner
3. Click "Load unpacked"
4. Select this directory (`x-article`)

## Usage

1. Open an X post page (`x.com/username/status/123456`)
2. Click the extension icon in the toolbar
3. Choose from two options:
   - **Copy to Clipboard**: Copy the Markdown to your clipboard
   - **Open in Obsidian**: Open directly as a new note in Obsidian

## Output Format

```markdown
---
source: https://x.com/user/status/123
author: "@username"
date: 2024-01-01
tags: [x, article]
---

# Post by Username

The post content goes here...

## Images

![Image 1](URL)

## Quotes

> Content of the quoted post
```

## File Structure

- `manifest.json` - Extension configuration
- `content.js` - Extracts content from X pages
- `popup.html/js` - User interface
- `background.js` - Service worker
- `icons/` - Extension icons
