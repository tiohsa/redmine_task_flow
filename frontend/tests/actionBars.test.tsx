import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionBars } from '../src/components/ActionBars';
import { useFlowStore } from '../src/store/useFlowStore';
import type { TaskFlowNode } from '../src/types/flow';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeTaskNode(id: string): TaskFlowNode {
  return {
    id,
    type: 'taskNode',
    position: { x: 0, y: 0 },
    data: {
      subject: `Task ${id}`,
      trackerId: 1,
      statusId: 1,
      priorityId: 2,
      assignedToId: null,
      fixedVersionId: null,
      estimatedHours: null,
      startDate: '2026-11-16',
      dueDate: '2026-11-18',
      lockDates: false,
      description: '',
      customFieldValues: {},
    },
  };
}

describe('ActionBars', () => {
  let container: HTMLDivElement;
  let root: Root;
  let onOpenJsonExport: ReturnType<typeof vi.fn<(jsonText: string) => void>>;
  let onOpenSavedFlows: ReturnType<typeof vi.fn<() => void>>;
  let onRequestResetFlow: ReturnType<typeof vi.fn<() => void>>;
  let onRequestBulkCreate: ReturnType<typeof vi.fn<() => void>>;
  let onToggleFullscreen: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    window.localStorage.clear();
    onOpenJsonExport = vi.fn<(jsonText: string) => void>();
    onOpenSavedFlows = vi.fn<() => void>();
    onRequestResetFlow = vi.fn<() => void>();
    onRequestBulkCreate = vi.fn<() => void>();
    onToggleFullscreen = vi.fn<() => void>();

    useFlowStore.setState({
      bootstrap: null,
      bulkCreateUrl: '',
      projectIdentifier: 'ec-renewal',
      nodes: [],
      edges: [],
      baseDate: '2026-11-16',
      selectedNodeId: null,
      selectedEdgeId: null,
      past: [],
      future: [],
      validationErrors: {},
      createdIssuesMap: {},
      isSubmitted: false,
      isSubmitting: false,
      resultModalOpen: false,
      resultModalMode: null,
      submitErrorMessages: [],
      toasts: [],
      focusSubjectSeq: 0,
      isInspectorCollapsed: false,
      savedFlows: [],
    });

    container = document.createElement('div');
    container.className = 'task-flow-root';
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await act(async () => root.unmount());
    container.remove();
  });

  async function renderActionBars(props?: {
    isFullscreen?: boolean;
    omitFullscreen?: boolean;
    omitRequestCallbacks?: boolean;
  }) {
    await act(async () => {
      root.render(
        <ActionBars
          onOpenJsonExport={onOpenJsonExport}
          onOpenSavedFlows={onOpenSavedFlows}
          onRequestResetFlow={props?.omitRequestCallbacks ? undefined : onRequestResetFlow}
          onRequestBulkCreate={props?.omitRequestCallbacks ? undefined : onRequestBulkCreate}
          isFullscreen={props?.isFullscreen}
          onToggleFullscreen={props?.omitFullscreen ? undefined : onToggleFullscreen}
        />,
      );
    });
  }

  function getButton(ariaLabel: string): HTMLButtonElement {
    const btn = container.querySelector<HTMLButtonElement>(`button[aria-label="${ariaLabel}"]`);
    if (!btn) throw new Error(`Button with aria-label="${ariaLabel}" not found`);
    return btn;
  }

  it('renders all icon buttons with SVGs and downward tooltips', async () => {
    await renderActionBars({ isFullscreen: false });
    const labels = [
      'タスク追加', '親グループ枠', '左→右 自動整列', '日程自動伝播', 'Undo', 'Redo',
      '保存・読込', 'JSON出力', 'JSON読込', 'サンプル初期化', '新規フローとしてリセット',
      'Redmineに一括登録 (0件)', '全画面表示',
    ];
    expect(labels.every((l) => getButton(l).querySelector('svg') !== null)).toBe(true);
    const dateInput = container.querySelector<HTMLInputElement>('input[type="date"][aria-label="フロー基準日"]');
    expect(dateInput?.value).toBe('2026-11-16');
    const tooltips = Array.from(container.querySelectorAll('[role="tooltip"]'));
    expect(tooltips.length).toBe(14);
    expect(tooltips.every((t) => t.className.includes('top-full') && t.className.includes('mt-2') && !t.className.includes('bottom-full'))).toBe(true);
  });

  it('disables Undo, Redo, and BulkCreate at empty boundary and updates badge with nodes', async () => {
    await renderActionBars();
    expect([getButton('Undo').disabled, getButton('Redo').disabled, getButton('Redmineに一括登録 (0件)').disabled]).toEqual([true, true, true]);
    expect(container.querySelector('[data-testid="bulk-create-count-badge"]')?.textContent).toBe('0');

    await act(async () => {
      useFlowStore.setState({
        nodes: [makeTaskNode('n1'), makeTaskNode('n2')],
        past: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
        future: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
      });
    });

    expect([getButton('Undo').disabled, getButton('Redo').disabled, getButton('Redmineに一括登録 (2件)').disabled]).toEqual([false, false, false]);
    expect(container.querySelector('[data-testid="bulk-create-count-badge"]')?.textContent).toBe('2');
  });

  it('disables bulk-create and reset-flow while submitting', async () => {
    await act(async () => {
      useFlowStore.setState({ nodes: [makeTaskNode('n1')], isSubmitting: true });
    });
    await renderActionBars();
    const submittingBtn = getButton('登録中...');
    expect(submittingBtn.disabled).toBe(true);
    expect(submittingBtn.querySelector('svg.animate-spin') !== null).toBe(true);
    expect(getButton('新規フローとしてリセット').disabled).toBe(true);
  });

  it('locks edit controls when submitted while keeping reset-flow icon enabled', async () => {
    await act(async () => {
      useFlowStore.setState({
        nodes: [makeTaskNode('n1')],
        isSubmitted: true,
        past: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
        future: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
      });
    });
    await renderActionBars();

    const disabledEdit = ['タスク追加', '親グループ枠', '左→右 自動整列', '日程自動伝播', 'Undo', 'Redo', '登録完了'].map((l) => getButton(l).disabled);
    const enabledGlobal = ['保存・読込', 'JSON出力', 'JSON読込', 'サンプル初期化', '新規フローとしてリセット', '全画面表示'].map((l) => getButton(l).disabled);
    expect(disabledEdit).toEqual([true, true, true, true, true, true, true]);
    expect(enabledGlobal).toEqual([false, false, false, false, false, false]);
    expect(container.querySelector<HTMLInputElement>('input[type="date"][aria-label="フロー基準日"]')?.disabled).toBe(true);
    expect(getButton('新規フローとしてリセット').className).toContain('bg-indigo-600');
  });

  it('invokes left toolbar editing and history store actions on click', async () => {
    const addTaskNode = vi.fn();
    const addGroupNode = vi.fn();
    const applyAutoLayout = vi.fn();
    const recalculateDates = vi.fn();
    const undo = vi.fn();
    const redo = vi.fn();
    await act(async () => {
      useFlowStore.setState({
        nodes: [makeTaskNode('n1')],
        past: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
        future: [{ nodes: [], edges: [], baseDate: '2026-11-16' }],
        addTaskNode, addGroupNode, applyAutoLayout, recalculateDates, undo, redo,
      });
    });
    await renderActionBars();
    await act(async () => {
      ['タスク追加', '親グループ枠', '左→右 自動整列', '日程自動伝播', 'Undo', 'Redo'].forEach((l) => getButton(l).click());
    });
    expect(getButton('タスク追加').disabled).toBe(false);
    expect([addTaskNode, addGroupNode, applyAutoLayout, recalculateDates, undo, redo].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('invokes right toolbar callbacks for dialogs, export, sample reset, and fullscreen', async () => {
    const exportJson = vi.fn(() => '{"nodes":[]}');
    const resetToSample = vi.fn();
    await act(async () => {
      useFlowStore.setState({ nodes: [makeTaskNode('n1')], exportJson, resetToSample });
    });
    await renderActionBars({ isFullscreen: false });
    await act(async () => {
      ['保存・読込', 'JSON出力', 'サンプル初期化', '新規フローとしてリセット', 'Redmineに一括登録 (1件)', '全画面表示'].forEach((l) => getButton(l).click());
    });
    expect(getButton('新規フローとしてリセット').getAttribute('aria-haspopup')).toBe('dialog');
    expect(onOpenJsonExport).toHaveBeenCalledWith('{"nodes":[]}');
    expect([onOpenSavedFlows, resetToSample, onRequestResetFlow, onRequestBulkCreate, onToggleFullscreen].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1, 1, 1]);
  });

  it('falls back to store resetFlow and submitBulkCreate when request callbacks are omitted', async () => {
    const resetFlow = vi.fn();
    const submitBulkCreate = vi.fn();
    await act(async () => {
      useFlowStore.setState({ nodes: [makeTaskNode('n1')], resetFlow, submitBulkCreate });
    });
    await renderActionBars({ omitRequestCallbacks: true });
    await act(async () => {
      getButton('新規フローとしてリセット').click();
      getButton('Redmineに一括登録 (1件)').click();
    });
    expect(getButton('Redmineに一括登録 (1件)').getAttribute('aria-haspopup')).toBe('dialog');
    expect(resetFlow).toHaveBeenCalledTimes(1);
    expect(submitBulkCreate).toHaveBeenCalledTimes(1);
  });

  it('toggles fullscreen button attributes and omits it when onToggleFullscreen is not provided', async () => {
    await renderActionBars({ isFullscreen: true });
    const exitBtn = getButton('全画面解除');
    expect(exitBtn.getAttribute('aria-pressed')).toBe('true');

    await renderActionBars({ omitFullscreen: true });
    expect(container.querySelector('button[aria-pressed]')).toBeNull();
  });
});
