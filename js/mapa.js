/* Mapa Leaflet carregado só quando a tela precisa (~160 KB). Marcadores em canvas: fluido com milhares de pontos. */
let carga = null;
function carrega() {
  if (window.L) return Promise.resolve();
  return carga || (carga = new Promise((ok, no) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/vendor/leaflet.css'; document.head.append(l);
    const s = document.createElement('script'); s.src = 'assets/vendor/leaflet.js'; s.onload = ok; s.onerror = () => { carga = null; no(new Error('mapa')); }; document.head.append(s);
  }));
}

export async function criaMapa(el, roda = false) {
  try { await carrega(); } catch (e) { el.textContent = 'Não foi possível carregar o mapa. Verifique a conexão.'; return null; }
  if (!el.isConnected) return null;
  const mapa = L.map(el, { scrollWheelZoom: roda, wheelPxPerZoomLevel: 90, zoomSnap: .25, preferCanvas: true, zoomControl: true }).setView([-23.55, -46.4], 10);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap', referrerPolicy: 'origin' }).addTo(mapa);
  const camada = L.layerGroup().addTo(mapa), ro = new ResizeObserver(() => mapa.invalidateSize());
  ro.observe(el);
  let ultimo = '';
  return {
    /* pontos: [{ll:[lat,lng], cor, ok, html}] ; ok=true círculo cheio (coletado), false só contorno (pendente) ; ajusta=true enquadra todos
       linhas: [{cor, pts:[[lat,lng],...]}] traço fino ligando as paradas na ordem em que foram coletadas */
    desenha(pontos, ajusta, linhas = []) {
      camada.clearLayers();
      for (const l of linhas) L.polyline(l.pts, { color: l.cor, weight: 1.2, opacity: .55, interactive: false }).addTo(camada);
      for (const p of pontos) {
        const m = L.circleMarker(p.ll, p.ok ? { radius: 5, weight: 1, color: '#fff', fillColor: p.cor, fillOpacity: .95 } : { radius: 5, weight: 1.5, color: p.cor, fillColor: '#fff', fillOpacity: .55 });
        m.bindTooltip(() => p.html, { sticky: true, direction: 'auto', offset: [0, -4], opacity: 1, className: 'mp-tip' }).bindPopup(() => p.html);
        m.on('mouseover', () => m.setRadius(8)).on('mouseout', () => m.setRadius(5)).addTo(camada);
      }
      const chave = pontos.length + ':' + (pontos[0] ? pontos[0].ll : '');
      if (pontos.length && (ajusta || ultimo === '')) mapa.fitBounds(pontos.map(p => p.ll), { padding: [30, 30], maxZoom: 15 });
      ultimo = chave;
    },
    mapa,
    destroi() { ro.disconnect(); try { mapa.remove(); } catch (e) { /* já removido */ } },
  };
}
