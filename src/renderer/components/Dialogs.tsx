// AI-generated
// Boîtes de dialogue génériques (formulaires, confirmations, vues personnalisées).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type FieldType = 'text' | 'password' | 'textarea' | 'checkbox' | 'select' | 'checklist' | 'info' | 'number';

export interface Field {
  name: string;
  label?: string;
  type: FieldType;
  value?: unknown;
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  help?: string;
  /** n'afficher le champ que si la condition est vraie */
  visible?: (v: Record<string, any>) => boolean;
}

export interface FormOptions {
  title: string;
  message?: ReactNode;
  fields: Field[];
  okLabel?: string;
  danger?: boolean;
  width?: number;
}

interface DialogApi {
  form(opts: FormOptions): Promise<Record<string, any> | null>;
  confirm(opts: { title: string; message: ReactNode; okLabel?: string; danger?: boolean }): Promise<boolean>;
  alert(title: string, message: ReactNode): Promise<void>;
  /** Grande boîte affichant un texte mono (sortie de commande), redimensionnable. */
  output(title: string, text: string, opts?: { width?: number; height?: number }): Promise<void>;
  custom<T>(render: (close: (v: T | null) => void) => ReactNode, opts?: { width?: number; height?: number }): Promise<T | null>;
}

const Ctx = createContext<DialogApi | null>(null);
export const useDialogs = () => useContext(Ctx)!;

interface Entry {
  id: number;
  render: (close: (v: any) => void) => ReactNode;
  resolve: (v: any) => void;
  width?: number;
  height?: number;
}

let seq = 0;

export function DialogProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Entry[]>([]);

  const open = useCallback(<T,>(render: Entry['render'], width?: number, height?: number) =>
    new Promise<T>((resolve) => {
      const id = ++seq;
      setStack((s) => [...s, { id, render, resolve, width, height }]);
    }), []);

  const close = (e: Entry, v: unknown) => {
    setStack((s) => s.filter((x) => x.id !== e.id));
    e.resolve(v);
  };

  const api: DialogApi = useMemo(() => ({
    form: (opts) => open((c) => <FormDialog opts={opts} close={c} />, opts.width),
    confirm: (o) =>
      open<Record<string, any> | null>((c) => (
        <FormDialog opts={{ title: o.title, message: o.message, fields: [], okLabel: o.okLabel ?? 'OK', danger: o.danger }} close={c} />
      )).then((r) => r !== null),
    alert: (title, message) =>
      open<void>((c) => <FormDialog opts={{ title, message, fields: [], okLabel: 'Fermer' }} close={c} noCancel />).then(() => undefined),
    output: (title, text, o) =>
      open<void>(
        (c) => (
          <div className="form-dialog">
            <div className="modal-title">{title}</div>
            <div className="modal-body">
              <pre className="cmd-output" style={{ flex: 1, minHeight: 0, maxHeight: 'none' }}>
                {text}
              </pre>
            </div>
            <div className="modal-actions">
              <button className="primary" onClick={() => c(null)}>
                Fermer
              </button>
            </div>
          </div>
        ),
        o?.width ?? 800,
        o?.height ?? 520,
      ).then(() => undefined),
    custom: (render, o) => open(render, o?.width, o?.height),
  }), [open]);

  return (
    <Ctx.Provider value={api}>
      {children}
      {stack.map((e) => (
        <div className="modal-backdrop" key={e.id} onMouseDown={(ev) => ev.target === ev.currentTarget && close(e, null)}>
          <div className="modal" style={{ width: e.width ?? 480, height: e.height }} onKeyDown={(ev) => ev.key === 'Escape' && close(e, null)}>
            {e.render((v) => close(e, v))}
          </div>
        </div>
      ))}
    </Ctx.Provider>
  );
}

function FormDialog({ opts, close, noCancel }: { opts: FormOptions; close: (v: any) => void; noCancel?: boolean }) {
  const [values, setValues] = useState<Record<string, any>>(() => {
    const v: Record<string, any> = {};
    for (const f of opts.fields) v[f.name] = f.value ?? (f.type === 'checkbox' ? false : f.type === 'checklist' ? [] : '');
    return v;
  });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('input:not([type=checkbox]),textarea,select') ?? ref.current?.querySelector<HTMLElement>('button.primary');
    el?.focus();
    if (el instanceof HTMLInputElement) el.select();
  }, []);
  const set = (k: string, v: unknown) => setValues((s) => ({ ...s, [k]: v }));
  const visible = opts.fields.filter((f) => !f.visible || f.visible(values));
  const missing = visible.some((f) => f.required && !String(values[f.name] ?? '').trim());

  return (
    <form
      ref={ref}
      className="form-dialog"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing) close(values);
      }}
    >
      <div className="modal-title">{opts.title}</div>
      <div className="modal-body">
        {opts.message && <div className="modal-message">{opts.message}</div>}
        {visible.map((f) => (
          <FieldInput key={f.name} f={f} value={values[f.name]} set={(v) => set(f.name, v)} />
        ))}
      </div>
      <div className="modal-actions">
        {!noCancel && (
          <button type="button" onClick={() => close(null)}>
            Annuler
          </button>
        )}
        <button type="submit" className={opts.danger ? 'primary danger' : 'primary'} disabled={missing}>
          {opts.okLabel ?? 'OK'}
        </button>
      </div>
    </form>
  );
}

function FieldInput({ f, value, set }: { f: Field; value: any; set: (v: unknown) => void }) {
  if (f.type === 'info') return <div className="field-info">{f.label}</div>;
  if (f.type === 'checkbox')
    return (
      <label className="field-check">
        <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} /> {f.label}
        {f.help && <div className="field-help">{f.help}</div>}
      </label>
    );
  let input: ReactNode;
  if (f.type === 'textarea')
    input = (
      <textarea
        rows={4}
        value={value}
        placeholder={f.placeholder}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
        }}
      />
    );
  else if (f.type === 'select')
    input = (
      <select value={value} onChange={(e) => set(e.target.value)}>
        {f.options?.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  else if (f.type === 'checklist')
    input = (
      <div className="checklist">
        {f.options?.map((o) => (
          <label key={o.value} className="field-check">
            <input
              type="checkbox"
              checked={(value as string[]).includes(o.value)}
              onChange={(e) => set(e.target.checked ? [...value, o.value] : (value as string[]).filter((x) => x !== o.value))}
            />{' '}
            {o.label}
          </label>
        ))}
      </div>
    );
  else
    input = (
      <input
        type={f.type === 'password' ? 'password' : f.type === 'number' ? 'number' : 'text'}
        value={value}
        placeholder={f.placeholder}
        onChange={(e) => set(f.type === 'number' ? Number(e.target.value) : e.target.value)}
      />
    );
  return (
    <label className="field">
      {f.label && <span className="field-label">{f.label}</span>}
      {input}
      {f.help && <div className="field-help">{f.help}</div>}
    </label>
  );
}
