// background.js - Service Worker for the extension

// Extension installed
chrome.runtime.onInstalled.addListener(() => {
  console.log('X to Obsidian extension installed');
});

// Handle extension icon click when popup is not available
chrome.action.onClicked.addListener((tab) => {
  // This won't be called when popup is defined, but kept for reference
  console.log('Extension clicked on tab:', tab.url);
});
