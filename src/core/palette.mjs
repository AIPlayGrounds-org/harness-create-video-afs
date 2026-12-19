// Node · Calcula contraste y colores legibles a partir de la paleta de `brand`.
const rgb = color => color.slice(1).match(/../g).map(part => parseInt(part, 16));
const luminance = color => rgb(color).reduce((sum, value, i) => {
  const n = value / 255;
  return sum + (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
}, 0);
const contrast = (a, b) => {
  const values = [luminance(a), luminance(b)].sort((left, right) => right - left);
  return (values[0] + 0.05) / (values[1] + 0.05);
};
const mix = (a, b, amount) => '#' + rgb(a).map((value, i) =>
  Math.round(value * (1 - amount) + rgb(b)[i] * amount).toString(16).padStart(2, '0')).join('');
const highContrast = background => contrast(background, '#ffffff') >= contrast(background, '#000000')
  ? '#ffffff' : '#000000';
export const readable = (background, preferred) => contrast(background, preferred) >= 4.5
  ? preferred : highContrast(background);

export function reviewPalette(brand) {
  const { background, foreground, accent, typeface } = brand;
  const surface = mix(background, highContrast(background), 0.07);
  const ink = readable(surface, readable(background, foreground));
  return {
    '--base': background, '--surface': surface, '--ink': ink,
    '--muted': contrast(surface, mix(ink, surface, 0.24)) >= 4.5 ? mix(ink, surface, 0.24) : ink,
    '--line': mix(background, highContrast(background), 0.45),
    '--accent': accent, '--accent-ink': readable(accent, background),
    '--accent-label': readable(surface, readable(background, accent)),
    '--film': background, '--film-text': foreground, '--film-accent': accent, '--film-type': typeface,
    'color-scheme': luminance(background) < 0.18 ? 'dark' : 'light',
  };
}
