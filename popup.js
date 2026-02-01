// popup.js - ポップアップUIのロジック

let currentMarkdown = '';
let currentData = null;

document.addEventListener('DOMContentLoaded', async () => {
  const previewContainer = document.getElementById('previewContainer');
  const previewContent = document.getElementById('previewContent');
  const copyBtn = document.getElementById('copyBtn');
  const obsidianBtn = document.getElementById('obsidianBtn');
  const metaContainer = document.getElementById('metaContainer');
  const metaAuthor = document.getElementById('metaAuthor');
  const metaDate = document.getElementById('metaDate');
  const settingsToggle = document.getElementById('settingsToggle');
  const settingsContent = document.getElementById('settingsContent');
  const settingsIcon = document.getElementById('settingsIcon');
  const vaultNameInput = document.getElementById('vaultName');
  const folderPathInput = document.getElementById('folderPath');

  // 設定を読み込み（デフォルト値あり）
  const savedVault = localStorage.getItem('obsidianVault') || '';
  const savedFolder = localStorage.getItem('obsidianFolder');
  vaultNameInput.value = savedVault;
  folderPathInput.value = savedFolder !== null ? savedFolder : 'Articles';

  // 設定の開閉
  settingsToggle.addEventListener('click', () => {
    const isOpen = settingsContent.style.display !== 'none';
    settingsContent.style.display = isOpen ? 'none' : 'block';
    settingsIcon.textContent = isOpen ? '▼' : '▲';
  });

  // 設定の保存
  vaultNameInput.addEventListener('change', () => {
    localStorage.setItem('obsidianVault', vaultNameInput.value);
  });
  folderPathInput.addEventListener('change', () => {
    localStorage.setItem('obsidianFolder', folderPathInput.value);
  });

  try {
    // 現在のタブを取得
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // X/Twitterのページかどうかを確認
    if (!tab.url || (!tab.url.includes('x.com') && !tab.url.includes('twitter.com'))) {
      showStatus('X (Twitter) のページで使用してください', 'error');
      return;
    }

    // ステータスページまたは記事ページかどうかを確認
    const isStatusPage = tab.url.includes('/status/');
    const isArticlePage = tab.url.includes('/article/');

    if (!isStatusPage && !isArticlePage) {
      showStatus('ポストまたは記事ページで使用してください', 'error');
      return;
    }

    showStatus('読み込み中...', 'info');

    // chrome.scripting.executeScriptで直接関数を実行
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractContent
    });

    if (!results || results.length === 0 || !results[0].result) {
      showStatus('コンテンツを取得できませんでした', 'error');
      return;
    }

    const response = results[0].result;

    if (response.data.error) {
      showStatus(response.data.error, 'error');
      // /status/ ページでエラーの場合、記事ページへのリンクを表示
      if (isStatusPage) {
        showArticleRedirect(tab.url.replace('/status/', '/article/'));
      }
      return;
    }

    currentMarkdown = response.markdown;
    currentData = response.data;

    // UIを更新
    let contentType;
    if (currentData.isThread) {
      contentType = 'スレッド';
    } else if (currentData.isArticle) {
      contentType = '記事';
    } else {
      contentType = 'ポスト';
    }
    showStatus(`${contentType}を取得しました`, 'success');
    previewContainer.style.display = 'block';
    previewContent.textContent = truncatePreview(currentMarkdown);
    metaContainer.style.display = 'block';

    // 記事の場合はタイトルを表示
    if (currentData.isArticle && currentData.title) {
      const metaTitleRow = document.getElementById('metaTitleRow');
      const metaTitle = document.getElementById('metaTitle');
      metaTitleRow.style.display = 'flex';
      metaTitle.textContent = currentData.title.substring(0, 30) + (currentData.title.length > 30 ? '...' : '');
    }

    metaAuthor.textContent = currentData.username;
    metaDate.textContent = currentData.date;

    copyBtn.disabled = false;
    obsidianBtn.disabled = false;

    // /status/ ページの場合、追加オプションを表示
    if (isStatusPage) {
      showArticleLink(tab.url.replace('/status/', '/article/'));
      showThreadLink(tab.id);
    }

  } catch (error) {
    console.error('Error:', error);
    showStatus('コンテンツの取得に失敗しました。', 'error');
  }

  // コピーボタン
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(currentMarkdown);
      showStatus('クリップボードにコピーしました！', 'success');
      copyBtn.textContent = 'コピー完了！';
      setTimeout(() => {
        copyBtn.textContent = 'クリップボードにコピー';
      }, 2000);
    } catch (error) {
      console.error('Copy error:', error);
      showStatus('コピーに失敗しました', 'error');
    }
  });

  // Obsidianボタン
  obsidianBtn.addEventListener('click', () => {
    // ファイル名を生成（記事の場合はタイトル、それ以外は投稿者名と日付）
    let filename;
    if (currentData.isArticle && currentData.title) {
      // タイトルをファイル名に使用（無効な文字を除去）
      const safeTitle = currentData.title.replace(/[\\/:*?"<>|]/g, '').substring(0, 50);
      filename = `${currentData.date}-${safeTitle}`;
    } else {
      filename = `${currentData.date}-${currentData.username.replace('@', '')}`;
    }

    // フォルダパスを取得
    const folder = folderPathInput.value.trim();
    const vault = vaultNameInput.value.trim();

    // フォルダパスがあればファイル名の前に追加
    const fullPath = folder ? `${folder}/${filename}` : filename;

    // Obsidian URIを構築
    const encodedContent = encodeURIComponent(currentMarkdown);
    const encodedPath = encodeURIComponent(fullPath);

    // fileパラメータでパスを指定
    let obsidianUri = `obsidian://new?file=${encodedPath}&content=${encodedContent}`;

    // Vault名が指定されていれば追加
    if (vault) {
      obsidianUri += `&vault=${encodeURIComponent(vault)}`;
    }

    window.open(obsidianUri, '_blank');
    showStatus('Obsidianで開いています...', 'info');
  });
});

