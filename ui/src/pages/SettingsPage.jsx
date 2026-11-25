import { useEffect, useState, useCallback } from 'react';
import {
  HardDrive,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Upload,
  RotateCcw,
  Users,
  Plus,
  Mail,
  Send,
} from 'lucide-react';
import { fileToBase64 } from '../lib/file-base64.js';
import { api, fmtDate, setToken } from '../lib/api.js';
import { Badge } from '../components/Badge.jsx';
import { Avatar } from '../components/Avatar.jsx';
import { Drawer } from '../components/Drawer.jsx';
import { Field, Input, Select, DrawerActions } from '../components/FormFields.jsx';

export function SettingsPage({ isAdmin }) {
  const [health, setHealth] = useState(null);
  const [backups, setBackups] = useState([]);
  const [updateStatus, setUpdateStatus] = useState(null);
  const [users, setUsers] = useState([]);
  const [autoStatus, setAutoStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [msg, setMsg] = useState('');
  const [userDrawer, setUserDrawer] = useState(false);
  const [smtpDrawer, setSmtpDrawer] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError('');
    Promise.all([
      api('/health'),
      api('/backups'),
      api('/update/status'),
      isAdmin ? api('/users') : null,
      api('/automations/status'),
    ])
      .then(([h, b, u, us, au]) => {
        setHealth(h);
        setBackups(b?.items || []);
        setUpdateStatus(u);
        setUsers(us?.items || []);
        setAutoStatus(au);
      })
      .catch((error) => setLoadError(error.message))
      .finally(() => setLoading(false));
  }, [isAdmin]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleBackup() {
    setBusy(true);
    setMsg('');
    try {
      await api('/backup', { method: 'POST' });
      setMsg('Backup criado e verificado com sucesso.');
      load();
    } catch (e) {
      setMsg(`Erro ao criar backup: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(name) {
    if (
      !window.confirm(
        `Restaurar o backup "${name}"?\n\nSerá criado automaticamente um backup de segurança antes do restauro.`,
      )
    )
      return;
    setBusy(true);
    setMsg('');
    try {
      const result = await api('/backup/restore', { method: 'POST', json: { name } });
      if (result.requiresLogin) {
        setToken('');
        window.alert('Backup restaurado. A aplicação vai voltar a abrir para restabelecer a sessão.');
        window.location.reload();
        return;
      }
      setMsg(`Backup "${name}" restaurado com sucesso.`);
      load();
    } catch (e) {
      setMsg(`Erro ao restaurar: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleStageUpdate(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg('');
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error('O pacote excede o limite de 64 MB.');
      const res = await api('/update/stage', {
        method: 'POST',
        json: { fileName: file.name, dataBase64: await fileToBase64(file) },
      });
      setMsg(`Pacote v${res?.summary?.version || ''} validado e pronto a instalar.`);
      load();
    } catch (err) {
      setMsg(`Erro ao validar pacote: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleInstallUpdate() {
    if (!window.confirm('Instalar agora a atualização preparada? A aplicação irá reiniciar automaticamente.')) return;
    setBusy(true);
    setMsg('');
    try {
      await api('/update/install', { method: 'POST' });
      setMsg('Atualização iniciada. A aplicação vai reiniciar dentro de instantes…');
    } catch (err) {
      setMsg(`Erro ao iniciar atualização: ${err.message}`);
      setBusy(false);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSavingUser(true);
    try {
      await api('/users', {
        method: 'POST',
        json: {
          displayName: fd.get('displayName'),
          email: fd.get('email'),
          role: fd.get('role'),
          password: fd.get('password'),
        },
      });
      setUserDrawer(false);
      setMsg('Utilizador criado com sucesso.');
      load();
    } catch (err) {
      setMsg(`Erro ao criar utilizador: ${err.message}`);
    } finally {
      setSavingUser(false);
    }
  }

  async function handleSaveSmtp(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setMsg('');
    try {
      await api('/email/config', {
        method: 'PUT',
        json: {
          host: fd.get('host'),
          port: Number(fd.get('port') || 587),
          user: fd.get('user'),
          password: fd.get('pass') || undefined,
          from: fd.get('from').trim() || fd.get('user').trim(),
          secure: fd.get('secure') === 'on',
        },
      });
      await api('/automations/rules', {
        method: 'PUT',
        json: {
          weeklyEmail: fd.get('weeklySummaryEnabled') === 'on',
          notificationEmail: fd.get('recipients').trim(),
        },
      });
      setSmtpDrawer(false);
      setMsg('Configuração SMTP & Resumo Semanal guardada.');
      load();
    } catch (err) {
      setMsg(`Erro ao guardar SMTP: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendWeekly() {
    setBusy(true);
    setMsg('');
    try {
      const result = await api('/automations/weekly-send', { method: 'POST' });
      if (!result.sent) throw new Error(result.error || 'O resumo semanal não foi enviado.');
      setMsg('Resumo semanal enviado por email.');
      load();
    } catch (err) {
      setMsg(`Erro ao enviar resumo semanal: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
      {loadError && <div role="alert" className="mx-6 mt-4 text-sm text-red-700">{loadError}</div>}
      {msg && (
        <div role={msg.startsWith('Erro') ? 'alert' : 'status'} className={'mx-6 mt-4 px-3.5 py-2.5 rounded-md border text-[12px] flex items-center gap-2 ' + (msg.startsWith('Erro') ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200/70 text-emerald-800')}>
          {msg.startsWith('Erro') ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{msg}</span>
        </div>
      )}

      {/* System & Updates */}
      <section className="px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[14px] font-semibold text-zinc-900">Sistema & Atualizações (.slupdate)</h2>
            <p className="text-[12px] text-zinc-500 mt-0.5">
              Estado do servidor local, versão instalada e atualização direta por pacote.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {health?.version && <Badge tone="info">{health.version}</Badge>}
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Carregar .slupdate
              <input type="file" accept=".slupdate" disabled={busy || !isAdmin} onChange={handleStageUpdate} className="hidden" />
            </label>
          </div>
        </div>

        {updateStatus?.staged?.summary && (
          <div className="mt-3 p-3.5 rounded-lg bg-blue-50/70 border border-blue-200/80 flex items-center justify-between gap-4">
            <div className="text-[12.5px]">
              <div className="font-semibold text-blue-950">
                Atualização v{updateStatus.staged.summary.version} pronta a instalar
              </div>
              <div className="text-[11.5px] text-blue-800/80 mt-0.5">
                {updateStatus.staged.originalName} · {updateStatus.staged.summary.fileCount} ficheiros validados
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy || !isAdmin}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api('/update/clear', { method: 'POST' });
                    setMsg('');
                    load();
                  } catch (error) {
                    setMsg('Erro ao limpar a atualização: ' + error.message);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-2.5 py-1.5 rounded-md border border-blue-200 text-[12px] text-blue-800 hover:bg-blue-100 cursor-pointer"
              >
                Limpar
              </button>
              <button
                type="button"
                disabled={busy || !isAdmin}
                onClick={handleInstallUpdate}
                className="px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
              >
                Instalar Atualização
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-3 border border-zinc-200/80 rounded-lg divide-x divide-zinc-200/80 bg-zinc-50/40">
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Base de Dados</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5 uppercase">
              {health?.database || 'SQLite'}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Modo</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5">
              {health?.desktop ? 'Desktop Local' : 'Servidor Rede'}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-zinc-500">Armazenamento</div>
            <div className="text-[13.5px] font-semibold text-zinc-900 mt-0.5">Ficheiros locais</div>
          </div>
        </div>

        {(health?.network || []).length > 0 && (
          <div className="mt-3 text-[12px] text-zinc-500 flex flex-wrap items-center gap-2">
            <span>Endereços na rede local:</span>
            {health.network.map((u) => (
              <code key={u} className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 text-[11.5px]">
                {u}
              </code>
            ))}
          </div>
        )}
      </section>

      {/* Backups & Restore */}
      <section className="px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-zinc-500" />
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-900">Cópias de Segurança & Restauro</h2>
              <p className="text-[12px] text-zinc-500">Backups automáticos diários verificados por integridade.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy || !isAdmin}
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 text-white text-[12px] font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            {busy ? 'A processar…' : 'Criar Backup Agora'}
          </button>
        </div>

        <div className="mt-4 border border-zinc-200/80 rounded-lg overflow-hidden">
          {loading ? (
            <div className="p-4 text-[12px] text-zinc-400">A carregar backups…</div>
          ) : !backups.length ? (
            <div className="p-4 text-[12px] text-zinc-400">Ainda não existem backups registados.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-zinc-50 border-b border-zinc-200/70 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-2 pl-4 font-medium">Backup</th>
                  <th className="py-2 px-3 font-medium">Motivo</th>
                  <th className="py-2 px-3 font-medium">Data</th>
                  <th className="py-2 pr-4 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {backups.slice(0, 10).map((b) => (
                  <tr key={b.name} className="hover:bg-zinc-50/70">
                    <td className="py-2 pl-4 font-medium text-zinc-800 tabular-nums">{b.name}</td>
                    <td className="py-2 px-3 text-zinc-500">{b.reason || 'auto'}</td>
                    <td className="py-2 px-3 text-zinc-500 tabular-nums">{fmtDate(b.createdAt)}</td>
                    <td className="py-2 pr-4 text-right">
                      <button
                        type="button"
                        disabled={busy || !isAdmin}
                        onClick={() => handleRestore(b.name)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-200 text-[11px] text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restaurar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Users */}
      <section className="px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-zinc-500" />
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-900">Utilizadores</h2>
              <p className="text-[12px] text-zinc-500">Contas com acesso ao Stand Logistics na rede local.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => setUserDrawer(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Utilizador
          </button>
        </div>

        <div className="mt-4 border border-zinc-200/80 rounded-lg overflow-hidden">
          {!users.length ? (
            <div className="p-4 text-[12px] text-zinc-400">Sem utilizadores registados.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-zinc-50 border-b border-zinc-200/70 text-[11px] text-zinc-500">
                <tr>
                  <th className="py-2 pl-4 font-medium">Nome</th>
                  <th className="py-2 px-3 font-medium">Email</th>
                  <th className="py-2 px-3 font-medium">Perfil</th>
                  <th className="py-2 pr-4 font-medium text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50/70">
                    <td className="py-2 pl-4 font-medium text-zinc-800">
                      <div className="flex items-center gap-2">
                        <Avatar name={u.displayName || u.email} />
                        <span>{u.displayName || '—'}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-zinc-600">{u.email}</td>
                    <td className="py-2 px-3">
                      <Badge tone={u.role === 'admin' ? 'info' : 'muted'}>{u.role || 'user'}</Badge>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      <Badge tone={u.active !== false ? 'ok' : 'muted'}>
                        {u.active !== false ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Email (SMTP) & Weekly Summary */}
      <section className="px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-zinc-500" />
            <div>
              <h2 className="text-[14px] font-semibold text-zinc-900">Email (SMTP) & Resumo Semanal</h2>
              <p className="text-[12px] text-zinc-500">
                Envio automático do resumo operacional semanal e alertas por email.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={autoStatus?.smtp?.configured ? 'ok' : 'muted'}>
              {autoStatus?.smtp?.configured ? `SMTP: ${autoStatus.smtp.host}` : 'SMTP por configurar'}
            </Badge>
            {autoStatus?.smtp?.configured && (
              <button
                type="button"
                disabled={busy || !isAdmin}
                onClick={handleSendWeekly}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Enviar Resumo Agora
              </button>
            )}
            <button
              type="button"
              disabled={!isAdmin}
              onClick={() => setSmtpDrawer(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 bg-white text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
            >
              Configurar SMTP
            </button>
          </div>
        </div>
      </section>

      {/* Classic fallback */}
      <section className="px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-zinc-500" />
          <div>
            <h2 className="text-[13.5px] font-semibold text-zinc-900">Vista Clássica (Legada)</h2>
            <p className="text-[12px] text-zinc-500">
              Acesso opcional à interface anterior para utilitários específicos (ex.: configuração SMTP).
            </p>
          </div>
        </div>
        <a
          href="/classic.html"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-200 text-[12px] font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
        >
          Abrir Vista Clássica
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </section>

      <Drawer open={smtpDrawer} title="Configurar Email (SMTP) & Resumo Semanal" onClose={() => setSmtpDrawer(false)}>
        <form onSubmit={handleSaveSmtp} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Field label="Servidor SMTP" required>
                <Input name="host" required defaultValue={autoStatus?.smtp?.host || ''} placeholder="smtp.office365.com" />
              </Field>
            </div>
            <Field label="Porta">
              <Input type="number" name="port" min={1} max={65535} defaultValue={autoStatus?.smtp?.port || 587} />
            </Field>
          </div>
          <Field label="Utilizador / Email de envio" required>
            <Input name="user" required defaultValue={autoStatus?.smtp?.user || ''} placeholder="operacoes@empresa.pt" />
          </Field>
          <Field label="Palavra-passe SMTP" hint="Deixa em branco para manter a atual">
            <Input type="password" name="pass" placeholder="••••••••" />
          </Field>
          <Field label="Remetente (From)">
            <Input name="from" defaultValue={autoStatus?.smtp?.from || ''} placeholder="Stand Logistics <operacoes@empresa.pt>" />
          </Field>
          <Field label="Destinatários do Resumo Semanal (separados por vírgula)">
            <Input
              name="recipients"
              defaultValue={autoStatus?.rules?.notificationEmail || ''}
              placeholder="direcao@empresa.pt, logistica@empresa.pt"
            />
          </Field>
          <div className="space-y-2 pt-1 text-[12.5px] text-zinc-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" name="secure" defaultChecked={!!autoStatus?.smtp?.secure} />
              Usar SSL/TLS direto (porta 465)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="weeklySummaryEnabled"
                defaultChecked={!!autoStatus?.rules?.weeklyEmail}
              />
              Ativar envio automático do resumo semanal
            </label>
          </div>
          <DrawerActions onCancel={() => setSmtpDrawer(false)} saving={busy} submitLabel="Guardar SMTP" />
        </form>
      </Drawer>

      <Drawer open={userDrawer} title="Novo Utilizador" onClose={() => setUserDrawer(false)}>
        <form onSubmit={handleCreateUser} className="space-y-3">
          <Field label="Nome" required>
            <Input name="displayName" required placeholder="Ex: Marta Lopes" />
          </Field>
          <Field label="Email" required>
            <Input type="email" name="email" required placeholder="marta@empresa.pt" />
          </Field>
          <Field label="Perfil">
            <Select name="role" defaultValue="editor">
              <option value="admin">Administrador</option>
              <option value="editor">Editor</option>
              <option value="viewer">Leitura</option>
            </Select>
          </Field>
          <Field label="Palavra-passe (mín. 10 caracteres)" required>
            <Input type="password" name="password" required minLength={10} placeholder="••••••••••" />
          </Field>
          <DrawerActions onCancel={() => setUserDrawer(false)} saving={savingUser} submitLabel="Criar Utilizador" />
        </form>
      </Drawer>
    </div>
  );
}
