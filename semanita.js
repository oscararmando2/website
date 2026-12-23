// ============================================================
//  Semanita del Ahorro — vigencia
//
//  La lista de ofertas vive en el nodo `especialesTienda` (sin fechas) y las fechas en
//  `semanitaInfo` = { desde:"AAAA-MM-DD", hasta:"AAAA-MM-DD", firma:"..." }.
//
//   - Hoy dentro de [desde, hasta]            -> VIGENTE: se muestran las ofertas.
//   - Fechas vencidas y la lista ES LA MISMA  -> PENDIENTE: es la de la semana pasada;
//     se muestra "nuevas promociones en proceso" en vez de ofertas viejas.
//   - Fechas vencidas pero la lista CAMBIÓ    -> alguien cargó la nueva sin poner fechas:
//     vale la ventana miércoles–domingo de la semana en curso.
//
//  Es la misma regla que usa el bot de WhatsApp (elmexi-bot/functions/elmexi.js).
// ============================================================
(function () {
  'use strict';
  var CANAL_WA = 'https://whatsapp.com/channel/0029VbBpK3I2f3EFCBkqI42g';
  var DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  // Fecha de hoy en la zona de las tiendas (Missouri), como AAAA-MM-DD.
  function hoyTienda() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  }
  function sumaDias(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function ventanaSemana(hoy) {
    var dow = new Date(hoy + 'T12:00:00Z').getUTCDay(); // 0=dom ... 6=sáb
    var desde = sumaDias(hoy, -(dow === 0 ? 4 : dow - 3)); // miércoles
    return { desde: desde, hasta: sumaDias(desde, 4) };     // domingo
  }
  function limpiar(data) {
    var arr = Array.isArray(data) ? data : Object.values(data || {});
    return arr.filter(function (x) { return x && typeof x === 'object' && x.nombre; }).map(function (x) {
      var c = Object.assign({}, x); c.price = Number(x.price) || 0; c.antes = Number(x.antes) || 0; return c; // por si llegan como texto
    });
  }
  function firma(items) {
    var base = JSON.stringify(items.map(function (x) { return [String(x.nombre || '').trim(), Number(x.price) || 0]; }));
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-1', new TextEncoder().encode(base)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('').slice(0, 16);
    }).catch(function () { return ''; });
  }

  // Devuelve una promesa con { vigente, desde, hasta }.
  function evaluar(items, info) {
    var hoy = hoyTienda();
    if (!items.length) return Promise.resolve({ vigente: false, vacia: true });
    if (info && info.desde && info.hasta && hoy >= info.desde && hoy <= info.hasta) {
      return Promise.resolve({ vigente: true, desde: info.desde, hasta: info.hasta, titulo: info.titulo || '' });
    }
    var v = ventanaSemana(hoy);
    var porVentana = (hoy >= v.desde && hoy <= v.hasta) ? { vigente: true, desde: v.desde, hasta: v.hasta } : { vigente: false, proxima: v.desde };
    if (!(info && info.firma)) return Promise.resolve(porVentana);
    return firma(items).then(function (f) {
      if (f && f === info.firma) return { vigente: false }; // sigue cargada la de la semana pasada
      return porVentana;
    });
  }

  function fechaLarga(iso) { var p = iso.split('-').map(Number); return p[2] + ' de ' + MESES[p[1] - 1]; }
  function rango(est) {
    var a = est.desde.split('-').map(Number), b = est.hasta.split('-').map(Number);
    var dA = DIAS[new Date(est.desde + 'T12:00:00Z').getUTCDay()], dB = DIAS[new Date(est.hasta + 'T12:00:00Z').getUTCDay()];
    return a[1] === b[1]
      ? 'Promociones válidas del ' + dA + ' ' + a[2] + ' al ' + dB + ' ' + b[2] + ' de ' + MESES[b[1] - 1] + ' ' + b[0]
      : 'Promociones válidas del ' + dA + ' ' + a[2] + ' de ' + MESES[a[1] - 1] + ' al ' + dB + ' ' + b[2] + ' de ' + MESES[b[1] - 1] + ' ' + b[0];
  }
  // Fin del último día de la Semanita, en hora de las tiendas (America/Chicago).
  function finDe(iso) {
    var base = new Date(iso + 'T23:59:59Z');
    try {
      var enTienda = new Date(base.toLocaleString('en-US', { timeZone: 'America/Chicago' }));
      var enUtc = new Date(base.toLocaleString('en-US', { timeZone: 'UTC' }));
      return new Date(base.getTime() + (enUtc.getTime() - enTienda.getTime()));
    } catch (e) { return new Date(iso + 'T23:59:59'); }
  }

  var CSS = '' +
    'body.semanita-pendiente .destacado-banner{display:none!important}' +
    'body.semanita-pendiente .countdown-timer,body.semanita-pendiente [data-timer-label]{display:none!important}' +
    'body.semanita-pendiente .esp-products>h2,body.semanita-pendiente .esp-products>.hint{display:none!important}' +
    '.product-carousel.sem-vacia{display:block!important;overflow:visible!important;padding-bottom:0!important}' +
    '.sem-pend{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:26px;max-width:860px;margin:10px auto 6px;' +
    'background:linear-gradient(135deg,#027540 0%,#0a9a58 55%,#01502b 100%);border-radius:24px;padding:26px 30px;color:#fff;' +
    'box-shadow:0 18px 38px rgba(1,80,43,.32);position:relative;overflow:hidden;text-align:left}' +
    '.sem-pend::after{content:"";position:absolute;right:-70px;top:-90px;width:260px;height:260px;border-radius:50%;' +
    'background:radial-gradient(circle,rgba(255,198,41,.28),transparent 70%);pointer-events:none}' +
    '.sem-pend img{width:190px;height:auto;display:block;position:relative;z-index:1;filter:drop-shadow(0 10px 14px rgba(0,0,0,.28))}' +
    '.sem-pend-txt{position:relative;z-index:1}' +
    '.sem-pend-tag{display:inline-block;background:#FFC629;color:#01502b;font-weight:800;font-size:.8rem;padding:.35rem .9rem;' +
    'border-radius:999px;letter-spacing:.04em;text-transform:uppercase}' +
    '.sem-pend h3{font-size:clamp(1.5rem,4.4vw,2.2rem);line-height:1.08;margin:.6rem 0 .35rem;color:#fff;font-weight:900}' +
    '.sem-pend p{margin:0 0 1rem;color:rgba(255,255,255,.92);font-size:1.04rem;max-width:40ch}' +
    '.sem-pend-btn{display:inline-block;background:#fff;color:#027540;font-weight:800;padding:.7rem 1.25rem;border-radius:999px;' +
    'text-decoration:none;box-shadow:0 6px 16px rgba(0,0,0,.22)}' +
    '.sem-pend-btn:hover{transform:translateY(-1px)}' +
    '@media(max-width:640px){.sem-pend{grid-template-columns:1fr;text-align:center;padding:22px 18px;gap:8px}' +
    '.sem-pend img{width:150px;margin:0 auto}.sem-pend p{margin-inline:auto}}';
  var cssPuesto = false;
  function ponerCss() { if (cssPuesto) return; cssPuesto = true; var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }

  function tarjetaPendiente() {
    return '<div class="sem-pend" role="status">' +
      '<img src="/mexi-ofertas.webp" alt="El Mexi, la mascota de El Mexiquense Market" loading="lazy" width="372" height="620">' +
      '<div class="sem-pend-txt"><span class="sem-pend-tag">🛒 Semanita del Ahorro</span>' +
      '<h3>¡Nuevas promociones en proceso!</h3>' +
      '<p>Estamos preparando las ofertas de esta semana. ¡Espéralas muy pronto!</p>' +
      '<a class="sem-pend-btn" href="' + CANAL_WA + '" target="_blank" rel="noopener">💚 Entérate primero por WhatsApp</a>' +
      '</div></div>';
  }

  // Si semanitaInfo trae `titulo` (p. ej. "Especiales de Navidad"), cambia los textos de "Semanita del Ahorro".
  // Sin titulo todo queda como siempre.
  var TXT = {};
  function guardar(el, clave) { if (el && !(clave in TXT)) TXT[clave] = el.textContent; }
  function ponerTitulo(est) {
    var t = (est && est.titulo) || '';
    var h1 = document.querySelector('.esp-title'), h2 = document.querySelector('#promos .section-title');
    var badge = document.querySelector('.destacado-badge'), sub = document.querySelector('#promos > .muted, .esp-sub');
    [[h1, 'h1'], [h2, 'h2'], [badge, 'badge'], [sub, 'sub']].forEach(function (x) { guardar(x[0], x[1]); });
    var a = est && est.desde ? est.desde.split('-').map(Number) : null, b = est && est.hasta ? est.hasta.split('-').map(Number) : null;
    var dias = (a && b) ? (a[1] === b[1] ? 'del ' + a[2] + ' al ' + b[2] + ' de ' + MESES[b[1] - 1] : 'del ' + a[2] + ' de ' + MESES[a[1] - 1] + ' al ' + b[2] + ' de ' + MESES[b[1] - 1]) : '';
    if (h1) h1.textContent = t || TXT.h1;
    if (h2) h2.textContent = t ? t.toUpperCase() : TXT.h2;
    if (badge) badge.textContent = t ? 'Solo ' + dias : TXT.badge;
    if (sub) sub.textContent = t ? 'Ofertas especiales ' + dias + ' en tu Mexiquense Market.' : TXT.sub;
  }

  var S = {
    estado: null,                 // null = todavía no se sabe
    limpiar: limpiar,
    evaluar: evaluar,
    finDe: finDe,
    rango: rango,
    // Pinta la sección según el estado. `pintarProductos(items)` es la función de la página que dibuja las tarjetas.
    aplicar: function (est, contenedor, items, pintarProductos) {
      ponerCss();
      S.estado = est;
      var fecha = document.getElementById('promo-date');
      if (est.vigente) {
        document.body.classList.remove('semanita-pendiente');
        if (contenedor) { contenedor.classList.remove('sem-vacia'); contenedor.innerHTML = ''; pintarProductos(items); }
        if (fecha) fecha.textContent = rango(est);
        ponerTitulo(est);
      } else {
        document.body.classList.add('semanita-pendiente');
        if (contenedor) { contenedor.classList.add('sem-vacia'); contenedor.innerHTML = tarjetaPendiente(); }
        if (fecha) fecha.textContent = 'Nuevas promociones en proceso. ¡Espéralas muy pronto!';
      }
      try { document.dispatchEvent(new CustomEvent('semanita-estado', { detail: est })); } catch (e) {}
    }
  };
  window.Semanita = S;
})();
