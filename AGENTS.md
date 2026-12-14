# AGENTS.md

日本語で回答する。`plugins/redmine_task_flow/` 配下の Redmine 6.0 / 6.1 / 7.0 向け DAG タスクフロープラグインに適用する。このファイルは 100 行未満に保ち、詳細は `agents/rules/` と `docs/` を参照する。

## 1. Architecture & Directory Map

- **Mode:** `BROWNFIELD_RATCHET`（既存の Redmine / Vite 構成を保持し、例外は `verification/architecture-baseline.json` で管理）
- **Dependency Rule (`->` = may import from):**
  - Frontend: `components/`, `store/`, `App.tsx` -> `features/<feature>/index.ts` -> `features/<feature>/internal/domain/` -> `types/`（`api/client.ts`・`core/` に外部 I/O を集約）
  - Backend: `app/controllers/` -> `TaskFlow::Features::<Feature>::Public` -> `Internal::Domain`（SQL・外部 I/O は `app/services/task_flow/infrastructure/` に集約）
- **Key Paths:**
  - `init.rb`, `config/routes.rb`, `app/controllers/task_flows_controller.rb`, `app/views/task_flows/index.html.erb`: エントリーポイント（`:create_issues_via_flow`, `:add_issues`, `:manage_issue_relations` の 3 権限 + セッション認証 + CSRF 保護）
  - `app/services/task_flow/` / `frontend/src/features/<feature>/`: 機能モジュール。外部から `*/internal/*` への直接参照は禁止（`index.ts` / `public.rb` の公開入口のみ使用）
  - `frontend/src/domain/`, `frontend/src/core/`, `frontend/src/api/client.ts`: 共通純粋ドメインおよびブラウザ/HTTP I/O ラッパー
  - `assets/javascripts/task_flow.js`, `assets/stylesheets/task_flow.css`: `frontend/` のビルド生成物（直接編集禁止）
  - `sgconfig.yml`, `rules/`, `rule-tests/`: `ast-grep` 宣言的ルールとテスト（生ログ出力禁止・Three-Strike 昇格先）
  - `verification/`: 境界・SPEC 対応検証（`check-architecture.mjs`）、統合検証（`verify-cli.mjs`）、E2E 定義（`feature-map.json`, `start-e2e.sh`）
- **Feature Reference:** 新規機能・テストは `frontend/src/features/bulk-node-edit/` と `docs/bulk-node-edit/SPEC.md` に倣う（レガシー実装はコピーしない）。

## 2. Active Rules (`agents/rules/`)

- `agents/rules/testing-anti-patterns.md` — テスト作成・変更時（公開契約・I/O 境界モック・具体アサーション・SPEC ID 対応・規模上限）
- `agents/rules/logging-and-secrets.md` — ログ・外部 I/O・シークレット/API キー保護

## 3. Standard Development & Testing Workflow

1. **仕様・受け入れ条件の確認:** 仕様変更・新規機能は着手前に `docs/<feature>/SPEC.md` へ正常系と境界値/失敗系をテスト ID 付きで定義し、実装と `docs/`（正本）・`verification/feature-map.json` を常に同期する。
2. **境界・規約準拠の実装:**
   - 構文検索・検査には `ast-grep run` / `ast-grep scan` を活用する。
   - ファイル単位・無理由の抑止コメント（`@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `rubocop:disable` 等）を禁止。既存例外の解消時は `architecture-baseline.json` から削除する。
   - Ruby は 2 スペース/`TaskFlow` 名前空間/`Issue#safe_attributes=` 経由で保存。TS は `strict: true`、CSS は `.task-flow-root` スコープを維持。API キーを HTML・ログ・テスト・コミットに出力しない。
3. **ビルド・テストコマンド:**
   - Docker 環境（`../../docker-compose.yml`）: `docker compose -f ../../docker-compose.yml up -d` / Ruby・ビュー・`assets/` 変更後は `restart redmine`
   - フロントエンド（`frontend/`）: `npm run build`（`../assets/` へ出力）/ `npm test`（Vitest）
   - バックエンド Minitest: `bash verification/run-minitest.sh`（単体指定可。Docker 外は `RAILS_ENV=test bundle exec rails test plugins/redmine_task_flow/test`）
4. **統合検証コマンド & 実ブラウザ E2E（変更時は必須）:**
   - UI や API を変更した場合は `bash verification/start-e2e.sh` で評価用 Redmine（`http://127.0.0.1:3001`）を起動し、初期表示・D&D・一括起票とエラー表示・再読み込み復元・権限不足時の挙動を確認する。
   - コマンドライン統合検証（`--help` で環境変数一覧を表示）:
     ```bash
     node verification/verify-cli.mjs
     ```
     （Docker/ブラウザなしのローカル検証は `node verification/verify-cli.mjs --local`）
5. **コミット規約:** Conventional Commits（`feat:` / `fix:` / `docs:` / `chore:` 等）を使用する。

## 4. Continuous Hardening (Three-Strike Rule)

- レビュー指摘や検証失敗が **3 回以上** 繰り返された場合は、`check-architecture.mjs`、`ast-grep` ルール（`rules/*.yml` + `rule-tests/*.yml`）、または `core/`・`infrastructure/` の安全ラッパーへ昇格させる。
- 人間の明示的承認なく `sgconfig.yml`, `rules/`, `rule-tests/`, `agents/rules/`, `verification/`, ベースラインを弱める変更をしない。
