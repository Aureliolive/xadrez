/*
 * Motor de xadrez: regras completas e busca do computador.
 *
 * Tudo fica dentro de uma única função sem dependências externas, para que o
 * mesmo código rode na página, em um Web Worker (criado a partir do texto da
 * função, o que funciona até abrindo o arquivo direto do disco) e no Node.
 *
 * Tabuleiro no formato 0x88: casa = linha * 16 + coluna, com a linha 0 sendo a
 * oitava fileira. Peças brancas são positivas e pretas, negativas.
 */
function criarMotor() {
  'use strict';

  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const LETRAS = ' pnbrqk';
  const LETRAS_PT = ['', '', 'C', 'B', 'T', 'D', 'R'];
  const INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const DIAGONAIS = [-17, -15, 15, 17];
  const RETAS = [-16, -1, 1, 16];
  const TODAS = DIAGONAIS.concat(RETAS);
  const SALTOS = [-33, -31, -18, -14, 14, 18, 31, 33];

  // Direitos de roque: 1 = brancas curto, 2 = brancas longo, 4 e 8 = pretas.
  const A8 = 0, E8 = 4, H8 = 7, A1 = 112, E1 = 116, H1 = 119;
  const PERDE_ROQUE = { [E1]: 3, [H1]: 1, [A1]: 2, [E8]: 12, [H8]: 4, [A8]: 8 };

  let tab, vez, roque, ep, meio, numero, reis, pilha;

  function nomeCasa(s) { return 'abcdefgh'[s & 7] + (8 - (s >> 4)); }
  function lerCasa(n) { return (8 - Number(n[1])) * 16 + 'abcdefgh'.indexOf(n[0]); }

  function carregar(fen) {
    const [pecas, cor, direitos, passant, m, n] = (fen || INICIAL).split(' ');
    tab = new Array(128).fill(0);
    reis = { 1: -1, [-1]: -1 };
    pilha = [];
    pecas.split('/').forEach((linha, l) => {
      let c = 0;
      for (const ch of linha) {
        if (ch >= '1' && ch <= '8') { c += Number(ch); continue; }
        const tipo = LETRAS.indexOf(ch.toLowerCase());
        const lado = ch === ch.toLowerCase() ? -1 : 1;
        const s = l * 16 + c;
        tab[s] = tipo * lado;
        if (tipo === K) reis[lado] = s;
        c++;
      }
    });
    vez = cor === 'b' ? -1 : 1;
    roque = 0;
    if (direitos.includes('K')) roque |= 1;
    if (direitos.includes('Q')) roque |= 2;
    if (direitos.includes('k')) roque |= 4;
    if (direitos.includes('q')) roque |= 8;
    ep = passant && passant !== '-' ? lerCasa(passant) : -1;
    meio = Number(m) || 0;
    numero = Number(n) || 1;
  }

  function textoPecas() {
    const linhas = [];
    for (let l = 0; l < 8; l++) {
      let t = '', vazias = 0;
      for (let c = 0; c < 8; c++) {
        const p = tab[l * 16 + c];
        if (!p) { vazias++; continue; }
        if (vazias) { t += vazias; vazias = 0; }
        const letra = LETRAS[Math.abs(p)];
        t += p > 0 ? letra.toUpperCase() : letra;
      }
      linhas.push(t + (vazias || ''));
    }
    return linhas.join('/');
  }

  function textoRoque() {
    return ((roque & 1 ? 'K' : '') + (roque & 2 ? 'Q' : '') +
            (roque & 4 ? 'k' : '') + (roque & 8 ? 'q' : '')) || '-';
  }

  function fen() {
    return [textoPecas(), vez > 0 ? 'w' : 'b', textoRoque(),
      ep < 0 ? '-' : nomeCasa(ep), meio, numero].join(' ');
  }

  // Identifica a posição para a regra de repetição. A casa de en passant só
  // conta quando a captura é realmente possível.
  function chave() {
    const passant = ep >= 0 && lances().some((m) => m.passant);
    return [textoPecas(), vez, textoRoque(), passant ? nomeCasa(ep) : '-'].join(' ');
  }

  function atacada(s, por) {
    // Peões brancos sobem (linha diminui), logo atacam a partir de s+15 e s+17.
    const a = s + 15 * por, b = s + 17 * por;
    if (!(a & 0x88) && tab[a] === P * por) return true;
    if (!(b & 0x88) && tab[b] === P * por) return true;
    for (const d of SALTOS) {
      const t = s + d;
      if (!(t & 0x88) && tab[t] === N * por) return true;
    }
    for (let i = 0; i < 8; i++) {
      const d = TODAS[i], deslizante = i < 4 ? B : R;
      let t = s + d, perto = true;
      while (!(t & 0x88)) {
        const p = tab[t] * por;
        if (p) {
          if (p === Q || p === deslizante || (perto && p === K)) return true;
          break;
        }
        t += d;
        perto = false;
      }
    }
    return false;
  }

  function emXeque(lado) {
    const l = lado || vez;
    return atacada(reis[l], -l);
  }

  function pseudoLances(soCapturas) {
    const lista = [];
    const somar = (de, para, captura, promo, passant, tipoRoque) => {
      lista.push({ de, para, peca: tab[de], captura, promo: promo || 0,
        passant: !!passant, roque: tipoRoque || 0 });
    };
    const peao = (de, para, captura) => {
      const l = para >> 4;
      if (l === 0 || l === 7) for (const p of [Q, R, B, N]) somar(de, para, captura, p);
      else somar(de, para, captura);
    };

    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const tipo = tab[s] * vez;
      if (tipo <= 0) continue;

      if (tipo === P) {
        const frente = s - 16 * vez;
        const l = s >> 4;
        if (!(frente & 0x88) && !tab[frente]) {
          const vaiPromover = (frente >> 4) === 0 || (frente >> 4) === 7;
          if (!soCapturas || vaiPromover) peao(s, frente, 0);
          const duas = s - 32 * vez;
          if (!soCapturas && l === (vez > 0 ? 6 : 1) && !tab[duas]) somar(s, duas, 0);
        }
        for (const d of [-1, 1]) {
          const t = frente + d;
          if (t & 0x88) continue;
          if (tab[t] * vez < 0) peao(s, t, tab[t]);
          else if (t === ep) somar(s, t, -vez * P, 0, true);
        }
      } else if (tipo === N || tipo === K) {
        for (const d of tipo === N ? SALTOS : TODAS) {
          const t = s + d;
          if (t & 0x88) continue;
          if (tab[t] * vez < 0 || (!tab[t] && !soCapturas)) somar(s, t, tab[t]);
        }
      } else {
        const dirs = tipo === B ? DIAGONAIS : tipo === R ? RETAS : TODAS;
        for (const d of dirs) {
          for (let t = s + d; !(t & 0x88); t += d) {
            if (!tab[t]) { if (!soCapturas) somar(s, t, 0); continue; }
            if (tab[t] * vez < 0) somar(s, t, tab[t]);
            break;
          }
        }
      }
    }

    if (!soCapturas) {
      const curto = vez > 0 ? 1 : 4, longo = vez > 0 ? 2 : 8;
      const e = vez > 0 ? E1 : E8;
      if ((roque & (curto | longo)) && !atacada(e, -vez)) {
        if ((roque & curto) && !tab[e + 1] && !tab[e + 2] && !atacada(e + 1, -vez)) {
          somar(e, e + 2, 0, 0, false, 1);
        }
        if ((roque & longo) && !tab[e - 1] && !tab[e - 2] && !tab[e - 3] && !atacada(e - 1, -vez)) {
          somar(e, e - 2, 0, 0, false, 2);
        }
      }
    }
    return lista;
  }

  function fazer(m) {
    pilha.push({ m, roque, ep, meio });
    tab[m.de] = 0;
    if (m.passant) tab[m.para + 16 * vez] = 0;
    tab[m.para] = m.promo ? m.promo * vez : m.peca;
    if (m.roque === 1) { tab[m.para - 1] = tab[m.para + 1]; tab[m.para + 1] = 0; }
    if (m.roque === 2) { tab[m.para + 1] = tab[m.para - 2]; tab[m.para - 2] = 0; }
    const tipo = m.peca * vez;
    if (tipo === K) reis[vez] = m.para;
    if (roque) roque &= ~((PERDE_ROQUE[m.de] || 0) | (PERDE_ROQUE[m.para] || 0));
    ep = tipo === P && Math.abs(m.para - m.de) === 32 ? (m.de + m.para) / 2 : -1;
    meio = tipo === P || m.captura ? 0 : meio + 1;
    if (vez < 0) numero++;
    vez = -vez;
  }

  function desfazer() {
    const h = pilha.pop();
    if (!h) return null;
    const m = h.m;
    vez = -vez;
    if (vez < 0) numero--;
    if (m.roque === 1) { tab[m.para + 1] = tab[m.para - 1]; tab[m.para - 1] = 0; }
    if (m.roque === 2) { tab[m.para - 2] = tab[m.para + 1]; tab[m.para + 1] = 0; }
    tab[m.de] = m.peca;
    tab[m.para] = m.passant ? 0 : m.captura;
    if (m.passant) tab[m.para + 16 * vez] = m.captura;
    if (m.peca * vez === K) reis[vez] = m.de;
    roque = h.roque; ep = h.ep; meio = h.meio;
    return m;
  }

  function lances() {
    return pseudoLances(false).filter((m) => {
      fazer(m);
      const legal = !atacada(reis[-vez], vez);
      desfazer();
      return legal;
    });
  }

  function materialInsuficiente() {
    let cavalos = 0;
    const bispos = [];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = Math.abs(tab[s]);
      if (!t || t === K) continue;
      if (t === N) cavalos++;
      else if (t === B) bispos.push(((s >> 4) + (s & 7)) & 1);
      else return false;
    }
    if (cavalos + bispos.length <= 1) return true;
    return cavalos === 0 && bispos.every((cor) => cor === bispos[0]);
  }

  // Resultado da posição atual (a repetição depende do histórico da partida).
  function situacao() {
    if (!lances().length) return emXeque() ? 'mate' : 'afogamento';
    if (materialInsuficiente()) return 'material';
    if (meio >= 100) return 'cinquenta';
    return emXeque() ? 'xeque' : 'normal';
  }

  // Notação algébrica em português (R, D, T, B, C).
  function notacao(m) {
    let t;
    if (m.roque) t = m.roque === 1 ? 'O-O' : 'O-O-O';
    else {
      const tipo = Math.abs(m.peca);
      t = LETRAS_PT[tipo];
      if (tipo === P) { if (m.captura) t += nomeCasa(m.de)[0]; }
      else {
        const outros = lances().filter((o) => o.peca === m.peca && o.para === m.para && o.de !== m.de);
        if (outros.length) {
          const mesmaColuna = outros.some((o) => (o.de & 7) === (m.de & 7));
          const mesmaLinha = outros.some((o) => (o.de >> 4) === (m.de >> 4));
          const casa = nomeCasa(m.de);
          t += !mesmaColuna ? casa[0] : !mesmaLinha ? casa[1] : casa;
        }
      }
      if (m.captura) t += 'x';
      t += nomeCasa(m.para);
      if (m.promo) t += '=' + LETRAS_PT[m.promo];
    }
    fazer(m);
    if (emXeque()) t += lances().length ? '+' : '#';
    desfazer();
    return t;
  }

  /* ---------- Computador ---------- */

  const VALOR = [0, 100, 320, 330, 500, 900, 0];
  const MATE = 100000;
  // Bônus por casa, do ponto de vista das brancas, com a oitava fileira no topo.
  const CASAS = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5,
      0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
      -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
      -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
      -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5,
      0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  ];
  const REI_FINAL = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30,
    -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

  function indice(s, lado) {
    const l = s >> 4;
    return (lado > 0 ? l : 7 - l) * 8 + (s & 7);
  }

  function avaliar() {
    let total = 0, pesadas = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = tab[s];
      if (!p) continue;
      const lado = p > 0 ? 1 : -1, t = p * lado;
      if (t === K) continue;
      if (t !== P) pesadas += VALOR[t];
      total += lado * (VALOR[t] + CASAS[t][indice(s, lado)]);
    }
    // Passa aos poucos do rei protegido (meio-jogo) ao rei ativo (final).
    const fase = Math.min(1, pesadas / 5000);
    for (const lado of [1, -1]) {
      const i = indice(reis[lado], lado);
      total += lado * (fase * CASAS[K][i] + (1 - fase) * REI_FINAL[i]);
    }
    return Math.round(total) * vez;
  }

  const FIM_DO_TEMPO = {};
  let limite = Infinity, nos = 0;

  function ordenar(lista, primeiro) {
    for (const m of lista) {
      m.ordem = (m.captura ? 10 * VALOR[Math.abs(m.captura)] - VALOR[Math.abs(m.peca)] + 1000 : 0) +
        (m.promo ? VALOR[m.promo] : 0);
      if (primeiro && m.de === primeiro.de && m.para === primeiro.para && m.promo === primeiro.promo) m.ordem = 1e6;
    }
    return lista.sort((a, b) => b.ordem - a.ordem);
  }

  function conferirTempo() {
    if ((++nos & 1023) === 0 && Date.now() > limite) throw FIM_DO_TEMPO;
  }

  // Segue apenas as capturas até a posição acalmar.
  function calmaria(alfa, beta) {
    conferirTempo();
    const parado = avaliar();
    if (parado >= beta) return beta;
    if (parado > alfa) alfa = parado;
    for (const m of ordenar(pseudoLances(true))) {
      fazer(m);
      if (atacada(reis[-vez], vez)) { desfazer(); continue; }
      const v = -calmaria(-beta, -alfa);
      desfazer();
      if (v >= beta) return beta;
      if (v > alfa) alfa = v;
    }
    return alfa;
  }

  function negamax(prof, alfa, beta, altura) {
    conferirTempo();
    if (meio >= 100 || materialInsuficiente()) return 0;
    const xeque = emXeque();
    if (xeque && altura < 20) prof++;
    if (prof <= 0) return calmaria(alfa, beta);
    let algum = false;
    for (const m of ordenar(pseudoLances(false))) {
      fazer(m);
      if (atacada(reis[-vez], vez)) { desfazer(); continue; }
      algum = true;
      const v = -negamax(prof - 1, -beta, -alfa, altura + 1);
      desfazer();
      if (v >= beta) return beta;
      if (v > alfa) alfa = v;
    }
    if (!algum) return xeque ? altura - MATE : 0;
    return alfa;
  }

  /*
   * Escolhe um lance. Opções:
   *   profundidade  máximo de meios-lances analisados
   *   tempo         limite em milissegundos
   *   ruido         imprecisão somada à nota de cada lance (nível fácil)
   *   repetidas     quantas vezes cada posição já ocorreu na partida
   */
  function escolher(opcoes) {
    const { profundidade = 3, tempo = 1500, ruido = 0, repetidas = {} } = opcoes || {};
    const raiz = lances();
    if (!raiz.length) return null;
    // Embaralha para variar entre lances de mesmo valor.
    for (let i = raiz.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [raiz[i], raiz[j]] = [raiz[j], raiz[i]];
    }
    const empata = new Set();
    for (const m of raiz) {
      fazer(m);
      if ((repetidas[chave()] || 0) >= 2) empata.add(m);
      desfazer();
    }
    const base = pilha.length;
    nos = 0;
    limite = Date.now() + tempo;
    let melhor = raiz[0];
    try {
      for (let prof = 1; prof <= profundidade; prof++) {
        let alfa = -Infinity, candidato = null;
        for (const m of ordenar(raiz, melhor)) {
          fazer(m);
          let v = empata.has(m) ? 0 : -negamax(prof - 1, -Infinity, ruido ? Infinity : -alfa, 1);
          desfazer();
          if (ruido) v += (Math.random() * 2 - 1) * ruido;
          if (v > alfa) { alfa = v; candidato = m; }
        }
        melhor = candidato;
        if (Math.abs(alfa) > MATE - 100) break;
      }
    } catch (e) {
      if (e !== FIM_DO_TEMPO) throw e;
      while (pilha.length > base) desfazer();
    }
    return { de: melhor.de, para: melhor.para, promo: melhor.promo };
  }

  carregar(INICIAL);
  return {
    carregar, fen, chave, lances, fazer, desfazer, situacao, emXeque, notacao, escolher,
    nomeCasa, lerCasa,
    peca: (s) => tab[s],
    vez: () => vez,
    rei: (lado) => reis[lado],
  };
}

if (typeof module !== 'undefined') module.exports = { criarMotor };
