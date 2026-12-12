// Muñeco UML de actor: <div class="actor" data-nombre="..."></div>
document.querySelectorAll('.actor').forEach((a) => {
  a.innerHTML = `<svg width="54" height="92" viewBox="0 0 54 92" fill="none" stroke="#333" stroke-width="2.2">
    <circle cx="27" cy="13" r="11" fill="#fff"/><line x1="27" y1="24" x2="27" y2="58"/>
    <line x1="5" y1="36" x2="49" y2="36"/><line x1="27" y1="58" x2="8" y2="88"/><line x1="27" y1="58" x2="46" y2="88"/></svg>
    <span>${a.dataset.nombre}</span>`;
});