// ページ内で実行される抽出関数（全てを含む）
function extractContent() {
  const url = window.location.href;

  const statusMatch = url.match(/x\.com\/([^/]+)\/status\/(\d+)/);
  const articleMatch = url.match(/x\.com\/([^/]+)\/article\/(\d+)/);

  const match = statusMatch || articleMatch;
  if (!match) {
    return { data: { error: 'ポストまたは記事ページではありません' }, markdown: '' };
  }

  const username = match[1];
  const postId = match[2];

  let data;
  if (articleMatch) {
    data = extractArticleContent(username, postId);
  } else {
    data = extractTweetContent(username, postId);
  }

  const markdown = generateMarkdown(data);
  return { data, markdown };


  // --- 内部関数 ---

  function extractArticleContent(username, postId) {
    const titleEl = document.querySelector('[data-testid="twitter-article-title"]') ||
                    document.querySelector('h1[data-testid="article-title"]') ||
                    document.querySelector('article h1') ||
                    document.querySelector('[data-testid="article"] h1');
    const title = titleEl ? titleEl.textContent.trim() : '';

    const displayNameEl = document.querySelector('[data-testid="User-Name"]') ||
                          document.querySelector('[data-testid="UserName"]');
    const displayName = displayNameEl ?
      displayNameEl.querySelector('span')?.textContent || username :
      username;

    const timeEl = document.querySelector('time');
    const datetime = timeEl ? timeEl.getAttribute('datetime') : new Date().toISOString();
    const formattedDate = datetime ? datetime.split('T')[0] : new Date().toISOString().split('T')[0];

    const articleBody = document.querySelector('[data-testid="twitterArticleRichTextView"]') ||
                        document.querySelector('[data-testid="article-body"]') ||
                        document.querySelector('[data-testid="article"]') ||
                        document.querySelector('article[role="article"]') ||
                        document.querySelector('article');

    let articleText = '';
    if (articleBody) {
      articleText = extractArticleFormattedText(articleBody);
    }

    const images = [];
    document.querySelectorAll('article img').forEach(img => {
      const src = img.src;
      if (src && !src.includes('profile_images') && !src.includes('emoji')) {
        images.push(src);
      }
    });

    return {
      url: `https://x.com/${username}/article/${postId}`,
      username: `@${username}`,
      displayName,
      date: formattedDate,
      title,
      text: articleText,
      images,
      isArticle: true
    };
  }

  function extractTweetContent(username, postId) {
    // 単一ツイートを取得
    const article = document.querySelector('article[data-testid="tweet"]');
    if (!article) {
      return { error: 'ポストが見つかりません' };
    }

    const displayNameEl = article.querySelector('[data-testid="User-Name"]');
    const displayName = displayNameEl ?
      displayNameEl.querySelector('span')?.textContent || username :
      username;

    const timeEl = article.querySelector('time');
    const datetime = timeEl ? timeEl.getAttribute('datetime') : new Date().toISOString();
    const formattedDate = datetime ? datetime.split('T')[0] : new Date().toISOString().split('T')[0];

    let tweetTextEl = article.querySelector('[data-testid="tweetText"]');
    let tweetText = '';
    let isLongPost = false;
    let title = '';

    if (!tweetTextEl) {
      tweetTextEl = article.querySelector('[data-testid="twitterArticleRichTextView"]');
      isLongPost = !!tweetTextEl;

      if (isLongPost) {
        const titleEl = article.querySelector('[data-testid="twitter-article-title"]');
        if (titleEl) {
          title = titleEl.textContent.trim();
        }
      }
    }

    if (tweetTextEl) {
      if (isLongPost) {
        tweetText = extractArticleFormattedText(tweetTextEl);
      } else {
        tweetText = extractFormattedText(tweetTextEl);
      }
    }

    const images = [];
    article.querySelectorAll('[data-testid="tweetPhoto"] img').forEach(img => {
      const src = img.src;
      if (src && !src.includes('profile_images')) {
        images.push(src);
      }
    });

    const quoteTweet = article.querySelector('[data-testid="quoteTweet"]');
    let quoteText = '';
    if (quoteTweet) {
      const quoteTextEl = quoteTweet.querySelector('[data-testid="tweetText"]');
      if (quoteTextEl) {
        quoteText = extractFormattedText(quoteTextEl);
      }
    }

    return {
      url: `https://x.com/${username}/status/${postId}`,
      username: `@${username}`,
      displayName,
      date: formattedDate,
      title: isLongPost ? title : '',
      text: tweetText,
      images,
      quoteText,
      isArticle: isLongPost,
      isThread: false
    };
  }

  function extractFormattedText(element) {
    let text = '';
    element.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      } else if (node.nodeName === 'A') {
        const href = node.getAttribute('href');
        const linkText = node.textContent;
        if (href && href.startsWith('http')) {
          text += `[${linkText}](${href})`;
        } else if (href && href.startsWith('/')) {
          text += `[${linkText}](https://x.com${href})`;
        } else {
          text += linkText;
        }
      } else if (node.nodeName === 'SPAN') {
        text += extractFormattedText(node);
      } else if (node.nodeName === 'IMG') {
        const alt = node.getAttribute('alt');
        if (alt) text += alt;
      } else if (node.nodeName === 'BR') {
        text += '\n';
      } else {
        text += node.textContent || '';
      }
    });
    return text;
  }

  function extractArticleFormattedText(element) {
    let text = '';

    function processNode(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
      }

      const tagName = node.nodeName.toUpperCase();

      if (/^H[1-6]$/.test(tagName)) {
        const level = parseInt(tagName[1]);
        return `\n${'#'.repeat(level)} ${node.textContent.trim()}\n\n`;
      }
      if (tagName === 'P') {
        let pText = '';
        node.childNodes.forEach(child => { pText += processNode(child); });
        return pText.trim() + '\n\n';
      }
      if (tagName === 'A') {
        const href = node.getAttribute('href');
        const linkText = node.textContent;
        if (href && href.startsWith('http')) return `[${linkText}](${href})`;
        if (href && href.startsWith('/')) return `[${linkText}](https://x.com${href})`;
        return linkText;
      }
      if (tagName === 'STRONG' || tagName === 'B') return `**${node.textContent}**`;
      if (tagName === 'EM' || tagName === 'I') return `*${node.textContent}*`;
      if (tagName === 'BLOCKQUOTE') return `\n> ${node.textContent.trim().replace(/\n/g, '\n> ')}\n\n`;
      if (tagName === 'UL' || tagName === 'OL') {
        let listText = '\n';
        let index = 1;
        node.querySelectorAll(':scope > li').forEach(li => {
          listText += (tagName === 'OL' ? `${index++}. ` : '- ') + li.textContent.trim() + '\n';
        });
        return listText + '\n';
      }
      if (tagName === 'IMG') {
        const alt = node.getAttribute('alt') || '画像';
        const src = node.getAttribute('src');
        if (src && !src.includes('emoji')) return `\n![${alt}](${src})\n`;
        return alt;
      }
      if (tagName === 'BR') return '\n';

      let childText = '';
      node.childNodes.forEach(child => { childText += processNode(child); });
      return childText;
    }

    element.childNodes.forEach(node => { text += processNode(node); });
    return text.replace(/\n{3,}/g, '\n\n').trim();
  }

  function generateMarkdown(data) {
    if (data.error) {
      return `エラー: ${data.error}`;
    }

    // スレッドの場合は「〇〇のスレッド」、記事の場合はタイトル、それ以外は「〇〇のポスト」
    let heading;
    if (data.isThread) {
      heading = `${data.displayName}のスレッド`;
    } else if (data.isArticle && data.title) {
      heading = data.title;
    } else {
      heading = `${data.displayName}のポスト`;
    }

    // タグ設定：スレッドの場合はthread、記事の場合はarticle
    const tags = data.isThread ? '[x, thread]' : '[x, article]';

    let markdown = `---
source: ${data.url}
author: "${data.username}"
date: ${data.date}
tags: ${tags}
---

# ${heading}

${data.text}
`;

    if (!data.isArticle && !data.isThread && data.images && data.images.length > 0) {
      markdown += '\n## 画像\n\n';
      data.images.forEach((img, index) => {
        markdown += `![画像${index + 1}](${img})\n`;
      });
    }

    // スレッドの場合も画像がある場合は追加
    if (data.isThread && data.images && data.images.length > 0) {
      markdown += '\n## 画像\n\n';
      data.images.forEach((img, index) => {
        markdown += `![画像${index + 1}](${img})\n`;
      });
    }

    if (data.quoteText) {
      markdown += '\n## 引用\n\n';
      markdown += `> ${data.quoteText.replace(/\n/g, '\n> ')}\n`;
    }

    return markdown;
  }
}

