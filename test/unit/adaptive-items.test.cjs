const test = require('node:test');
const assert = require('node:assert/strict');
const { chooseAdaptiveItems } = require('../../dist/modules/lectura/domain/adaptive-items');

const momentos = [
  'ANTES',
  'ANTES',
  'DURANTE',
  'DURANTE',
  'DURANTE',
  'DURANTE',
  'DESPUES',
  'DESPUES',
  'DESPUES',
  'DESPUES',
];
const habilidades = ['LIT', 'INF', 'LIT', 'VOC', 'INF', 'CRI', 'ARG', 'INF', 'LIT', 'CRI'];
const items = momentos.map((momento, i) => ({ id: 'i' + i, momento, habilidad: habilidades[i] }));

test('un cuento corto conserva todas sus preguntas', () => {
  const corto = items.slice(0, 6);
  assert.deepEqual(
    chooseAdaptiveItems(corto, {}),
    corto.map((x) => x.id),
  );
});

test('un cuento largo queda en 8 preguntas, en el orden del cuento y con los tres momentos', () => {
  const ids = chooseAdaptiveItems(items, {});
  assert.equal(ids.length, 8);
  assert.deepEqual(
    ids,
    [...ids].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))),
  );
  const elegidos = items.filter((x) => ids.includes(x.id));
  for (const m of ['ANTES', 'DURANTE', 'DESPUES'])
    assert.ok(
      elegidos.some((x) => x.momento === m),
      m,
    );
});

test('la habilidad más baja del niño recibe más preguntas', () => {
  const ids = chooseAdaptiveItems(items, { LIT: 95, INF: 20, VOC: 90, CRI: 90, ARG: 90 }, 6);
  const inferir = items.filter((x) => ids.includes(x.id) && x.habilidad === 'INF').length;
  assert.equal(inferir, 3);
  const otro = chooseAdaptiveItems(items, { LIT: 10, INF: 95, VOC: 90, CRI: 90, ARG: 90 }, 6);
  assert.equal(items.filter((x) => otro.includes(x.id) && x.habilidad === 'LIT').length, 3);
});

test('siempre conserva una respuesta escrita para que la docente la revise', () => {
  const conEscritura = items.map((x) => ({
    ...x,
    modalidad: x.id === 'i9' ? 'ESCRITURA' : 'SELECCION',
  }));
  const ids = chooseAdaptiveItems(conEscritura, { CRI: 99, LIT: 10, INF: 10, VOC: 10, ARG: 10 }, 5);
  assert.ok(ids.includes('i9'));
  assert.equal(ids.length, 5);
});

test('en un cuento de 20 preguntas la habilidad más baja recibe 3 de las 8', () => {
  const skills = [
    'LIT',
    'LIT',
    'CRI',
    'ARG',
    'INF',
    'LIT',
    'ARG',
    'ARG',
    'ARG',
    'CRI',
    'CRI',
    'CRI',
    'VOC',
    'VOC',
    'VOC',
    'INF',
    'INF',
    'INF',
    'LIT',
    'LIT',
  ];
  const moments = skills.map((_, i) => (i < 4 ? 'ANTES' : i < 12 ? 'DURANTE' : 'DESPUES'));
  const largo = skills.map((habilidad, i) => ({ id: 'x' + i, habilidad, momento: moments[i] }));
  const ids = chooseAdaptiveItems(largo, { LIT: 80, INF: 15, VOC: 75, CRI: 70, ARG: 70 });
  assert.equal(ids.length, 8);
  assert.equal(largo.filter((x) => ids.includes(x.id) && x.habilidad === 'INF').length, 3);
  assert.equal(new Set(largo.filter((x) => ids.includes(x.id)).map((x) => x.habilidad)).size, 5);
});
