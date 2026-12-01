import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { FieldConflict } from '../merge.js';
import {
  CONDITIONS,
  CONTAINERS,
  VISIT_STEPS,
  displayValue,
  EMPTY,
  type FieldName,
  type FieldValue,
  type Scalar,
} from '../model.js';
import type { DraftRow } from '../store.js';

export interface FieldEditDetail {
  recordId: string;
  field: FieldName;
  value: FieldValue;
}

export interface ResolveDetail {
  recordId: string;
  conflict: FieldConflict;
  chosen: FieldValue;
}

const LABELS: Record<FieldName, string> = {
  objectId: '对象编号',
  visitStep: '访视步骤',
  location: '采集地点',
  container: '容器',
  condition: '保存条件',
  collectedAt: '采集时间',
  processedAt: '处理完成时间',
  durationMin: '处理时长(分)',
  overLimit: '是否超窗',
  quantity: '样本数量',
  exceptionNote: '异常说明',
};

@customElement('record-editor')
export class RecordEditor extends LitElement {
  @property({ attribute: false }) row!: DraftRow;

  static styles = css`
    :host { display: block; border: 1px solid #d0d7de; border-radius: 8px; padding: 12px; margin-bottom: 12px; background: #fff; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px 16px; }
    label { display: block; font-size: 12px; color: #57606a; margin-bottom: 2px; }
    input, select { width: 100%; box-sizing: border-box; padding: 4px 6px; border: 1px solid #d0d7de; border-radius: 4px; font: inherit; }
    .derived { color: #0969da; font-weight: 600; padding-top: 18px; }
    .exception { color: #cf222e; }
    .conflict { background: #fff8c5; border: 1px solid #d4a72c; border-radius: 6px; padding: 8px; margin-top: 8px; font-size: 13px; }
    .conflict button { margin-left: 8px; }
    .row-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .row-head b { font-size: 13px; }
    button { cursor: pointer; border: 1px solid #d0d7de; background: #f6f8fa; border-radius: 4px; padding: 2px 10px; }
    .exc-toggle { font-size: 12px; color: #57606a; display: inline-flex; gap: 4px; align-items: center; margin-top: 2px; }
    .exc-toggle input { width: auto; }
  `;

