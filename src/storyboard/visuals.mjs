// Node · Dibuja con @napi-rs/canvas los recursos generados (gráficas, tratamientos tipográficos, portadas).
import { createCanvas } from '@napi-rs/canvas';
import { mkdir } from 'node:fs/promises';
import { file, writeAtomic } from '../core/project.mjs';
import { readable } from '../core/palette.mjs';

export function graphic(brand, index, visual = {}) {
  const canvas = createCanvas(592, 390);
  const ctx = canvas.getContext('2d');
  const surface = brand.foreground;
  ctx.fillStyle = surface;
  ctx.beginPath();
  ctx.roundRect(0, 0, 592, 390, 29);
  ctx.fill();
  ctx.fillStyle = readable(surface, brand.background);
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText(brand.name.slice(0, 22), 38, 63, 510);
  if (visual.treatment === 'typographic') {
    ctx.fillStyle = brand.accent;
    ctx.fillRect(38, 121, 516, 2);
    ctx.font = 'bold 41px ' + brand.typeface + ', sans-serif';
    ctx.fillStyle = readable(surface, brand.background);
    const words = visual.label.split(/\s+/);
    const rows = [];
    for (const word of words) {
      const current = rows.at(-1);
      if (current && ctx.measureText(current + ' ' + word).width <= 516) rows[rows.length - 1] += ' ' + word;
      else rows.push(word);
    }
    rows.slice(0, 4).forEach((row, line) => ctx.fillText(row, 38, 180 + line * 47, 516));
    return canvas.toBuffer('image/png');
  }
  ctx.font = '22px sans-serif';
  ctx.fillText(visual.label || 'Datos de ejemplo', 38, 110, 516);
  const sizes = [100, 150, 126, 194, 160, 219];
  sizes.forEach((height, i) => {
    ctx.fillStyle = i === index + 2 ? brand.background : brand.accent;
    ctx.beginPath();
    ctx.roundRect(42 + i * 88, 337 - height, 60, height, 9);
    ctx.fill();
  });
  ctx.fillStyle = readable(surface, brand.background);
  ctx.font = '17px sans-serif';
  ctx.fillText('Datos de ejemplo', 38, 369);
  return canvas.toBuffer('image/png');
}

export async function draftGraphics(project, storyboard, revision) {
  const dir = 'review/' + revision.slice(0, 12);
  await mkdir(file(project, dir), { recursive: true });
  await Promise.all(storyboard.scenes.map((scene, index) =>
    writeAtomic(file(project, dir + '/' + scene.id + '.png'), graphic(storyboard.brand, index, scene.visual))));
  return dir;
}
