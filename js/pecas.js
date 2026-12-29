/* Desenho das peças em SVG. As cores vêm do CSS (classes "branca" e "preta"). */
const BASE = '<path d="M10.5 39.500v-3c0-2 1.2-3.5 3.2-3.500h17.600c2 0 3.2 1.5 3.2 3.500v3z"/>';

const FORMAS = {
  // Peão
  1: '<path d="M18.5 19h8c0 6 2 10 5 14h-18c3-4 5-8 5-14z"/><circle cx="22.5" cy="14" r="5.8"/>',
  // Cavalo
  2: '<path d="M14 33c-.5-6 5-9.5 6.5-14-2.5.3-4.5 2.5-7 4.2-2 1.3-4.7-.7-4-3.2 1-3.8 4.2-6.3 5.5-9.500L14.5 5.500l5 3C28.5 8.5 33 15.5 33 24c0 3.5-.7 6.5-1.5 9z"/><path class="traco" d="M24.5 12.500c3 2.5 4.5 6.5 4.5 11.5"/><circle class="ponto" cx="17.3" cy="14" r="1.3"/>',
  // Bispo
  3: '<path d="M22.5 9c5.5 4 8.5 8.5 8.5 12.5 0 3-1.8 5-3.8 6.500l2.3 5h-14l2.3-5c-2-1.5-3.8-3.5-3.8-6.500C14 17.5 17 13 22.5 9z"/><circle cx="22.5" cy="7" r="2.6"/><path class="traco" d="M22.5 15.500v8M18.5 19.500h8"/>',
  // Torre
  4: '<path d="M11 8h5.500v3.500h3.300V8h5.400v3.500h3.300V8H34v8.500l-3.5 3L32 33H13l1.5-13.5-3.5-3z"/><path class="traco" d="M14.5 19.500h16"/>',
  // Dama
  5: '<path d="M13 33L8 14.500l7.5 7L17 11l5.5 9.500L28 11l1.5 10.5 7.5-7L32 33z"/><circle cx="7.8" cy="12.5" r="2.3"/><circle cx="16.8" cy="8.8" r="2.3"/><circle cx="28.2" cy="8.8" r="2.3"/><circle cx="37.2" cy="12.5" r="2.3"/>',
  // Rei
  6: '<path d="M21 3.500h3v3h3v3h-3V14h-3V9.500h-3v-3h3z"/><path d="M13 33c-1.5-4-5-6.5-5-11 0-6.5 8.5-7.5 11.5-3 .3-3 1.2-5 3-6.5 1.8 1.5 2.7 3.5 3 6.5 3-4.5 11.5-3.5 11.5 3 0 4.5-3.5 7-5 11z"/><path class="traco" d="M22.5 21v8"/>',
};

const NOMES = { 1: 'peão', 2: 'cavalo', 3: 'bispo', 4: 'torre', 5: 'dama', 6: 'rei' };

function desenharPeca(p) {
  const cor = p > 0 ? 'branca' : 'preta';
  return `<svg class="peca ${cor}" viewBox="0 0 45 45" aria-hidden="true">${FORMAS[Math.abs(p)]}${BASE}</svg>`;
}

function nomePeca(p) {
  const tipo = Math.abs(p);
  const feminino = tipo === 4 || tipo === 5;
  const cor = p > 0 ? (feminino ? 'branca' : 'branco') : (feminino ? 'preta' : 'preto');
  return `${NOMES[tipo]} ${cor}`;
}
