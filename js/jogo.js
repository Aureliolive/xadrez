/* Interface: tabuleiro, partida, computador e salvamento. */
(function () {
  'use strict';

  const GUARDADO = 'xadrez-partida';
  const NIVEIS = {
    facil: { nome: 'fácil', busca: { profundidade: 1, tempo: 500, ruido: 90 } },
    medio: { nome: 'médio', busca: { profundidade: 3, tempo: 1000 } },
    dificil: { nome: 'difícil', busca: { profundidade: 30, tempo: 2000 } },
  };
  const PONTOS = [0, 1, 3, 3, 5, 9, 0];
  const FINAIS = {
    afogamento: 'Empate por afogamento',
    material: 'Empate: não há peças para dar mate',
    cinquenta: 'Empate pela regra dos 50 lances',
    repeticao: 'Empate por repetição',
  };

  const $ = (id) => document.getElementById(id);
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  const motor = criarMotor();

  let config = { modo: 'computador', nivel: 'medio', cor: 'brancas' };
  let humano = 1;        // cor de quem joga contra o computador
  let virado = false;    // pretas embaixo
  let historico = [];    // { m, texto, chave }
  let chaveInicial = motor.chave();
  let legais = [];
  let situacao = 'normal';
  let escolhida = -1;
  let pensando = false;
  let casas = {};
  let casaFoco = motor.lerCasa('e2');

  /* ---------- Estado ---------- */

  const contraComputador = () => config.modo === 'computador';
  const acabou = () => situacao !== 'normal' && situacao !== 'xeque';
  const podeJogar = () => !acabou() && !pensando && (!contraComputador() || motor.vez() === humano);

  function repetidas() {
    const conta = { [chaveInicial]: 1 };
    for (const h of historico) conta[h.chave] = (conta[h.chave] || 0) + 1;
    return conta;
  }

  function atualizar() {
    legais = motor.lances();
    situacao = motor.situacao();
    if (!acabou() && repetidas()[motor.chave()] >= 3) situacao = 'repeticao';
    escolhida = -1;
  }

  function salvar() {
    try {
      localStorage.setItem(GUARDADO, JSON.stringify({
        config, humano, virado,
        lances: historico.map(({ m }) => [m.de, m.para, m.promo]),
      }));
    } catch (e) { /* sem armazenamento, a partida só não fica guardada */ }
  }

  function registrar(m) {
    const texto = motor.notacao(m);
    motor.fazer(m);
    historico.push({ m, texto, chave: motor.chave() });
  }

  const acharLance = (de, para, promo) =>
    legais.find((m) => m.de === de && m.para === para && m.promo === (promo || 0));

  function restaurar() {
    let dados = null;
    try { dados = JSON.parse(localStorage.getItem(GUARDADO)); } catch (e) { /* ignora */ }
    if (!dados || !dados.config || !NIVEIS[dados.config.nivel] || !Array.isArray(dados.lances)) return;
    config = dados.config;
    humano = dados.humano === -1 ? -1 : 1;
    virado = !!dados.virado;
    for (const [de, para, promo] of dados.lances) {
      legais = motor.lances();
      const m = acharLance(de, para, promo);
      if (!m) break;
      registrar(m);
    }
  }

  /* ---------- Desenho ---------- */

  function montar() {
    const quadro = $('tabuleiro');
    quadro.textContent = '';
    casas = {};
    for (let i = 0; i < 64; i++) {
      const v = virado ? 63 - i : i;
      const s = (v >> 3) * 16 + (v & 7);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'casa' + (((v >> 3) + (v & 7)) & 1 ? ' escura' : '');
      b.dataset.casa = s;
      b.tabIndex = s === casaFoco ? 0 : -1;
      const nome = motor.nomeCasa(s);
      if (i % 8 === 0) b.insertAdjacentHTML('beforeend', `<span class="coord linha" aria-hidden="true">${nome[1]}</span>`);
      if (i >= 56) b.insertAdjacentHTML('beforeend', `<span class="coord coluna" aria-hidden="true">${nome[0]}</span>`);
      casas[s] = { el: b, peca: 0 };
      quadro.append(b);
    }
  }

  function desenhar() {
    const ultimo = historico.length ? historico[historico.length - 1].m : null;
    const livre = podeJogar();
    const destinos = new Set(legais.filter((m) => m.de === escolhida).map((m) => m.para));
    const reiEmXeque = motor.emXeque() ? motor.rei(motor.vez()) : -1;

    for (const chave in casas) {
      const s = Number(chave), casa = casas[s], p = motor.peca(s), c = casa.el.classList;
      if (casa.peca !== p) {
        casa.el.querySelector('.peca')?.remove();
        if (p) casa.el.insertAdjacentHTML('beforeend', desenharPeca(p));
        casa.peca = p;
      }
      c.toggle('ultimo', !!ultimo && (s === ultimo.de || s === ultimo.para));
      c.toggle('escolhida', s === escolhida);
      c.toggle('destino', destinos.has(s));
      c.toggle('ocupada', !!p);
      c.toggle('movel', livre && p * motor.vez() > 0);
      c.toggle('em-xeque', s === reiEmXeque);
      casa.el.setAttribute('aria-label', motor.nomeCasa(s) + (p ? ', ' + nomePeca(p) : '') +
        (destinos.has(s) ? ', destino possível' : ''));
      casa.el.setAttribute('aria-pressed', String(s === escolhida));
    }

    $('situacao').textContent = textoSituacao();
    desenharJogador($('jogador-cima'), virado ? 1 : -1);
    desenharJogador($('jogador-baixo'), virado ? -1 : 1);
    desenharLances();
    $('desfazer').disabled = !lancesParaDesfazer();
  }

  function textoSituacao() {
    const lado = motor.vez() > 0 ? 'brancas' : 'pretas';
    if (situacao === 'mate') {
      if (contraComputador()) {
        return motor.vez() === humano ? 'Xeque-mate. O computador venceu' : 'Xeque-mate. Você venceu!';
      }
      return `Xeque-mate. As ${motor.vez() > 0 ? 'pretas' : 'brancas'} venceram!`;
    }
    if (acabou()) return FINAIS[situacao];
    const xeque = situacao === 'xeque' ? 'Xeque! ' : '';
    if (!contraComputador()) return `${xeque}Vez das ${lado}`;
    return motor.vez() === humano ? `${xeque}Sua vez` : `${xeque}O computador está pensando…`;
  }

  function desenharJogador(el, lado) {
    const cor = lado > 0 ? 'Brancas' : 'Pretas';
    let nome = cor;
    if (contraComputador()) nome = lado === humano ? 'Você' : `Computador (${NIVEIS[config.nivel].nome})`;
    el.querySelector('.nome').textContent = nome;
    el.classList.toggle('na-vez', !acabou() && motor.vez() === lado);

    const tomadas = historico.map((h) => h.m.captura).filter((p) => p * lado < 0)
      .sort((a, b) => PONTOS[Math.abs(b)] - PONTOS[Math.abs(a)] || Math.abs(b) - Math.abs(a));
    let saldo = 0;
    for (const s in casas) {
      const p = motor.peca(Number(s));
      if (p) saldo += Math.sign(p) * lado * PONTOS[Math.abs(p)];
    }
    el.querySelector('.capturas').innerHTML = tomadas.map(desenharPeca).join('') +
      (saldo > 0 ? `<span class="saldo">+${saldo}</span>` : '');
  }

  function desenharLances() {
    const lista = $('lances');
    if (!historico.length) {
      lista.innerHTML = '<li class="vazio">Os lances aparecem aqui</li>';
      return;
    }
    let html = '';
    for (let i = 0; i < historico.length; i += 2) {
      const celula = (j) => historico[j]
        ? `<span${j === historico.length - 1 ? ' class="atual"' : ''}>${historico[j].texto}</span>` : '';
      html += `<li><span class="n">${i / 2 + 1}.</span>${celula(i)}${celula(i + 1)}</li>`;
    }
    lista.innerHTML = html;
    lista.scrollTop = lista.scrollHeight;
  }

  function deslizar(de, para) {
    if (semMovimento.matches) return;
    const alvo = casas[para].el, peca = alvo.querySelector('.peca');
    if (!peca || !peca.animate) return;
    const a = casas[de].el.getBoundingClientRect(), b = alvo.getBoundingClientRect();
    alvo.classList.add('chegando');
    const anim = peca.animate(
      [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }],
      { duration: 180, easing: 'ease-out' });
    anim.onfinish = anim.oncancel = () => alvo.classList.remove('chegando');
  }

  /* ---------- Partida ---------- */

  function jogar(m, arrastado) {
    registrar(m);
    atualizar();
    salvar();
    desenhar();
    if (!arrastado) deslizar(m.de, m.para);
    if (m.roque === 1) deslizar(m.para + 1, m.para - 1);
    if (m.roque === 2) deslizar(m.para - 2, m.para + 1);
    vezDoComputador();
  }

  function tentar(de, para, arrastado) {
    const opcoes = legais.filter((m) => m.de === de && m.para === para);
    if (!opcoes.length) return false;
    if (opcoes.length === 1) jogar(opcoes[0], arrastado);
    else promover(opcoes);
    return true;
  }

  function promover(opcoes) {
    const dialogo = $('dialogo-promocao');
    $('promocao').innerHTML = [5, 4, 3, 2].map((t) =>
      `<button value="${t}" aria-label="${NOMES[t]}">${desenharPeca(t * motor.vez())}</button>`).join('');
    dialogo.returnValue = '';
    dialogo.onclose = () => {
      const m = opcoes.find((o) => o.promo === Number(dialogo.returnValue));
      if (m) jogar(m);
      else { escolhida = -1; desenhar(); }
    };
    dialogo.showModal();
  }

  // Quantos lances voltar para que a vez retorne a uma pessoa (0 = nenhum).
  function lancesParaDesfazer() {
    if (!contraComputador()) return historico.length ? 1 : 0;
    for (let n = 1; n <= historico.length; n++) {
      const lado = (historico.length - n) % 2 ? -1 : 1;
      if (lado === humano) return n;
    }
    return 0;
  }

  function desfazer() {
    const n = lancesParaDesfazer();
    if (!n) return;
    pararComputador();
    for (let i = 0; i < n; i++) { motor.desfazer(); historico.pop(); }
    atualizar();
    salvar();
    desenhar();
  }

  function novaPartida(opcoes) {
    pararComputador();
    config = opcoes;
    humano = config.cor === 'sorteio' ? (Math.random() < 0.5 ? 1 : -1) : config.cor === 'pretas' ? -1 : 1;
    virado = contraComputador() && humano < 0;
    historico = [];
    motor.carregar();
    montar();
    atualizar();
    salvar();
    desenhar();
    vezDoComputador();
  }

  /* ---------- Computador ---------- */

  let operario = null, espera = 0, pedido = 0;

  function criarOperario() {
    try {
      const codigo = `${criarMotor.toString()}
        const motor = criarMotor();
        onmessage = ({ data }) => {
          motor.carregar(data.fen);
          postMessage({ pedido: data.pedido, lance: motor.escolher(data.busca) });
        };`;
      const url = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
      const w = new Worker(url);
      URL.revokeObjectURL(url);
      return w;
    } catch (e) {
      return null;
    }
  }

  function pararComputador() {
    pedido++;
    clearTimeout(espera);
    if (pensando && operario) { operario.terminate(); operario = null; }
    pensando = false;
  }

  function vezDoComputador() {
    if (!contraComputador() || acabou() || motor.vez() === humano) return;
    pensando = true;
    const meu = ++pedido, inicio = Date.now();
    const busca = { ...NIVEIS[config.nivel].busca, repetidas: repetidas() };
    const fen = motor.fen();

    const responder = (lance) => {
      // Uma pausa mínima deixa o lance do computador visível.
      espera = setTimeout(() => {
        if (meu !== pedido) return;
        pensando = false;
        jogar(acharLance(lance.de, lance.para, lance.promo));
      }, Math.max(0, 450 - (Date.now() - inicio)));
    };
    const semOperario = () => {
      espera = setTimeout(() => {
        const auxiliar = criarMotor();
        auxiliar.carregar(fen);
        responder(auxiliar.escolher(busca));
      }, 60);
    };

    operario = operario || criarOperario();
    if (!operario) { semOperario(); return; }
    operario.onmessage = ({ data }) => { if (data.pedido === pedido) responder(data.lance); };
    operario.onerror = () => { operario = null; if (meu === pedido) semOperario(); };
    operario.postMessage({ pedido: meu, fen, busca });
  }

  /* ---------- Entrada: toque, mouse e teclado ---------- */

  let arrasto = null;
  let ignorarClique = false;

  function selecionar(s) {
    const propria = podeJogar() && motor.peca(s) * motor.vez() > 0;
    escolhida = propria ? s : -1;
    desenhar();
  }

  function focar(s) {
    casas[casaFoco].el.tabIndex = -1;
    casaFoco = s;
    casas[s].el.tabIndex = 0;
  }

  const quadro = $('tabuleiro');

  quadro.addEventListener('click', (e) => {
    const b = e.target.closest('.casa');
    if (!b) return;
    if (ignorarClique) { ignorarClique = false; return; }
    const s = Number(b.dataset.casa);
    focar(s);
    if (escolhida >= 0 && s !== escolhida && podeJogar() && tentar(escolhida, s)) return;
    selecionar(s === escolhida ? -1 : s);
  });

  quadro.addEventListener('pointerdown', (e) => {
    ignorarClique = false;
    const b = e.target.closest('.casa.movel');
    if (!b || e.button !== 0 || arrasto) return;
    arrasto = { id: e.pointerId, casa: Number(b.dataset.casa), x: e.clientX, y: e.clientY, peca: null };
  });

  window.addEventListener('pointermove', (e) => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
    if (!arrasto.peca) {
      if (Math.hypot(dx, dy) < 6) return;
      selecionar(arrasto.casa);
      arrasto.peca = casas[arrasto.casa].el.querySelector('.peca');
      arrasto.peca.classList.add('arrastando');
    }
    // Centraliza a peça sob o ponteiro.
    const r = casas[arrasto.casa].el.getBoundingClientRect();
    arrasto.peca.style.transform =
      `translate(${e.clientX - r.left - r.width / 2}px, ${e.clientY - r.top - r.height / 2}px)`;
  });

  function soltar(e) {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { casa, peca } = arrasto;
    arrasto = null;
    if (!peca) return;
    peca.classList.remove('arrastando');
    peca.style.transform = '';
    ignorarClique = true;
    setTimeout(() => { ignorarClique = false; }, 0);
    const alvo = e.type === 'pointerup' &&
      document.elementFromPoint(e.clientX, e.clientY)?.closest('.casa');
    if (alvo && tentar(casa, Number(alvo.dataset.casa), true)) return;
    escolhida = -1;
    desenhar();
  }
  window.addEventListener('pointerup', soltar);
  window.addEventListener('pointercancel', soltar);

  quadro.addEventListener('keydown', (e) => {
    const passo = { ArrowUp: -16, ArrowDown: 16, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (passo) {
      e.preventDefault();
      const s = Number(e.target.closest('.casa').dataset.casa) + (virado ? -passo : passo);
      if (!(s & 0x88)) { focar(s); casas[s].el.focus(); }
    } else if (e.key === 'Escape' && escolhida >= 0) {
      selecionar(-1);
    }
  });

  /* ---------- Botões ---------- */

  const dialogoNova = $('dialogo-nova'), formNova = dialogoNova.querySelector('form');

  function ajustarOpcoes() {
    const contra = formNova.elements.modo.value === 'computador';
    formNova.querySelectorAll('.so-computador').forEach((f) => { f.hidden = !contra; });
  }

  $('nova').addEventListener('click', () => {
    for (const campo of ['modo', 'nivel', 'cor']) formNova.elements[campo].value = config[campo];
    ajustarOpcoes();
    dialogoNova.returnValue = '';
    dialogoNova.showModal();
  });
  formNova.addEventListener('change', ajustarOpcoes);
  dialogoNova.addEventListener('close', () => {
    if (dialogoNova.returnValue !== 'iniciar') return;
    const { modo, nivel, cor } = formNova.elements;
    novaPartida({ modo: modo.value, nivel: nivel.value, cor: cor.value });
  });

  $('desfazer').addEventListener('click', desfazer);
  $('girar').addEventListener('click', () => {
    virado = !virado;
    montar();
    salvar();
    desenhar();
  });

  restaurar();
  montar();
  atualizar();
  desenhar();
  vezDoComputador();
})();
