// Dissolve em blocos: a página nova aparece em quadrados, em ordem aleatória,
// em poucos "quadros" secos (estilo troca de cena de console antigo).

const BLOCK = 40;      // tamanho de cada bloco em px
const FRAMES = 10;     // quantos "quadros" a animação tem
const DURATION = 420;  // duração total em ms

export function playBlockDissolve(transition: ViewTransition): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cols = Math.ceil(window.innerWidth / BLOCK);
  const rows = Math.ceil(window.innerHeight / BLOCK);

  // todas as células da grade, embaralhadas
  const cells: [number, number][] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells.push([x, y]);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  // cada quadro é uma máscara SVG com um pouco mais de blocos visíveis
  const frames: Keyframe[] = [];
  let rects = '';
  let shown = 0;
  for (let f = 0; f <= FRAMES; f++) {
    const target = Math.round((cells.length * f) / FRAMES);
    while (shown < target) {
      const [x, y] = cells[shown++];
      rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * BLOCK}" height="${rows * BLOCK}" ` +
      `viewBox="0 0 ${cols} ${rows}" shape-rendering="crispEdges">${rects}</svg>`;
    frames.push({ maskImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")` });
  }

  transition.ready.then(() => {
    document.documentElement.animate(frames, {
      duration: DURATION,
      easing: 'linear',
      fill: 'both',
      pseudoElement: '::view-transition-new(root)',
    });
  }).catch(() => { /* transição cancelada: não faz nada */ });
}