import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import * as client from '../src/api/client';
import { getDraftStorageKey } from '../src/domain/persistence';
import { useFlowStore } from '../src/store/useFlowStore';
import type { BootstrapData } from '../src/types/flow';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
}

const BOOTSTRAP: BootstrapData = {
  project: { id: 12, identifier: 'ec-renewal', name: 'ECサイトリニューアル' },
  trackers: [{ id: 1, name: '機能', default_status_id: 1, allowed_status_ids: [1], disabled_core_fields: [], custom_fields: [] }],
  statuses: [{ id: 1, name: '新規', is_default: true }],
  priorities: [{ id: 2, name: '通常', is_default: true }],
  assignable_users: [{ id: 10, name: '山田 太郎' }],
  versions: [{ id: 5, name: 'v1.0' }],
  current_user_id: 10,
};

let container: HTMLDivElement;
let root: Root;

const click = (el: HTMLElement) => act(async () => { el.click(); });
const buttonByLabel = (label: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const confirmDialog = () => container.querySelector<HTMLDialogElement>('dialog.task-flow-confirm-dialog')!;
const dialogButton = (text: string) => Array.from(confirmDialog().querySelectorAll('button')).find((b) => b.textContent === text)!;
const draftKey = () => getDraftStorageKey(BOOTSTRAP.project.id, BOOTSTRAP.current_user_id);

describe('ConfirmDialogs (Reset Flow & Bulk Create)', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    if (!HTMLDialogElement.prototype.showModal) {
      Object.defineProperties(HTMLDialogElement.prototype, {
        showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
        close: {
          configurable: true,
          value(this: HTMLDialogElement) {
            if (!this.open) return;
            this.open = false;
            this.dispatchEvent(new Event('close'));
          },
        },
      });
    }
    vi.spyOn(client, 'fetchBootstrap').mockResolvedValue(BOOTSTRAP);
    useFlowStore.setState({ bootstrap: null, nodes: [], edges: [], past: [], future: [], isSubmitted: false, isSubmitting: false, savedFlows: [] });
    container = document.createElement('div');
    container.className = 'task-flow-root';
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<App bootstrapUrl="/bootstrap.json" bulkCreateUrl="/bulk_create.json" />);
    });
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('CFD-01 renders reset-flow icon button always and disables it while submitting', async () => {
    const resetBtn = buttonByLabel('新規フローとしてリセット');
    expect(resetBtn.getAttribute('aria-haspopup')).toBe('dialog');
    expect(resetBtn.disabled).toBe(false);
    await act(async () => useFlowStore.setState({ isSubmitting: true }));
    expect(buttonByLabel('新規フローとしてリセット').disabled).toBe(true);
    await act(async () => useFlowStore.setState({ isSubmitting: false, isSubmitted: true }));
    expect(buttonByLabel('新規フローとしてリセット').disabled).toBe(false);
  });

  it('CFD-02 opens reset confirmation even with 0 nodes and keeps state on cancel', async () => {
    await act(async () => useFlowStore.setState({ nodes: [], edges: [], past: [{ nodes: [], edges: [], baseDate: '2026-11-16' }] }));
    await click(buttonByLabel('新規フローとしてリセット'));
    expect(confirmDialog().open).toBe(true);
    await click(dialogButton('キャンセル'));
    expect(confirmDialog().open).toBe(false);
    expect(useFlowStore.getState().nodes.length).toBe(0);
    expect(useFlowStore.getState().past.length).toBe(1);
  });

  it('CFD-03 resets flow and draft on confirm while preserving saved flows', async () => {
    await act(async () => {
      useFlowStore.getState().saveCurrentFlowAsNew('保存済みフロー');
      useFlowStore.setState({ isSubmitted: true });
    });
    await click(buttonByLabel('新規フローとしてリセット'));
    await click(dialogButton('削除して新規作成'));
    const state = useFlowStore.getState();
    expect(confirmDialog().open).toBe(false);
    expect(state.isSubmitted).toBe(false);
    expect(state.nodes.length).toBe(1);
    expect(state.savedFlows.map((f) => f.name)).toEqual(['保存済みフロー']);
    expect(window.localStorage.getItem(draftKey())).toBeNull();
  });

  it('CFD-04 shows node count in bulk-create confirm dialog and aborts on cancel', async () => {
    const postSpy = vi.spyOn(client, 'postBulkCreate');
    const count = useFlowStore.getState().nodes.length;
    await click(buttonByLabel(`Redmineに一括登録 (${count}件)`));
    expect(confirmDialog().open).toBe(true);
    expect(confirmDialog().textContent).toContain(`${count}件`);
    await click(dialogButton('キャンセル'));
    expect(confirmDialog().open).toBe(false);
    expect(postSpy).toHaveBeenCalledTimes(0);
    expect(useFlowStore.getState().isSubmitted).toBe(false);
  });

  it('CFD-05 executes postBulkCreate once on confirm and locks flow as submitted', async () => {
    const nodes = useFlowStore.getState().nodes;
    const postSpy = vi.spyOn(client, 'postBulkCreate').mockResolvedValue({
      ok: true,
      data: { issues: nodes.map((n, i) => ({ temp_id: n.id, id: 500 + i, start_date: null, due_date: null })), relations: [] },
    });
    await click(buttonByLabel(`Redmineに一括登録 (${nodes.length}件)`));
    await click(dialogButton('登録する'));
    expect(confirmDialog().open).toBe(false);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(useFlowStore.getState().isSubmitted).toBe(true);
  });

  it('CFD-06 skips confirm dialog and selects first invalid node when validation fails', async () => {
    const postSpy = vi.spyOn(client, 'postBulkCreate');
    const firstId = useFlowStore.getState().nodes[0].id;
    await act(async () => useFlowStore.getState().updateNodeData(firstId, { subject: '' }));
    await click(buttonByLabel(`Redmineに一括登録 (${useFlowStore.getState().nodes.length}件)`));
    expect(confirmDialog().open).toBe(false);
    expect(postSpy).toHaveBeenCalledTimes(0);
    expect(useFlowStore.getState().selectedNodeId).toBe(firstId);
    expect(useFlowStore.getState().validationErrors[firstId]).toEqual(['題名を入力してください']);
  });

  it('CFD-07 keeps fullscreen when closing confirm dialog with Escape', async () => {
    await click(buttonByLabel('全画面表示'));
    await click(buttonByLabel('新規フローとしてリセット'));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      confirmDialog().close();
    });
    const editor = container.querySelector<HTMLElement>('[data-testid="task-flow-editor-container"]')!;
    expect(editor.dataset.fullscreen).toBe('true');
    expect(confirmDialog().open).toBe(false);
  });
});
