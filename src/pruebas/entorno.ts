// Lo que jsdom (el navegador simulado de las pruebas) no trae y las pantallas usan.
// Importarlo al inicio de cada prueba de pantalla.
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
