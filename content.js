// X (Twitter) ページからコンテンツを抽出するContent Script

function extractPostContent() {
  const url = window.location.href;

  // ステータスページまたは記事ページかどうかを確認
  const statusMatch = url.match(/x\.com\/([^/]+)\/status\/(\d+)/);
  const articleMatch = url.match(/x\.com\/([^/]+)\/article\/(\d+)/);

  const match = statusMatch || articleMatch;
  if (!match) {
    return { error: 'ポストまたは記事ページではありません' };
  }

  const username = match[1];
  const postId = match[2];

  // 記事ページの場合は記事として抽出
  if (articleMatch) {
    return extractArticleContent(username, postId);
  }

  // /status/ ページの場合は通常のツイートとして抽出
  return extractTweetContent(username, postId);
}

// 記事（Article / Long Posts）ページからコンテンツを抽出
function extractArticleContent(username, postId) {
  // 記事のタイトルを取得（複数のセレクターを試行）
  const titleEl = document.querySelector('[data-testid="twitter-article-title"]') ||
                  document.querySelector('h1[data-testid="article-title"]') ||
                  document.querySelector('article h1') ||
                  document.querySelector('[data-testid="article"] h1');
  const title = titleEl ? titleEl.textContent.trim() : '';

  // 投稿者の表示名を取得
  const displayNameEl = document.querySelector('[data-testid="User-Name"]') ||
                        document.querySelector('[data-testid="UserName"]');
  const displayName = displayNameEl ?
    displayNameEl.querySelector('span')?.textContent || username :
    username;

  // 投稿日時を取得
  const timeEl = document.querySelector('time');
  const datetime = timeEl ? timeEl.getAttribute('datetime') : new Date().toISOString();
  const formattedDate = datetime ? datetime.split('T')[0] : new Date().toISOString().split('T')[0];

  // 記事本文を取得（複数のセレクターを試行）
  // twitterArticleRichTextView が Long Posts / Articles 用のセレクター
  const articleBody = document.querySelector('[data-testid="twitterArticleRichTextView"]') ||
                      document.querySelector('[data-testid="article-body"]') ||
                      document.querySelector('[data-testid="article"]') ||
                      document.querySelector('article[role="article"]') ||
                      document.querySelector('article');

  let articleText = '';
  if (articleBody) {
    articleText = extractArticleFormattedText(articleBody);
  }

  // 画像URLを取得
  const images = [];
  const imageEls = document.querySelectorAll('article img');
  imageEls.forEach(img => {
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

// 通常のツイートからコンテンツを抽出
function extractTweetContent(username, postId) {
  // メインのポスト記事を取得
  const article = document.querySelector('article[data-testid="tweet"]');
  if (!article) {
    return { error: 'ポストが見つかりません' };
  }

  // 投稿者の表示名を取得
  const displayNameEl = article.querySelector('[data-testid="User-Name"]');
  const displayName = displayNameEl ?
    displayNameEl.querySelector('span')?.textContent || username :
    username;

  // 投稿日時を取得
  const timeEl = article.querySelector('time');
  const datetime = timeEl ? timeEl.getAttribute('datetime') : new Date().toISOString();
  const formattedDate = datetime ? datetime.split('T')[0] : new Date().toISOString().split('T')[0];

  // 本文テキストを取得
  let tweetTextEl = article.querySelector('[data-testid="tweetText"]');
  let tweetText = '';
  let isLongPost = false;
  let title = '';

  // Long Posts (Twitter Articles) の場合はtwitterArticleRichTextViewを使用
  if (!tweetTextEl) {
    tweetTextEl = article.querySelector('[data-testid="twitterArticleRichTextView"]');
    isLongPost = !!tweetTextEl;

    // Long Posts の場合はタイトルも取得
    if (isLongPost) {
      const titleEl = article.querySelector('[data-testid="twitter-article-title"]');
      if (titleEl) {
        title = titleEl.textContent.trim();
      }
    }
  }

  if (tweetTextEl) {
    // Long Posts の場合は記事用の抽出、通常は簡易抽出
    if (isLongPost) {
      tweetText = extractArticleFormattedText(tweetTextEl);
    } else {
      tweetText = extractFormattedText(tweetTextEl);
    }
  }

  // 画像URLを取得
  const images = [];
  const imageEls = article.querySelectorAll('[data-testid="tweetPhoto"] img');
  imageEls.forEach(img => {
    const src = img.src;
    if (src && !src.includes('profile_images')) {
      images.push(src);
    }
  });

  // 引用ツイートのテキストを取得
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
    isArticle: isLongPost
  };
}

function extractFormattedText(element) {
  let text = '';

  element.childNodes.forEach(node => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent;
    } else if (node.nodeName === 'A') {
      // リンクをマークダウン形式に変換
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
      // 絵文字の代替テキスト
      const alt = node.getAttribute('alt');
      if (alt) {
        text += alt;
      }
    } else if (node.nodeName === 'BR') {
      text += '\n';
    } else {
      text += node.textContent || '';
    }
  });

  return text;
}

