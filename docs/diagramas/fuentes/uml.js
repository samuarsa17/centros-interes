// Dibuja las flechas de un diagrama después de que el navegador ubica las cajas.
// flechas: [{ de, a, tipo, texto, desdeX, hastaX, vertical, ancla }]
//   tipo: 'realiza' (línea punteada, triángulo hueco), 'hereda' (línea continua, triángulo hueco),
//         'usa' (punteada, punta abierta), 'asocia' (continua, punta abierta), 'compone' (rombo lleno en el origen),
//         'linea' (continua, sin punta), 'incluye' / 'extiende' (punteada, punta abierta, con texto «...»).
//   vertical: true → línea recta vertical en la x indicada (desdeX: fracción del ancho de la caja de origen).
function dibujar(flechas) {
  const lienzo = document.getElementById('lienzo');
  const base = lienzo.getBoundingClientRect();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'flechas');
  svg.setAttribute('width', base.width); svg.setAttribute('height', base.height);
  svg.innerHTML = `<defs>
    <marker id="triangulo" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="13" markerHeight="13" orient="auto-start-reverse"><path d="M1,1 L11,6 L1,11 Z" fill="#fff" stroke="#333" stroke-width="1.3"/></marker>
    <marker id="abierta" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse"><path d="M1,1 L11,6 L1,11" fill="none" stroke="#333" stroke-width="1.4"/></marker>
    <marker id="rombo" viewBox="0 0 16 10" refX="15" refY="5" markerWidth="16" markerHeight="10" orient="auto-start-reverse"><path d="M1,5 L8,1 L15,5 L8,9 Z" fill="#333"/></marker>
    <marker id="rombo-hueco" viewBox="0 0 16 10" refX="15" refY="5" markerWidth="16" markerHeight="10" orient="auto-start-reverse"><path d="M1,5 L8,1 L15,5 L8,9 Z" fill="#fff" stroke="#333"/></marker>
  </defs>`;
  const caja = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('No existe #' + id);
    const r = el.getBoundingClientRect();
    return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height, elipse: el.classList.contains('cu') };
  };
  // Punto donde la recta desde el centro de r hacia (px, py) cruza el borde de r.
  const borde = (r, px, py) => {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = px - cx, dy = py - cy;
    if (r.elipse) {
      const a = r.w / 2, b = r.h / 2, t = 1 / Math.sqrt((dx * dx) / (a * a) + (dy * dy) / (b * b));
      return [cx + dx * t, cy + dy * t];
    }
    const t = Math.min(Math.abs((r.w / 2) / (dx || 1e-9)), Math.abs((r.h / 2) / (dy || 1e-9)));
    return [cx + dx * t, cy + dy * t];
  };
  for (const f of flechas) {
    const A = caja(f.de), B = caja(f.a);
    let x1, y1, x2, y2;
    if (f.vertical) {
      x1 = x2 = A.x + A.w * (f.desdeX ?? 0.5);
      if (A.y > B.y) { y1 = A.y; y2 = B.y + B.h; } else { y1 = A.y + A.h; y2 = B.y; }
    } else {
      const ax = A.x + A.w * (f.desdeX ?? 0.5), ay = A.y + A.h / 2;
      const bx = B.x + B.w * (f.hastaX ?? 0.5), by = B.y + B.h / 2;
      [x1, y1] = f.desdeX !== undefined && !A.elipse ? [ax, ay > by ? A.y : A.y + A.h] : borde(A, bx, by);
      [x2, y2] = f.hastaX !== undefined && !B.elipse ? [bx, by > ay ? B.y : B.y + B.h] : borde(B, ax, ay);
      if (f.desdeX !== undefined && Math.abs(ay - by) < 1) [x1, y1] = borde(A, bx, by);
    }
    // ancla: 'izq' | 'der' → la línea llega al extremo izquierdo o derecho (a media altura) de la caja de destino.
    if (f.ancla) { x2 = f.ancla === 'izq' ? B.x : B.x + B.w; y2 = B.y + B.h / 2; [x1, y1] = borde(A, x2, y2); }
    const punteada = ['realiza', 'usa', 'incluye', 'extiende'].includes(f.tipo);
    const l = document.createElementNS(svg.namespaceURI, 'line');
    Object.entries({ x1, y1, x2, y2, stroke: '#333', 'stroke-width': 1.4 }).forEach(([k, v]) => l.setAttribute(k, v));
    if (punteada) l.setAttribute('stroke-dasharray', '6 4');
    const fin = { realiza: 'triangulo', hereda: 'triangulo', usa: 'abierta', asocia: 'abierta', incluye: 'abierta', extiende: 'abierta' }[f.tipo];
    if (fin) l.setAttribute('marker-end', `url(#${fin})`);
    if (f.tipo === 'compone') l.setAttribute('marker-start', 'url(#rombo)');
    if (f.tipo === 'agrega') l.setAttribute('marker-start', 'url(#rombo-hueco)');
    svg.appendChild(l);
    const texto = f.texto ?? (f.tipo === 'incluye' ? '«include»' : f.tipo === 'extiende' ? '«extend»' : null);
    if (texto) {
      const t = document.createElementNS(svg.namespaceURI, 'text');
      t.setAttribute('x', (x1 + x2) / 2 + (f.textoDx ?? 6)); t.setAttribute('y', (y1 + y2) / 2 + (f.textoDy ?? -4));
      t.setAttribute('class', 'flecha-texto'); t.textContent = texto;
      svg.appendChild(t);
    }
  }
  lienzo.appendChild(svg);
  document.body.dataset.listo = 'si';
}
