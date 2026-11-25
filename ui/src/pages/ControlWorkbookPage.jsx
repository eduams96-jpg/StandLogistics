import { useEffect, useMemo, useState } from 'react';
import { api, euro, fmtDate } from '../lib/api.js';
import { fileToBase64 } from '../lib/file-base64.js';

const tabs = { agenda: 'Agenda logística', payments: 'Pagamentos pendentes', quotes: 'Transportes' };
const button =
  'rounded border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 disabled:opacity-40';
const input = 'rounded border border-zinc-200 bg-white px-2 py-1.5 text-xs';
const statuses = ['Por confirmar', 'Pendente', 'Pago', 'Cancelado'];
const summary = (row) => row.subject || row.service || row.supplier;
const dateOf = (row) => row.eventDate || row.dueDate || '';
const money = (row) => (row.amount == null ? row.marker || '—' : euro(row.amount));
const overdue = (row, today) => row.status === 'Pendente' && row.dueDate && row.dueDate < today;

function Preview({ preview, onConfirm, onClose, busy }) {
  const [links, setLinks] = useState({});
  const [excluded, setExcluded] = useState(new Set());
  const [scope, setScope] = useState('all');
  const keys = [
    ...new Map(preview.rows.filter((row) => !row.imported).map((row) => [row.matchKey, row.fairIds])),
  ];
  const selected = preview.rows.filter(
    (row) =>
      !row.imported && !row.issue && !excluded.has(row.id) && (links[row.matchKey] || row.fairIds).length,
  );
  const selectedIds = new Set(selected.map((row) => row.id));
  const rows = preview.rows.filter((row) => scope === 'all' || row.group === scope);
  return (
    <section className="space-y-3 rounded border border-zinc-200 p-3">
      <h2 className="font-medium">Pré-visualização da importação</h2>
      <p>
        Associa as designações às feiras. Os pagamentos conjuntos podem ter várias feiras associadas. Os
        registos com dados em falta ficam na pré-visualização.
      </p>
      <details open={keys.some(([, ids]) => !ids.length)}>
        <summary className="cursor-pointer">Correspondências de feiras</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {keys.map(([name, ids]) => (
            <label key={name} className="block">
              {name}
              <select
                multiple
                className={input + ' block w-full'}
                size={2}
                value={links[name] || ids}
                onChange={(e) =>
                  setLinks({ ...links, [name]: Array.from(e.target.selectedOptions, (item) => item.value) })
                }
              >
                {preview.fairs.map((fair) => (
                  <option key={fair.id} value={fair.id}>
                    {fair.name} · {fmtDate(fair.eventStart)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>
      <label>
        Folha{' '}
        <select className={input} value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">Todas</option>
          {Object.entries(tabs).map(([key, value]) => (
            <option key={key} value={key}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th>Importar</th>
              <th>Origem</th>
              <th>Feira</th>
              <th>Registo</th>
              <th>Valor/data</th>
              <th>Validação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const canSelect =
                !row.imported && !row.issue && (links[row.matchKey] || row.fairIds).length > 0;
              return (
                <tr key={row.id} className="border-t border-zinc-100">
                  <td>
                    <input
                      type="checkbox"
                      aria-label={'Importar ' + row.sheet + ' ' + row.sourceCell}
                      checked={selectedIds.has(row.id)}
                      disabled={!canSelect || busy}
                      onChange={(e) =>
                        setExcluded((current) => {
                          const next = new Set(current);
                          if (e.target.checked) next.delete(row.id);
                          else next.add(row.id);
                          return next;
                        })
                      }
                    />
                  </td>
                  <td>
                    {row.sheet} · {row.sourceCell}
                    {row.hidden ? ' (oculta)' : ''}
                    {row.visualMark && ' · ' + row.visualMark}
                  </td>
                  <td>{row.fairName}</td>
                  <td>{summary(row)}</td>
                  <td>{row.group === 'agenda' ? fmtDate(dateOf(row)) : money(row)}</td>
                  <td>
                    {row.imported
                      ? 'Já importado'
                      : row.issue || (canSelect ? 'Pronto' : 'Feira por associar')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        <button
          className={button}
          disabled={busy || !selected.length}
          onClick={() => onConfirm(links, [...selectedIds])}
        >
          Importar {selected.length} registos
        </button>
        <button className={button} disabled={busy} onClick={onClose}>
          Fechar pré-visualização
        </button>
      </div>
    </section>
  );
}

function QuoteGrid({ rows }) {
  const suppliers = [...new Set(rows.map((row) => row.supplier))];
  const groups = new Map();
  for (const row of rows) {
    const key = row.year + ' · ' + row.fairName;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return (
    <div className="overflow-auto">
      <table className="w-full text-left">
        <thead>
          <tr>
            <th>Feira</th>
            {suppliers.map((supplier) => (
              <th key={supplier} className="p-2">
                {supplier}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...groups].map(([key, group]) => (
            <tr key={key} className="border-t border-zinc-100">
              <th className="p-2 font-medium">{key}</th>
              {suppliers.map((supplier) => (
                <td className="p-2" key={supplier}>
                  {group
                    .filter((row) => row.supplier === supplier)
                    .map((row) => (
                      <div
                        key={row.id}
                        title={
                          (row.formula ? '=' + row.formula + ' · ' : '') + row.sheet + ' ' + row.sourceCell
                        }
                      >
                        {money(row)}
                        {row.visualMark && ' · ' + row.visualMark}
                        {row.status && ' · ' + row.status}
                        <span className="block text-[10px] text-zinc-500">{row.sheet}</span>
                      </div>
                    ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ControlWorkbookPage({ canEdit }) {
  const [active, setActive] = useState('agenda');
  const [data, setData] = useState(null);
  const [preview, setPreview] = useState(null);
  const [encoded, setEncoded] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [includeHidden, setIncludeHidden] = useState(false);
  const [kind, setKind] = useState('');
  const [origin, setOrigin] = useState('');
  const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
  const load = () => api('/control').then(setData);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(
    () =>
      (data?.[active] || [])
        .filter(
          (row) =>
            (includeHidden || !row.hidden) &&
            (active !== 'agenda' || !kind || row.kind === kind) &&
            (!origin || (row.sheet === 'Stand Logistics') === (origin === 'native')) &&
            (!onlyPending || active !== 'payments' || row.status === 'Pendente') &&
            [row.fairName, summary(row), row.route, row.notes, row.agency]
              .join(' ')
              .toLowerCase()
              .includes(filter.toLowerCase()),
        )
        .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || summary(a).localeCompare(summary(b))),
    [data, active, filter, onlyPending, includeHidden, origin, kind],
  );

  return (
    <div className="flex-1 overflow-auto p-5 text-sm text-zinc-800">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Controlo de feiras</h1>
        {canEdit && (
          <label className={button}>
            Selecionar Controlo.xlsx
            <input
              type="file"
              accept=".xlsx"
              className="ml-2 text-xs"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files[0];
                e.target.value = '';
                if (!file) return;
                run(async () => {
                  if (file.size > 5 * 1024 * 1024) throw new Error('O Excel excede 5 MiB.');
                  const dataBase64 = await fileToBase64(file);
                  setPreview(await api('/control/preview', { method: 'POST', json: { dataBase64 } }));
                  setEncoded(dataBase64);
                });
              }}
            />
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="my-3 text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="my-3">
          {notice}
        </p>
      )}
      {busy && (
        <p role="status" className="my-3">
          A processar…
        </p>
      )}
      {preview && (
        <div className="my-3">
          <Preview
            key={encoded}
            preview={preview}
            busy={busy}
            onClose={() => {
              setPreview(null);
              setEncoded('');
            }}
            onConfirm={(matches, selectedIds) =>
              run(async () => {
                const result = await api('/control/import', {
                  method: 'POST',
                  json: { dataBase64: encoded, matches, selectedIds },
                });
                setNotice(result.created + ' importados · ' + result.skipped + ' já existentes.');
                setPreview(null);
                setEncoded('');
                await load();
              })
            }
          />
        </div>
      )}
      <nav className="my-3 flex flex-wrap gap-2" aria-label="Vistas de controlo">
        {Object.entries(tabs).map(([key, label]) => (
          <button key={key} className={button} aria-pressed={active === key} onClick={() => setActive(key)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="my-3 flex flex-wrap items-center gap-3 text-xs">
        <input
          type="search"
          className={input}
          placeholder="Pesquisar feira ou registo"
          aria-label="Pesquisar registos"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={includeHidden}
            onChange={(e) => setIncludeHidden(e.target.checked)}
          />{' '}
          Incluir linhas ocultas no Excel
        </label>
        {active === 'payments' && (
          <label>
            <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} />{' '}
            Só pagamentos pendentes
          </label>
        )}
        <label>
          Origem{' '}
          <select className={input} value={origin} onChange={(e) => setOrigin(e.target.value)}>
            <option value="">Todas</option>
            <option value="native">Stand Logistics</option>
            <option value="excel">Excel importado</option>
          </select>
        </label>
        {active === 'agenda' && (
          <>
            <label>
              Tipo{' '}
              <select className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Todos</option>
                {['Passageiro', 'Camião', 'Carrinha'].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <button
              className={button}
              disabled={busy || !rows.some((row) => row.kind === 'Passageiro')}
              onClick={() =>
                run(async () => {
                  const agencies = new Map();
                  for (const row of rows.filter((item) => item.kind === 'Passageiro')) {
                    const key = row.agency || 'Agência por indicar';
                    if (!agencies.has(key)) agencies.set(key, []);
                    agencies
                      .get(key)
                      .push(
                        [row.subject, row.fairName, fmtDate(row.eventDate), row.route, row.time, row.luggage]
                          .filter(Boolean)
                          .join(' · '),
                      );
                  }
                  await navigator.clipboard.writeText(
                    [...agencies].map(([key, lines]) => [key, ...lines].join('\n')).join('\n\n'),
                  );
                  setNotice('Lista de passageiros copiada por agência.');
                })
              }
            >
              Copiar lista para agências
            </button>
          </>
        )}
        <span>{rows.length} registos</span>
        {active === 'payments' && (
          <strong>{rows.filter((row) => overdue(row, today)).length} vencidos</strong>
        )}
      </div>
      {active === 'quotes' && !!rows.length && <QuoteGrid rows={rows} />}
      {active !== 'quotes' && !!rows.length && (
        <div className="overflow-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th>Data</th>
                <th>Feira</th>
                <th>Registo</th>
                <th>Detalhe</th>
                <th>{active === 'payments' ? 'Estado' : 'Agência / Check-in'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-zinc-100">
                  <td className="p-2">{fmtDate(dateOf(row))}</td>
                  <td>{row.fairName}</td>
                  <td>
                    {summary(row)}
                    <span className="block text-[10px] text-zinc-500">{row.sheet}</span>
                  </td>
                  <td className="p-2">
                    {active === 'payments' ? (
                      <>
                        {euro(row.amount)}{' '}
                        {row.paymentDetails && (
                          <details>
                            <summary>Dados de pagamento</summary>
                            {row.paymentDetails}
                          </details>
                        )}
                      </>
                    ) : (
                      [row.kind, row.route, row.time, row.luggage].filter(Boolean).join(' · ')
                    )}
                    {row.notes && <p className="text-zinc-600">{row.notes}</p>}
                  </td>
                  <td className="p-2">
                    {active === 'payments' ? (
                      <>
                        {canEdit ? (
                          <select
                            className={input}
                            disabled={busy}
                            aria-label={'Estado de ' + summary(row)}
                            value={row.status}
                            onChange={(e) => {
                              const status = e.target.value;
                              run(async () => {
                                await api('/control/payments/' + encodeURIComponent(row.id), {
                                  method: 'PATCH',
                                  json: { status },
                                });
                                await load();
                              });
                            }}
                          >
                            {statuses.map((status) => (
                              <option key={status}>{status}</option>
                            ))}
                          </select>
                        ) : (
                          row.status
                        )}
                        {overdue(row, today) && (
                          <span className="ml-2 font-semibold text-red-700">Vencido</span>
                        )}
                      </>
                    ) : (
                      [row.agency, row.checkInDate && 'Check-in ' + fmtDate(row.checkInDate)]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && !rows.length && <p className="text-zinc-500">Sem registos para estes filtros.</p>}
    </div>
  );
}
