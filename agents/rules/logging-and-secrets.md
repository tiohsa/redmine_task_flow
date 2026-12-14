---
title: 構造化ログの統一とシークレット保護
impact: CRITICAL
tags:
  - logging
  - security
  - secrets
  - observability
---

# 構造化ログの統一とシークレット保護

生の `console.log` / `puts` / `print` / `p` は機密情報の自動マスクやログレベル制御をすり抜け、Redmine の API キーや資格情報の露出につながります。製品コードのログ出力は承認されたラッパー・ロガーに統一し、機密情報をコード・ログ・AI コンテキストから排除します。

## 1. ログ出力ルール

1. **製品コードでの生ログ出力禁止（`ast-grep` で強制）:**
   - フロントエンド（`frontend/src/**/*.{ts,tsx}`）では `console.log` / `console.error` / `console.warn` / `console.info` / `console.debug` を直接呼ばず、ログ出力が必要な場合は `frontend/src/core/logging/` にラッパーを集約する。
   - バックエンド（`app/**/*.rb`, `init.rb`）では `puts` / `print` / `p` を呼ばず、`Rails.logger` または `app/services/task_flow/infrastructure/logging/` を使用する。
2. **外部 I/O と失敗境界のみ記録:** 通信・永続化・一括起票トランザクションの境界だけを記録し、純粋な `domain/` 関数内にログを置かない。
3. **握りつぶし禁止:** エラーを捕捉してログ出力する場合は、必ず再送出するか明示的なエラー結果（HTTP 422/403 等）を返す。
4. **要約のみ記録:** エンティティ ID・件数・処理時間・ステータスを記録し、リクエスト本文全体やユーザーオブジェクト全体を出さない。

**Incorrect:**

```ts
console.log("bulk create payload", payload, csrfToken);
```

```ruby
puts "creating issues for #{user.api_key}"
```

**Correct:**

```ts
import { logger } from "../core/logging";

logger.info("task_flow.bulk_create", { nodeCount: payload.issues.length });
```

```ruby
Rails.logger.info("task_flow.bulk_create project_id=#{project.id} count=#{issues.size}")
```

## 2. シークレット・個人情報の保護

- **機密情報の非露出:** Redmine ユーザー API キー、`X-CSRF-Token`、パスワード、認証トークン、個人情報（メールアドレス・電話番号・住所）をページ HTML、ログ、テスト、コミット、エージェントコンテキストに出力しない。
- **`.env*`・秘密鍵の除外:** `.gitignore` で `.env*` や秘密鍵を除外し続け、本番・開発用の生クレデンシャルをエージェントに読ませない。

Reference: `app/controllers/task_flows_controller.rb` · `app/views/task_flows/index.html.erb`
