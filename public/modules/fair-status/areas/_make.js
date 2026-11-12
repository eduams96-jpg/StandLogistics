// Construtor de pendências de uma área: fixa área, fase e destino; cada chamada só dá texto, gravidade e prazo.
export const maker =
  (area, fase, abrir) =>
  (texto, gravidade = 'atencao', prazo = '', extra = {}) => ({
    area,
    fase,
    texto,
    prazo,
    gravidade,
    abrir,
    ...extra,
  });
