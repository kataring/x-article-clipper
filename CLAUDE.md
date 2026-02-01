# CLAUDE.md

This file provides context for AI assistants working on this project.

## Project Overview

X Article Clipper is a Chrome extension that extracts posts and articles from X (Twitter) and converts them to Obsidian-compatible Markdown format.

## Tech Stack

- Chrome Extension (Manifest V3)
- Vanilla JavaScript (no frameworks)
- Chrome APIs: `activeTab`, `clipboardWrite`, `scripting`

## File Structure

```
x-article-clipper/
├── manifest.json      # Extension manifest (permissions, icons, popup config)
├── popup.html         # Extension popup UI
├── popup.js           # Popup logic, content extraction, Obsidian integration
├── content.js         # Content script for X page extraction (currently unused)
├── background.js      # Service worker (minimal)
├── generate-icons.js  # Node script to generate PNG icons from SVG
└── icons/             # Extension icons (16, 48, 128 px)
```

## Key Features

1. **Post Extraction**: Extracts regular tweets from `/status/` pages
2. **Article Extraction**: Extracts long-form articles from `/article/` pages
3. **Thread Extraction**: Collects all tweets in a thread by scrolling the page
4. **Markdown Output**: Generates frontmatter with source, author, date, tags
5. **Obsidian Integration**: Opens content directly in Obsidian via `obsidian://new` URI

## Development Notes

- Main extraction logic is in `popup.js` (functions are injected via `chrome.scripting.executeScript`)
- `content.js` contains duplicate extraction code but is not actively used
- X page selectors use `data-testid` attributes (e.g., `tweet`, `tweetText`, `twitterArticleRichTextView`)
- Settings (vault name, folder path) are stored in `localStorage`

## Common Tasks

### Testing the Extension
1. Open `chrome://extensions`
2. Enable Developer mode
3. Click "Load unpacked" and select this directory
4. Navigate to an X post and click the extension icon

### Updating Icons
Run `node generate-icons.js` (requires canvas package)

## Code Patterns

- DOM queries use multiple fallback selectors for resilience
- Links are converted to Markdown format `[text](url)`
- Japanese text appears in UI strings and generated Markdown headers
