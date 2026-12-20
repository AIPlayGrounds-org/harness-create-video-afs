// Narración (src/voice): subtítulos SRT y reparto de los textos en el tiempo de la escena.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draftCues, readSrt, writeSrt } from '../src/voice/narration.mjs';

test('un SRT escrito por el harness se vuelve a leer igual', () => {
  const cues = [{ start: 0, end: 1.5, text: 'Hola' }, { start: 1.5, end: 3.25, text: 'Segundo bloque' }];
  const srt = writeSrt(cues);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,500\nHola\n\n2\n/);
  assert.deepEqual(readSrt(srt), cues);
});

test('readSrt acepta saltos de línea de Windows y rechaza bloques sin tiempos', () => {
  assert.deepEqual(readSrt('1\r\n00:00:00,000 --> 00:00:02,000\r\nTexto\r\n'), [{ start: 0, end: 2, text: 'Texto' }]);
  assert.throws(() => readSrt('1\nsin tiempos\nTexto'), /SRT inválido/);
});

test('los subtítulos provisionales cubren toda la escena, en orden y en bloques cortos', () => {
  const cues = draftCues('Tu equipo pierde horas en reportes. Pulso los arma solo y los comparte cada lunes.', 6);
  assert.equal(cues[0].start, 0);
  assert.ok(Math.abs(cues.at(-1).end - 6) < 1e-9);
  for (let i = 1; i < cues.length; i++) assert.equal(cues[i].start, cues[i - 1].end);
  for (const cue of cues) assert.ok(cue.text.length <= 40, cue.text);
});