// 記事本文からマークダウン形式のテキストを抽出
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

    // ヘッダー要素
    if (/^H[1-6]$/.test(tagName)) {
      const level = parseInt(tagName[1]);
      const headerText = node.textContent.trim();
      return `\n${'#'.repeat(level)} ${headerText}\n\n`;
    }

    // 段落
    if (tagName === 'P') {
      let pText = '';
      node.childNodes.forEach(child => {
        pText += processNode(child);
      });
      return pText.trim() + '\n\n';
    }

    // リンク
    if (tagName === 'A') {
      const href = node.getAttribute('href');
      const linkText = node.textContent;
      if (href && href.startsWith('http')) {
        return `[${linkText}](${href})`;
      } else if (href && href.startsWith('/')) {
        return `[${linkText}](https://x.com${href})`;
      }
      return linkText;
    }

    // 太字
    if (tagName === 'STRONG' || tagName === 'B') {
      return `**${node.textContent}**`;
    }

    // イタリック
    if (tagName === 'EM' || tagName === 'I') {
      return `*${node.textContent}*`;
    }

    // 引用
    if (tagName === 'BLOCKQUOTE') {
      const quoteText = node.textContent.trim().replace(/\n/g, '\n> ');
      return `\n> ${quoteText}\n\n`;
    }

    // リスト
    if (tagName === 'UL' || tagName === 'OL') {
      let listText = '\n';
      let index = 1;
      node.querySelectorAll(':scope > li').forEach(li => {
        const prefix = tagName === 'OL' ? `${index++}. ` : '- ';
        listText += prefix + li.textContent.trim() + '\n';
      });
      return listText + '\n';
    }

    // 画像
    if (tagName === 'IMG') {
      const alt = node.getAttribute('alt') || '画像';
      const src = node.getAttribute('src');
      if (src && !src.includes('emoji')) {
        return `\n![${alt}](${src})\n`;
      }
      return alt;
    }

    // 改行
    if (tagName === 'BR') {
      return '\n';
    }

    // DIV, SPAN, その他の要素は子要素を処理
    let childText = '';
    node.childNodes.forEach(child => {
      childText += processNode(child);
    });
    return childText;
  }

  element.childNodes.forEach(node => {
    text += processNode(node);
  });

  // 余分な空白行を整理
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function generateMarkdown(data) {
  if (data.error) {
    return `エラー: ${data.error}`;
  }

  // 記事の場合はタイトルを使用、なければ投稿者名
  const heading = data.isArticle && data.title
    ? data.title
    : `${data.displayName}のポスト`;

  let markdown = `---
source: ${data.url}
author: "${data.username}"
date: ${data.date}
tags: [x, article]
---

# ${heading}

${data.text}
`;

  // 通常ツイートの画像（記事の場合は本文に含まれる）
  if (!data.isArticle && data.images && data.images.length > 0) {
    markdown += '\n## 画像\n\n';
    data.images.forEach((img, index) => {
      markdown += `![画像${index + 1}](${img})\n`;
    });
  }

  // 引用ツイートがあれば追加
  if (data.quoteText) {
    markdown += '\n## 引用\n\n';
    markdown += `> ${data.quoteText.replace(/\n/g, '\n> ')}\n`;
  }

  return markdown;
}

// メッセージリスナー
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'extractContent') {
    const data = extractPostContent();
    const markdown = generateMarkdown(data);
    sendResponse({ data, markdown });
  }
  return true;
});