  private emitEdit(field: FieldName, value: FieldValue): void {
    this.dispatchEvent(
      new CustomEvent<FieldEditDetail>('field-edit', {
        detail: { recordId: this.row.record.id, field, value },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private emitDelete(): void {
    this.dispatchEvent(
      new CustomEvent('record-delete', {
        detail: { recordId: this.row.record.id },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private get(field: FieldName): FieldValue {
    return this.row.fields[field]?.value ?? EMPTY;
  }

  private onInput(field: FieldName, e: Event, kind: 'text' | 'number'): void {
    const raw = (e.target as HTMLInputElement).value;
    if (raw === '') return this.emitEdit(field, EMPTY);
    if (kind === 'number') {
      const n = Number(raw);
      if (Number.isNaN(n)) return this.emitEdit(field, { kind: 'exception', reason: '非数字录入', raw });
      return this.emitEdit(field, { kind: 'value', value: n });
    }
    this.emitEdit(field, { kind: 'value', value: raw });
  }

  private onExceptionToggle(field: FieldName, e: Event): void {
    const checked = (e.target as HTMLInputElement).checked;
    if (checked) {
      const cur = this.get(field);
      const raw: Scalar | undefined = cur.kind === 'value' ? cur.value : undefined;
      this.emitEdit(field, { kind: 'exception', reason: '', raw });
    } else {
      this.emitEdit(field, EMPTY);
    }
  }

  private onExceptionReason(field: FieldName, e: Event): void {
    const cur = this.get(field);
    const reason = (e.target as HTMLInputElement).value;
    this.emitEdit(field, {
      kind: 'exception',
      reason,
      raw: cur.kind === 'exception' ? cur.raw : undefined,
    });
  }

  private editor(
    field: FieldName,
    control: TemplateResult,
    opts: { exceptionable?: boolean } = {},
  ): TemplateResult {
    const v = this.get(field);
    const isExc = v.kind === 'exception';
    return html`
      <div>
        <label>${LABELS[field]}</label>
        ${isExc
          ? html`<input
              class="exception"
              placeholder="异常原因说明"
              .value=${v.reason}
              @input=${(e: Event) => this.onExceptionReason(field, e)}
            />`
          : control}
        ${opts.exceptionable
          ? html`<label class="exc-toggle">
              <input
                type="checkbox"
                .checked=${isExc}
                @change=${(e: Event) => this.onExceptionToggle(field, e)}
              />标为异常值</label>`
          : nothing}
      </div>
    `;
  }

  private textField(field: FieldName, exceptionable = false): TemplateResult {
    const v = this.get(field);
    return this.editor(
      field,
      html`<input .value=${v.kind === 'value' ? String(v.value) : ''} @input=${(e: Event) => this.onInput(field, e, 'text')} />`,
      { exceptionable },
    );
  }

  private selectField(field: FieldName, options: readonly string[]): TemplateResult {
    const v = this.get(field);
    return this.editor(
      field,
      html`<select @change=${(e: Event) => this.onInput(field, e, 'text')}>
        <option value="">（未选择）</option>
        ${options.map(
          (o) => html`<option value=${o} ?selected=${v.kind === 'value' && v.value === o}>${o}</option>`,
        )}
      </select>`,
    );
  }

  private timeField(field: FieldName): TemplateResult {
    const v = this.get(field);
    return this.editor(
      field,
      html`<input type="datetime-local" .value=${v.kind === 'value' ? String(v.value) : ''} @change=${(e: Event) => this.onInput(field, e, 'text')} />`,
      { exceptionable: true },
    );
  }

  private derivedField(field: FieldName): TemplateResult {
    const v = this.get(field);
    const text =
      field === 'overLimit' && v.kind === 'value' ? (v.value ? '超窗' : '正常') : displayValue(v);
    return html`<div>
      <label>${LABELS[field]}</label>
      <div class="derived ${v.kind === 'exception' ? 'exception' : ''}">${text}</div>
    </div>`;
  }

  private conflictPanel(): TemplateResult | typeof nothing {
    if (this.row.conflicts.length === 0) return nothing;
    return html`
      ${this.row.conflicts.map(
        (c) => html`
          <div class="conflict">
            <b>字段「${LABELS[c.field as FieldName] ?? c.field}」存在并发冲突：</b>
            本标签页 = ${displayValue(c.local.value)}
            <button @click=${() => this.choose(c, c.local.value)}>采用本页值</button>
            另一标签页 = ${displayValue(c.remote.value)}
            <button @click=${() => this.choose(c, c.remote.value)}>采用对方值</button>
          </div>
        `,
      )}
    `;
  }

  private choose(conflict: FieldConflict, chosen: FieldValue): void {
    this.dispatchEvent(
      new CustomEvent<ResolveDetail>('conflict-resolve', {
        detail: { recordId: this.row.record.id, conflict, chosen },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render(): TemplateResult {
    const q = this.get('quantity');
    return html`
      <div class="row-head">
        <b>记录 ${this.row.record.id.slice(0, 8)}</b>
        <button @click=${this.emitDelete}>删除</button>
      </div>
      <div class="grid">
        ${this.textField('objectId')} ${this.selectField('visitStep', VISIT_STEPS)}
        ${this.textField('location')} ${this.selectField('container', CONTAINERS)}
        ${this.selectField('condition', CONDITIONS)} ${this.timeField('collectedAt')}
        ${this.timeField('processedAt')} ${this.derivedField('durationMin')}
        ${this.derivedField('overLimit')}
        ${this.editor(
          'quantity',
          html`<input type="number" .value=${q.kind === 'value' ? String(q.value) : ''} @input=${(e: Event) => this.onInput('quantity', e, 'number')} />`,
          { exceptionable: true },
        )}
        ${this.textField('exceptionNote')}
      </div>
      ${this.conflictPanel()}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'record-editor': RecordEditor;
  }
}
