import { useEffect, useState } from 'react';
import { Drawer } from '../components/Drawer.jsx';
import { api, euro, fmtDate, getToken } from '../lib/api.js';

const metrics = [
  ['budget', 'Orçamento'],
  ['awarded', 'Adjudicado'],
  ['spent', 'Gasto'],
  ['invoiced', 'Faturado'],
  ['paid', 'Pago'],
  ['projects', 'Projetos'],
  ['workers', 'Equipa'],
  ['occurrences', 'Ocorrências'],
];
const columns = [
  ['orcamentado', 'Orç.'],
  ['adjudicado', 'Adj.'],
  ['gasto', 'Gasto'],
  ['faturado', 'Fat.'],
  ['pago', 'Pago'],
];
const button =
  'rounded border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 disabled:opacity-40';
const source = (edition) =>
  edition.source === 'fecho' ? 'Fecho de ' + fmtDate(edition.closedAt) : 'Dados atuais';

export function EditionsDrawer({ fair, fairs, canEdit, onClose }) {
  const [report, setReport] = useState(null);
  const [referenceId, setReferenceId] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [details, setDetails] = useState(null);
  const [detailsError, setDetailsError] = useState('');
  const [linkId, setLinkId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const query = new URLSearchParams({ fairId: fair.id });
  const load = (signal) => api('/editions/compare?' + query, { signal });

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setReport(data);
        setReferenceId(
          data.previousFairId || data.editions.find((item) => item.fairId !== fair.id)?.fairId || '',
        );
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [fair.id]);

  const current = report?.editions.find((item) => item.fairId === fair.id);
  const reference = report?.editions.find((item) => item.fairId === referenceId);
  const alternatives = report?.editions.filter((item) => item.fairId !== fair.id) || [];
  const currentDate = fair.eventStart || fair.buildStart;
  const candidates = (fairs || []).filter((item) => {
    const date = item.eventStart || item.buildStart;
    return (
      item.id !== fair.id &&
      !alternatives.some((other) => other.fairId === item.id) &&
      (!currentDate || !date || date < currentDate)
    );
  });

  useEffect(() => {
    setDetails(null);
    setDetailsError('');
    if (!detailsOpen || !referenceId) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ fairId: fair.id, referenceId });
    api('/editions/budget?' + params, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setDetails(data);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setDetailsError(error.message);
      });
    return () => controller.abort();
  }, [detailsOpen, fair.id, referenceId]);

  async function link() {
    setBusy('link');
    setError('');
    try {
      await api('/editions/link', { method: 'POST', json: { fairId: fair.id, previousId: linkId } });
      const data = await load();
      setReport(data);
      setReferenceId(linkId);
      setLinkId('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function download() {
    setBusy('download');
    setError('');
    try {
      query.set('referenceId', referenceId);
      const response = await fetch('/api/editions/budget.xlsx?' + query, {
        headers: { Authorization: 'Bearer ' + getToken() },
      });
      if (!response.ok) throw new Error((await response.json()).error || 'Falha ao descarregar o Excel.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'base-para-orcamento.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const rubricNames = [
    ...new Set([...(current?.rubrics || []), ...(reference?.rubrics || [])].map((row) => row.rubrica)),
  ];
  return (
    <Drawer open title="Comparar edições" subtitle={fair.name} onClose={onClose}>
      <div className="space-y-4 text-xs text-zinc-700">
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {!report && !error && <p role="status">A carregar edições…</p>}
        {report && !reference && <p>Esta feira ainda não tem outra edição associada.</p>}
        {!!alternatives.length && (
          <label className="block">
            Edição de referência
            <select
              className="mt-1 block w-full rounded border border-zinc-200 p-2"
              value={referenceId}
              onChange={(e) => setReferenceId(e.target.value)}
            >
              {alternatives.map((item) => (
                <option key={item.fairId} value={item.fairId}>
                  {item.name} · {fmtDate(item.date)}
                </option>
              ))}
            </select>
          </label>
        )}
        {current && reference && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {[reference, current].map((item) => (
                <div key={item.fairId} className="rounded border border-zinc-200 p-3">
                  <strong>{item.name}</strong>
                  <p>
                    {fmtDate(item.date)} · {source(item)}
                  </p>
                </div>
              ))}
            </div>
            <table className="w-full text-right">
              <thead>
                <tr className="border-b border-zinc-200">
                  <th className="text-left">Indicador</th>
                  <th>Referência</th>
                  <th>Atual</th>
                  <th>Diferença</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map(([key, label], index) => {
                  const fmt = index < 5 ? euro : String;
                  const delta = current[key] - reference[key];
                  return (
                    <tr key={key} className="border-b border-zinc-100">
                      <th className="py-1 text-left font-medium">{label}</th>
                      <td>{fmt(reference[key])}</td>
                      <td>{fmt(current[key])}</td>
                      <td>
                        {delta > 0 ? '+' : ''}
                        {fmt(delta)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <button className={button} disabled={!!busy} onClick={download}>
              Base para orçamento (.xlsx)
            </button>
            <button
              className={button}
              aria-expanded={detailsOpen}
              onClick={() => setDetailsOpen(!detailsOpen)}
            >
              {detailsOpen ? 'Ocultar dados da edição' : 'Ver dados da edição'}
            </button>
            {detailsOpen && (
              <div className="space-y-3">
                {detailsError && (
                  <p role="alert" className="text-red-700">
                    {detailsError}
                  </p>
                )}
                {!details && !detailsError && <p role="status">A carregar dados da referência…</p>}
                {details && (
                  <>
                    <h4 className="font-semibold">Linhas de orçamento e custos</h4>
                    {details.rows.length ? (
                      <ul className="divide-y divide-zinc-100">
                        {details.rows.map(
                          (
                            [rubric, description, supplier, quantity, unit, unitPrice, type, amount, notes],
                            index,
                          ) => (
                            <li key={index} className="py-1.5">
                              <strong>{description || rubric}</strong> · {type} · {euro(amount)}
                              <p>
                                {[
                                  rubric,
                                  supplier,
                                  quantity != null &&
                                    [quantity, unit, euro(unitPrice) + ' / unidade']
                                      .filter(Boolean)
                                      .join(' '),
                                  notes,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p>Sem linhas de orçamento ou custos.</p>
                    )}
                    <h4 className="font-semibold">Cotações de frete</h4>
                    {details.freight.length ? (
                      <ul className="divide-y divide-zinc-100">
                        {details.freight.map(
                          ([carrier, vehicle, ldm, outbound, inbound, amount, status], index) => (
                            <li key={index} className="py-1.5">
                              <strong>{carrier}</strong> · {euro(amount)} · {status}
                              <p>
                                {[
                                  vehicle,
                                  ldm > 0 && ldm + ' LDM',
                                  outbound > 0 && 'Ida ' + euro(outbound),
                                  inbound > 0 && 'Volta ' + euro(inbound),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p>Sem cotações disponíveis.</p>
                    )}
                  </>
                )}
              </div>
            )}
            <h4 className="font-semibold">Valores por rubrica</h4>
            {rubricNames.map((name) => (
              <details key={name} className="rounded border border-zinc-200 p-2">
                <summary className="cursor-pointer font-medium">{name}</summary>
                <table className="mt-2 w-full text-right">
                  <thead>
                    <tr>
                      <th>Edição</th>
                      {columns.map(([key, label]) => (
                        <th key={key}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[reference, current].map((item) => (
                      <tr key={item.fairId}>
                        <th className="text-left font-normal">{item === current ? 'Atual' : 'Referência'}</th>
                        {columns.map(([key]) => (
                          <td key={key}>
                            {euro(item.rubrics.find((row) => row.rubrica === name)?.[key] ?? 0)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            ))}
          </>
        )}
        {report && canEdit && !!candidates.length && (
          <form
            className="space-y-2 border-t border-zinc-200 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              link();
            }}
          >
            <label className="block">
              Associar edição anterior
              <select
                className="mt-1 block w-full rounded border border-zinc-200 p-2"
                value={linkId}
                onChange={(e) => setLinkId(e.target.value)}
              >
                <option value="">Escolher feira</option>
                {candidates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {fmtDate(item.eventStart || item.buildStart)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={button} disabled={!linkId || !!busy}>
              Associar edição
            </button>
          </form>
        )}
      </div>
    </Drawer>
  );
}