function showStatus(message, type) {
  const statusEl = document.getElementById('status');
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
}

function truncatePreview(text, maxLength = 500) {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength) + '...\n\n(以下省略)';
}

function showArticleRedirect(articleUrl) {
  const previewContainer = document.getElementById('previewContainer');
  const previewContent = document.getElementById('previewContent');

  previewContainer.style.display = 'block';
  previewContent.innerHTML = `
    <p style="margin: 0 0 12px 0; color: #8ecdf7;">
      長文記事の場合、記事ページを開いてください
    </p>
    <button id="openArticleBtn" style="
      background: #1d9bf0;
      color: white;
      border: none;
      border-radius: 20px;
      padding: 10px 16px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      width: 100%;
    ">記事ページを開く</button>
  `;

  document.getElementById('openArticleBtn').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.update(tab.id, { url: articleUrl });
    window.close();
  });
}

function showArticleLink(articleUrl) {
  const metaContainer = document.getElementById('metaContainer');

  const linkDiv = document.createElement('div');
  linkDiv.style.marginTop = '12px';
  linkDiv.innerHTML = `
    <button id="tryArticleBtn" style="
      background: transparent;
      color: #8ecdf7;
      border: 1px solid #38444d;
      border-radius: 16px;
      padding: 6px 12px;
      font-size: 12px;
      cursor: pointer;
      width: 100%;
    ">長文記事として取得する</button>
  `;
  metaContainer.appendChild(linkDiv);

  document.getElementById('tryArticleBtn').addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.update(tab.id, { url: articleUrl });
    window.close();
  });
}

