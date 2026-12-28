import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AccountStatus, CloudError } from '@core/cloud';
import { bridge } from '../bridge';

type Res = { ok: true } | { ok: false; error: CloudError };

/** Sign in / sign up with email + password, and back up or restore everything. */
export function AccountSection() {
  const { t, i18n } = useTranslation();
  const [st, setSt] = useState<AccountStatus | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = (): void => void bridge.invoke('account:status').then(setSt);
  useEffect(refresh, []);
  const run = (p: Promise<Res>, okText: string): void => {
    setBusy(true);
    setMsg(null);
    void p
      .then((r) => {
        setMsg(
          r.ok ? { ok: true, text: okText } : { ok: false, text: t(`account.err.${r.error}`) },
        );
        if (r.ok) setPassword('');
        refresh();
      })
      .catch(() => setMsg({ ok: false, text: t('account.err.other') }))
      .finally(() => setBusy(false));
  };
  const valid = /^\S+@\S+\.\S+$/.test(email) && password.length >= 6;
  return (
    <>
      <h3>{t('account.title')}</h3>
      <p className="muted small">{t('account.hint')}</p>
      {st?.email ? (
        <div className="account">
          <span>
            {t('account.signedIn')} <strong>{st.email}</strong>
          </span>
          <span className="muted small">
            {st.backupAt
              ? t('account.lastBackup', {
                  when: new Date(st.backupAt).toLocaleString(i18n.language),
                })
              : t('account.noBackup')}
          </span>
          {st.conflict && <p className="small err">{t('account.conflict')}</p>}
          <div className="account-actions">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => run(bridge.invoke('account:backup'), t('account.backedUp'))}
            >
              ☁ {t('account.backup')}
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                if (!sure) return setSure(true);
                setSure(false);
                run(bridge.invoke('account:restore'), t('account.restoring'));
              }}
            >
              {sure ? t('account.restoreConfirm') : t('account.restore')}
            </button>
            <button
              className="link-btn small"
              disabled={busy}
              onClick={() => void bridge.invoke('account:sign-out').then(setSt)}
            >
              {t('account.signOut')}
            </button>
            <button
              className="link-btn small err"
              disabled={busy}
              onClick={() => setWord(word === null ? '' : null)}
            >
              {t('account.delete')}
            </button>
          </div>
          {word !== null && (
            <form
              className="account"
              onSubmit={(e) => {
                e.preventDefault();
                if (word.trim().toLowerCase() !== st.email?.toLowerCase()) return;
                setWord(null);
                run(bridge.invoke('account:delete'), t('account.deleted'));
              }}
            >
              <p className="small">{t('account.deleteHint')}</p>
              <input
                type="text"
                autoComplete="off"
                placeholder={st.email}
                aria-label={t('account.email')}
                value={word}
                onChange={(e) => setWord(e.target.value)}
              />
              <button
                className="btn"
                type="submit"
                disabled={busy || word.trim().toLowerCase() !== st.email.toLowerCase()}
              >
                {t('account.deleteConfirm')}
              </button>
            </form>
          )}
        </div>
      ) : (
        <form
          className="account"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid)
              run(bridge.invoke('account:sign-in', { email, password }), t('account.welcome'));
          }}
        >
          <input
            type="email"
            autoComplete="email"
            placeholder={t('account.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="password"
            autoComplete="current-password"
            placeholder={t('account.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="account-actions">
            <button className="btn btn-primary" type="submit" disabled={busy || !valid}>
              {t('account.signIn')}
            </button>
            <button
              className="btn"
              type="button"
              disabled={busy || !valid}
              onClick={() =>
                run(bridge.invoke('account:sign-up', { email, password }), t('account.created'))
              }
            >
              {t('account.signUp')}
            </button>
          </div>
        </form>
      )}
      {msg && <p className={`small ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</p>}
    </>
  );
}
