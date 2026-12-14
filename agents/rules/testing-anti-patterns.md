---
title: 公開契約を具体的な結果で検証する
impact: CRITICAL
tags: [testing, quality, vitest, minitest]
---

# テスト品質

テストは仕様（`docs/<feature>/SPEC.md`）で定めた振る舞いを検証する。実装の写しや曖昧なアサーション、過剰なモック、肥大化したコピペテストを避け、失敗時に破れた契約と入力条件を即座に特定できるようにする。

## 1. 公開入口を使い、実装を写さない

Vitest は機能の `index.ts`、Minitest は `Public` サービスまたはルートを使い、期待値には仕様に基づく具体値を使う。`*/internal/*` の直接インポートは禁止（静的チェックで検知）。

**Incorrect:**

```ts
import { bulkEdit } from '../src/features/bulk-node-edit/internal/domain/bulkEdit';
expect(bulkEdit(input).length).toBe(input.length);
```

**Correct:**

```ts
import { applyBulkNodeEdit } from '../src/features/bulk-node-edit';
expect(applyBulkNodeEdit(input)).toEqual({ updatedIds: ['n1', 'n2'], skippedIds: [] });
```

## 2. 外部 I/O 境界のみ差し替える

モジュールモック（`vi.mock` / `stub`）は `frontend/src/api/client.ts`、`frontend/src/core/`、`TaskFlow::Infrastructure` などの外部 I/O 境界に限定する。スパイ呼び出しだけでなく利用者が観測できる結果や状態遷移を検証する。

**Incorrect:**

```ts
vi.mock('../src/features/bulk-node-edit');
expect(applyBulkNodeEdit).toHaveBeenCalledWith(input);
```

**Correct:**

```ts
vi.spyOn(client, 'fetchBootstrap').mockResolvedValue(bootstrap);
const data = await client.fetchBootstrap('/bootstrap');
store.getState().initialize(data, '/bulk_create');
expect(store.getState().bootstrap?.project.identifier).toBe('demo');
```

## 3. 値・状態・エラー型を明示する

曖昧な存在チェック（`toBeDefined` / `toBeTruthy` / `assert_not_nil`）や引数なしの例外チェック（`toThrow()` / `assert_raises {}`）を使わず、具体的な戻り値・状態・エラー型・メッセージを検証する。

**Incorrect:**

```ruby
assert_not_nil result
assert_raises { create_flow.call }
```

**Correct:**

```ruby
assert_equal({ node_count: 2 }, result)
assert_raises(ArgumentError) { create_flow.call }
```

## 4. 仕様と境界値・失敗系を対応づける

新規機能の `docs/<feature>/SPEC.md` に正常系と該当する境界値・失敗系の受け入れ条件をテスト ID 付きで記載し、Vitest / Minitest のテスト名の先頭に同じ ID を付ける（`check-spec-coverage.mjs` で対応を検証）。

**Incorrect:**

```text
一括変更の結果を返す。テストで確認する。
```

**Correct:**

```text
- 正常系 `BNE-01` 選択した 2 件のタスクへ属性を反映する。
- 境界値 `BNE-02` 選択 1 件または 101 件では適用を拒否する。
```

## 5. ケースを小さく保つ

1 ケースを 5 検証・40 行以内に収める。共通の準備はヘルパーやファクトリーにまとめ、既存のモノリシックなテストをコピーせず `frontend/src/features/bulk-node-edit/` のテスト構造に倣う。

**Incorrect:**

```ts
it('updates nodes, syncs draft, rejects invalid status and records undo', async () => { /* ... */ });
```

**Correct:**

```ts
it('BNE-02 rejects bulk edit when fewer than 2 nodes are selected', () => {
  expect(applyBulkNodeEdit({ nodeIds: ['n1'] })).toEqual({ ok: false, reason: 'min_selection' });
});
```

Reference: `frontend/src/features/bulk-node-edit/` · [docs/06-testing-and-verification.md](../../docs/06-testing-and-verification.md#16-境界チェックと-ratchet-mode)
