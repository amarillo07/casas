// Estados de México con un punto aproximado para centrar el mapa.
export const ESTADOS = [
  ['Aguascalientes',21.88,-102.29],['Baja California',32.0,-115.5],['Baja California Sur',25.0,-111.5],
  ['Campeche',19.0,-90.4],['Chiapas',16.5,-92.6],['Chihuahua',28.6,-106.1],['Ciudad de México',19.43,-99.13],
  ['Coahuila',27.0,-102.0],['Colima',19.1,-103.9],['Durango',24.5,-104.7],['Estado de México',19.35,-99.6],
  ['Guanajuato',21.0,-101.25],['Guerrero',17.6,-99.9],['Hidalgo',20.4,-98.9],['Jalisco',20.66,-103.35],
  ['Michoacán',19.4,-101.9],['Morelos',18.75,-99.1],['Nayarit',21.75,-104.85],['Nuevo León',25.67,-100.31],
  ['Oaxaca',17.06,-96.72],['Puebla',19.04,-98.2],['Querétaro',20.59,-100.39],['Quintana Roo',20.2,-87.6],
  ['San Luis Potosí',22.15,-100.98],['Sinaloa',24.8,-107.4],['Sonora',29.1,-110.95],['Tabasco',17.99,-92.93],
  ['Tamaulipas',24.3,-98.6],['Tlaxcala',19.32,-98.24],['Veracruz',19.18,-96.14],['Yucatán',20.97,-89.62],['Zacatecas',22.77,-102.58],
];
export const estadoCentro = n => { const e = ESTADOS.find(x => x[0] === n); return e ? [e[1], e[2]] : [23.6, -102.5]; };

export const PORTALES = [
  ['inmuebles24', 'Inmuebles24'], ['vivanuncios', 'Vivanuncios'], ['lamudi', 'Lamudi'], ['propiedades.com', 'Propiedades.com'],
  ['mercadolibre', 'Mercado Libre'], ['metroscubicos', 'Metros Cúbicos'], ['facebook', 'Facebook'], ['fb.', 'Facebook'],
  ['easybroker', 'EasyBroker'], ['icasas', 'iCasas'], ['casasyterrenos', 'Casas y Terrenos'], ['segundamano', 'Segundamano'],
  ['airbnb', 'Airbnb'], ['wa.me', 'WhatsApp'], ['instagram', 'Instagram'], ['google', 'Google'], ['goo.gl', 'Google Maps'],
];
export function portal(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    const m = PORTALES.find(([k]) => h.includes(k));
    return m ? m[1] : h;
  } catch { return null; }
}

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
export const mxn = n => (n || n === 0) && !isNaN(n) ? fmt.format(n) : '—';
export const corto = n => {
  if (!n) return '—';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.0', '') + ' M';
  if (n >= 1e3) return '$' + Math.round(n / 1e3) + ' mil';
  return '$' + n;
};

// Extrae coordenadas de un link de Google Maps / Apple Maps / texto "lat, lng".
export function coordsDe(texto) {
  if (!texto) return null;
  const t = decodeURIComponent(texto);
  const pats = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|ll|query|destination|daddr)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/];
  for (const p of pats) {
    const m = t.match(p);
    if (m) { const lat = +m[1], lng = +m[2]; if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng]; }
  }
  return null;
}

export function waLink(tel) {
  let d = (tel || '').replace(/\D/g, '');
  if (d.length === 10) d = '52' + d;
  return d ? `https://wa.me/${d}` : null;
}
