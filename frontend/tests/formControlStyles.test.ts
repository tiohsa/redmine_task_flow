import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';

const FORM_RESET_PATTERN =
  /\.task-flow-root button,\s*\.task-flow-root input,\s*\.task-flow-root select,\s*\.task-flow-root textarea\s*\{[^}]*\}/;
const SUBMIT_RESET_PATTERN =
  /\.task-flow-root button,\s*\.task-flow-root button\[type='submit'\]\s*\{[^}]*\}/;

let indexCss = '';

function extractFormResetCss(): string {
  const formReset = indexCss.match(FORM_RESET_PATTERN)?.[0] ?? '';
  const submitReset = indexCss.match(SUBMIT_RESET_PATTERN)?.[0] ?? '';
  return `${formReset}\n${submitReset}`;
}

function mountStyledFixture(extraCss = ''): {
  root: HTMLDivElement;
  outside: HTMLDivElement;
} {
  const style = document.createElement('style');
  style.textContent = [
    'input, select, button { height: 24px; }',
    extractFormResetCss(),
    extraCss,
  ].join('\n');
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'task-flow-root';
  const outside = document.createElement('div');
  document.body.append(root, outside);
  return { root, outside };
}

describe('form control height reset styles', () => {
  beforeAll(async () => {
    indexCss = await readFile('src/index.css', 'utf-8');
  });

  afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });

  it('defines height: auto and block-size: auto for .task-flow-root form controls', () => {
    const block = indexCss.match(FORM_RESET_PATTERN)?.[0] ?? '';

    expect(block).toContain('height: auto;');
    expect(block).toContain('block-size: auto;');
  });

  it('overrides Redmine fixed height on select and text/number/date inputs inside .task-flow-root', () => {
    const { root } = mountStyledFixture();
    root.innerHTML = [
      '<select><option>Bug</option></select>',
      '<input type="text" />',
      '<input type="number" />',
      '<input type="date" />',
    ].join('');

    const controls = root.querySelectorAll('select, input');
    expect(controls).toHaveLength(4);
    for (const control of controls) {
      expect(getComputedStyle(control).height).toBe('auto');
    }
  });

  it('preserves explicit utility height on checkboxes while resetting unclassed checkboxes', () => {
    const { root } = mountStyledFixture('.task-flow-root .h-4 { height: 16px; }');
    root.innerHTML = [
      '<input type="checkbox" class="h-4" />',
      '<input type="checkbox" />',
    ].join('');

    const [sized, unsized] = root.querySelectorAll('input');
    expect(getComputedStyle(sized).height).toBe('16px');
    expect(getComputedStyle(unsized).height).toBe('auto');
  });

  it('does not leak form height resets outside .task-flow-root', () => {
    const { outside } = mountStyledFixture();
    outside.innerHTML = '<select><option>Project</option></select><input type="text" />';

    const [select, input] = outside.querySelectorAll('select, input');
    expect(getComputedStyle(select).height).toBe('24px');
    expect(getComputedStyle(input).height).toBe('24px');
  });

  it('keeps the existing block-size: auto reset for buttons including submit buttons', () => {
    const block = indexCss.match(SUBMIT_RESET_PATTERN)?.[0] ?? '';

    expect(block).toContain("button[type='submit']");
    expect(block).toContain('block-size: auto;');
  });
});