function showThreadLink(tabId) {
  const metaContainer = document.getElementById('metaContainer');

  const linkDiv = document.createElement('div');
  linkDiv.id = 'threadLinkDiv';
  linkDiv.style.marginTop = '12px';
  linkDiv.innerHTML = `
    <button id="tryThreadBtn" style="
      background: transparent;
      color: #8ecdf7;
      border: 1px solid #38444d;
      border-radius: 16px;
      padding: 6px 12px;
      font-size: 12px;
      cursor: pointer;
      width: 100%;
    ">スレッドとして取得する</button>
  `;
  metaContainer.appendChild(linkDiv);

  document.getElementById('tryThreadBtn').addEventListener('click', async () => {
    const btn = document.getElementById('tryThreadBtn');
    btn.textContent = 'スレッドを読み込み中...';
    btn.disabled = true;

    try {
      // スレッド取得を実行
      const results = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: extractThreadContent
      });

      if (!results || results.length === 0 || !results[0].result) {
        showStatus('スレッドを取得できませんでした', 'error');
        btn.textContent = 'スレッドとして取得する';
        btn.disabled = false;
        return;
      }

      const response = results[0].result;

      if (response.data.error) {
        showStatus(response.data.error, 'error');
        btn.textContent = 'スレッドとして取得する';
        btn.disabled = false;
        return;
      }

      // グローバル変数を更新
      currentMarkdown = response.markdown;
      currentData = response.data;

      // UIを更新
      showStatus(`スレッドを取得しました (${response.data.tweetCount}件)`, 'success');
      document.getElementById('previewContent').textContent = truncatePreview(currentMarkdown);

      // スレッドボタンを削除
      linkDiv.remove();

    } catch (error) {
      console.error('Thread extraction error:', error);
      showStatus('スレッドの取得に失敗しました', 'error');
      btn.textContent = 'スレッドとして取得する';
      btn.disabled = false;
    }
  });
}

