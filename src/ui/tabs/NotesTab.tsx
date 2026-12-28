import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  EMPTY_NOTES,
  MAX_REMINDERS,
  MAX_TODOS,
  REPEATS,
  type Notes,
  type Repeat,
} from '@core/notes';
import { bridge } from '../bridge';
import { useUi } from '../store';

const newId = (): string => Math.random().toString(36).slice(2, 12).padEnd(6, '0');

/** "HH:MM" today, or tomorrow when that time has already passed. */
function nextAt(hhmm: string, now = new Date()): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function NotesTab() {
  const { t, i18n } = useTranslation();
  const app = useUi((s) => s.app);
  const setApp = useUi((s) => s.setApp);
  const notes: Notes = app?.notes ?? EMPTY_NOTES;
  const animals = app?.animals ?? [];
  const packs = useUi((s) => s.packs);
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const [time, setTime] = useState('');
  const [repeat, setRepeat] = useState<Repeat>('once');
  const [text, setText] = useState('');
  const [todo, setTodo] = useState('');
  const save = (patch: Partial<Notes>): void => {
    void bridge.invoke('notes:set', patch).then(setApp);
  };
  const addReminder = (e: FormEvent): void => {
    e.preventDefault();
    let at = nextAt(time);
    // A weekday reminder made for a Saturday starts on Monday.
    while (at && repeat === 'weekdays' && [0, 6].includes(new Date(at).getDay())) {
      const d = new Date(at);
      d.setDate(d.getDate() + 1);
      at = d.getTime();
    }
    if (!at || !text.trim()) return;
    save({
      reminders: [...notes.reminders, { id: newId(), at, text: text.trim().slice(0, 80), repeat }],
    });
    setText('');
  };
  const addTodo = (e: FormEvent): void => {
    e.preventDefault();
    if (!todo.trim()) return;
    save({ todos: [...notes.todos, { id: newId(), text: todo.trim().slice(0, 40), done: false }] });
    setTodo('');
  };
  const when = (at: number): string =>
    new Date(at).toLocaleString(i18n.language === 'tr' ? 'tr-TR' : i18n.language, {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  const label = (id: string): string => {
    const a = animals.find((x) => x.id === id);
    if (!a) return id;
    const kind = packs.find((p) => p.manifest.id === a.species)?.manifest.name[lang] ?? a.species;
    return a.name ? `${a.name} (${kind})` : kind;
  };
  return (
    <div className="notes">
      <h3>{t('notes.reminders')}</h3>
      <p className="muted small">{t('notes.remindersHint')}</p>
      <form className="notes-form" onSubmit={addReminder}>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label={t('notes.time')}
          required
        />
        <input
          type="text"
          className="grow"
          value={text}
          maxLength={80}
          placeholder={t('notes.reminderPlaceholder')}
          onChange={(e) => setText(e.target.value)}
          required
        />
        <select
          value={repeat}
          aria-label={t('notes.repeat')}
          onChange={(e) => setRepeat(e.target.value as Repeat)}
        >
          {REPEATS.map((r) => (
            <option key={r} value={r}>
              {t(`notes.repeats.${r}`)}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" disabled={notes.reminders.length >= MAX_REMINDERS}>
          ＋ {t('notes.add')}
        </button>
      </form>
      <ul className="notes-list">
        {notes.reminders.map((r) => (
          <li key={r.id}>
            <span className="muted small">{when(r.at)}</span>
            <span className="grow">{r.text}</span>
            {r.repeat && r.repeat !== 'once' && (
              <span className="muted small">↻ {t(`notes.repeats.${r.repeat}`)}</span>
            )}
            <button
              className="link-btn small"
              onClick={() => save({ reminders: notes.reminders.filter((x) => x.id !== r.id) })}
            >
              {t('notes.delete')}
            </button>
          </li>
        ))}
        {!notes.reminders.length && <li className="muted small">{t('notes.noReminders')}</li>}
      </ul>

      <h3>{t('notes.todos')}</h3>
      <p className="muted small">{t('notes.todosHint')}</p>
      <form className="notes-form" onSubmit={addTodo}>
        <input
          type="text"
          className="grow"
          value={todo}
          maxLength={40}
          placeholder={t('notes.todoPlaceholder')}
          onChange={(e) => setTodo(e.target.value)}
          required
        />
        <button className="btn btn-primary" disabled={notes.todos.length >= MAX_TODOS}>
          ＋ {t('notes.add')}
        </button>
      </form>
      <ul className="notes-list">
        {notes.todos.map((d) => (
          <li key={d.id} className={d.done ? 'done' : ''}>
            <input
              type="checkbox"
              checked={d.done}
              aria-label={d.text}
              onChange={(e) =>
                save({
                  todos: notes.todos.map((x) =>
                    x.id === d.id ? { ...x, done: e.target.checked } : x,
                  ),
                })
              }
            />
            <span className="grow">{d.text}</span>
            <button
              className="link-btn small"
              onClick={() => save({ todos: notes.todos.filter((x) => x.id !== d.id) })}
            >
              {t('notes.delete')}
            </button>
          </li>
        ))}
      </ul>
      <label className="field">
        <span>{t('notes.holder')}</span>
        <select
          value={notes.signHolder ?? ''}
          onChange={(e) => save({ signHolder: e.target.value || null })}
        >
          <option value="">{t('notes.nobody')}</option>
          {animals.map((a) => (
            <option key={a.id} value={a.id}>
              {label(a.id)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
