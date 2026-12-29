const test = require('node:test');
const assert = require('node:assert/strict');
const { criarMotor } = require('../js/motor.js');

function perft(motor, prof) {
  const lista = motor.lances();
  if (prof === 1) return lista.length;
  let total = 0;
  for (const m of lista) {
    motor.fazer(m);
    total += perft(motor, prof - 1);
    motor.desfazer();
  }
  return total;
}

function jogar(motor, texto) {
  for (const t of texto.split(' ')) {
    const m = motor.lances().find((x) => motor.notacao(x) === t);
    assert.ok(m, `lance ${t} deveria ser legal`);
    motor.fazer(m);
  }
}

function em(fen) {
  const motor = criarMotor();
  motor.carregar(fen);
  return motor;
}

// Contagens de referência conhecidas: pegam erros em roque, en passant,
// promoção, cravadas e xeques.
const PERFT = [
  ['inicial', undefined, 4, 197281],
  ['roques e cravadas', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['promoções', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['promoção com captura', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
];

for (const [nome, fen, prof, esperado] of PERFT) {
  test(`contagem de lances: ${nome}`, () => {
    const motor = em(fen);
    const antes = motor.fen();
    assert.equal(perft(motor, prof), esperado);
    assert.equal(motor.fen(), antes);
  });
}

test('mate do louco', () => {
  const motor = criarMotor();
  jogar(motor, 'f3 e5 g4 Dh4#');
  assert.equal(motor.situacao(), 'mate');
});

test('empates na posição', () => {
  assert.equal(em('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').situacao(), 'afogamento');
  assert.equal(em('8/8/4k3/8/8/3NK3/8/8 w - - 0 1').situacao(), 'material');
  assert.equal(em('8/8/4k3/8/8/3RK3/8/8 w - - 100 80').situacao(), 'cinquenta');
  assert.equal(em('8/8/4k3/8/8/3PK3/8/8 w - - 0 1').situacao(), 'normal');
});

test('notação em português', () => {
  const nomes = (fen) => { const m = em(fen); return m.lances().map(m.notacao); };
  const torres = nomes('4k3/8/8/8/8/4K3/8/R6R w - - 0 1');
  assert.ok(torres.includes('Tad1') && torres.includes('Thd1'));
  const promo = nomes('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  assert.ok(promo.includes('a8=D') && promo.includes('a8=C'));
});

test('a posição se repete ao ir e voltar com os cavalos', () => {
  const motor = criarMotor();
  const chave = motor.chave();
  jogar(motor, 'Cf3 Cf6 Cg1 Cg8');
  assert.equal(motor.chave(), chave);
});

test('o computador acha mate em um e mate em dois', () => {
  const um = em('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
  assert.equal(um.nomeCasa(um.escolher({ profundidade: 3 }).para), 'a8');

  const dois = em('7k/8/8/8/8/8/R7/1R2K3 w - - 0 1');
  for (let i = 0; i < 3; i++) {
    const e = dois.escolher({ profundidade: 4, tempo: 10000 });
    dois.fazer(dois.lances().find((m) => m.de === e.de && m.para === e.para));
    if (dois.situacao() === 'mate') break;
  }
  assert.equal(dois.situacao(), 'mate');
});

test('a busca interrompida pelo tempo não altera a posição', () => {
  const motor = em(PERFT[1][1]);
  const antes = motor.fen();
  const inicio = Date.now();
  assert.ok(motor.escolher({ profundidade: 30, tempo: 200 }));
  assert.ok(Date.now() - inicio < 1500);
  assert.equal(motor.fen(), antes);
});

test('o computador evita a terceira repetição quando está ganhando', () => {
  const motor = em('7k/8/8/8/8/8/R7/1R2K3 w - - 0 1');
  const livre = motor.escolher({ profundidade: 3 });
  const m = motor.lances().find((x) => x.de === livre.de && x.para === livre.para);
  motor.fazer(m);
  const chave = motor.chave();
  motor.desfazer();
  for (let i = 0; i < 5; i++) {
    const e = motor.escolher({ profundidade: 3, repetidas: { [chave]: 2 } });
    assert.ok(e.de !== m.de || e.para !== m.para);
  }
});