// スレッド抽出用関数（ページ内で実行される）
async function extractThreadContent() {
  const url = window.location.href;
  const statusMatch = url.match(/x\.com\/([^/]+)\/status\/(\d+)/);

  if (!statusMatch) {
    return { data: { error: 'ポストページではありません' }, markdown: '' };
  }

  const username = statusMatch[1];
  const postId = statusMatch[2];

  const collectedTweets = new Map();

  const collectVisibleTweets = () => {
    const allTweets = document.querySelectorAll('article[data-testid="tweet"]');

    Array.from(allTweets).forEach(article => {
      const userLinks = article.querySelectorAll('div[data-testid="User-Name"] a');
      let isAuthor = false;
      let statusId = null;

      for (const link of userLinks) {
        const href = link.getAttribute('href');
        if (href && href.toLowerCase() === '/' + username.toLowerCase()) {
          isAuthor = true;
        }
        const statusMatch = href && href.match(/\/status\/(\d+)/);
        if (statusMatch) {
          statusId = statusMatch[1];
        }
      }

      // statusIdが取得できない場合、time要素の親リンクから取得を試みる
      if (!statusId) {
        const timeLink = article.querySelector('time')?.closest('a');
        if (timeLink) {
          const href = timeLink.getAttribute('href');
          const match = href && href.match(/\/status\/(\d+)/);
          if (match) {
            statusId = match[1];
          }
        }
      }

      if (isAuthor && statusId && !collectedTweets.has(statusId)) {
        const textEl = article.querySelector('[data-testid="tweetText"]') ||
                       article.querySelector('[data-testid="twitterArticleRichTextView"]');
        const images = [];
        article.querySelectorAll('[data-testid="tweetPhoto"] img').forEach(img => {
          const src = img.src;
          if (src && !src.includes('profile_images')) {
            images.push(src);
          }
        });

        collectedTweets.set(statusId, {
          statusId,
          textEl: textEl ? textEl.cloneNode(true) : null,
          images
        });
      }
    });
  };

  // 最初に表示名と日付を取得
  const firstArticle = document.querySelector('article[data-testid="tweet"]');
  const displayNameEl = firstArticle?.querySelector('[data-testid="User-Name"]');
  const displayName = displayNameEl ?
    displayNameEl.querySelector('span')?.textContent || username :
    username;

  const timeEl = firstArticle?.querySelector('time');
  const datetime = timeEl ? timeEl.getAttribute('datetime') : new Date().toISOString();
  const formattedDate = datetime ? datetime.split('T')[0] : new Date().toISOString().split('T')[0];

  // 現在表示されているツイートを収集
  collectVisibleTweets();

  // スクロールしながら収集
  let lastScrollTop = -1;
  const maxScrollAttempts = 30;
  let scrollAttempts = 0;

  while (scrollAttempts < maxScrollAttempts) {
    const currentScrollTop = window.scrollY;
    if (currentScrollTop === lastScrollTop) {
      break;
    }
    lastScrollTop = currentScrollTop;

    window.scrollBy(0, 500);
    await new Promise(resolve => setTimeout(resolve, 300));

    collectVisibleTweets();
    scrollAttempts++;
  }

  // 最上部に戻る
  window.scrollTo(0, 0);
  await new Promise(resolve => setTimeout(resolve, 300));

  // ステータスIDでソート
  const sortedTweets = Array.from(collectedTweets.values())
    .sort((a, b) => a.statusId.localeCompare(b.statusId));

  if (sortedTweets.length === 0) {
    return { data: { error: 'スレッドが見つかりません' }, markdown: '' };
  }

  // テキストと画像を収集
  const tweetTexts = [];
  const images = [];

  sortedTweets.forEach(tweet => {
    if (tweet.textEl) {
      const text = extractText(tweet.textEl);
      if (text) {
        tweetTexts.push(text);
      }
    }
    images.push(...tweet.images);
  });

  const tweetText = tweetTexts.join('\n\n---\n\n');

  const data = {
    url: `https://x.com/${username}/status/${postId}`,
    username: `@${username}`,
    displayName,
    date: formattedDate,
    title: '',
    text: tweetText,
    images,
    quoteText: '',
    isArticle: false,
    isThread: true,
    tweetCount: sortedTweets.length
  };

  // マークダウン生成
  const tags = '[x, thread]';
  let markdown = `---
source: ${data.url}
author: "${data.username}"
date: ${data.date}
tags: ${tags}
---

# ${data.displayName}のスレッド

${data.text}
`;

  if (data.images && data.images.length > 0) {
    markdown += '\n## 画像\n\n';
    data.images.forEach((img, index) => {
      markdown += `![画像${index + 1}](${img})\n`;
    });
  }

  return { data, markdown };

  // テキスト抽出用のヘルパー関数
  function extractText(element) {
    let text = '';
    element.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      } else if (node.nodeName === 'A') {
        const href = node.getAttribute('href');
        const linkText = node.textContent;
        if (href && href.startsWith('http')) {
          text += `[${linkText}](${href})`;
        } else if (href && href.startsWith('/')) {
          text += `[${linkText}](https://x.com${href})`;
        } else {
          text += linkText;
        }
      } else if (node.nodeName === 'SPAN') {
        text += extractText(node);
      } else if (node.nodeName === 'IMG') {
        const alt = node.getAttribute('alt');
        if (alt) text += alt;
      } else if (node.nodeName === 'BR') {
        text += '\n';
      } else {
        text += node.textContent || '';
      }
    });
    return text;
  }
}
