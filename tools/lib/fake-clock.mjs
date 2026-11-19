// Relógio determinístico para o servidor da fotografia (node --import tools/lib/fake-clock.mjs ...).
// Parte da hora real do arranque (o "hoje" continua certo), mas só avança 1 ms por leitura: as
// ordenações por carimbo de tempo deixam de depender de empates de milissegundos entre execuções.
const RealDate = Date;
let current = RealDate.now();
const tick = () => ++current;

class FakeDate extends RealDate {
  constructor(...a) {
    if (a.length === 0) super(tick());
    else super(...a);
  }
  static now() {
    return tick();
  }
}

globalThis.Date = FakeDate;
