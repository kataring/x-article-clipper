# X Article Clipper

Xの長文ポストをワンクリックでObsidian用マークダウンに変換・保存するChrome拡張機能です。

## インストール方法

1. Chromeで `chrome://extensions` を開く
2. 右上の「デベロッパーモード」をオンにする
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. このディレクトリ（`x-article`）を選択

## 使い方

1. Xのポストページ（`x.com/username/status/123456`）を開く
2. ツールバーの拡張機能アイコンをクリック
3. 以下の2つのオプションから選択:
   - **クリップボードにコピー**: マークダウンをクリップボードにコピー
   - **Obsidianで開く**: Obsidianの新規ノートとして直接開く

## 出力形式

```markdown
---
source: https://x.com/user/status/123
author: "@username"
date: 2024-01-01
tags: [x, article]
---

# ユーザー名のポスト

本文がここに入る...

## 画像

![画像1](URL)

## 引用

> 引用されたポストの内容
```

## ファイル構成

- `manifest.json` - 拡張機能の設定
- `content.js` - Xページからコンテンツを抽出
- `popup.html/js` - 操作UI
- `background.js` - サービスワーカー
- `icons/` - 拡張機能アイコン
