// Checks of the code that moves a save to another device: nothing is lost, and a broken or hostile code does no harm.
// Usage: node tools/save-test.js   (exit code 0 = all pass)
const assert = require('assert');
const L = require('../www/logic.js');

let failed = 0;
function check(name, run) {
  try { run(); } catch (e) { failed++; console.log('FAIL', name, '-', e.message.split('\n')[0]); }
}
const code = (raw) => `STARS1.${Buffer.from(JSON.stringify(raw)).toString('base64')}.`;
const levels = (n) => ({
  unlocked: n, stars: { 1: 3, [n - 1]: 1 }, best: { 1: 1830, [n - 1]: 990 },
  carry: { [n]: [{ special: L.PULSAR, type: 2, orient: 'v' }, { special: L.NEUTRON, type: 0, orient: null }, { special: L.HOLE, type: -1, orient: null }] },
});
const save = {
  ...levels(37), name: 'Żółw ✦', spinLevels: levels(12), cometLevels: levels(L.COMET_LEVEL_COUNT),
  infinity: { best: 4390, wave: 6 }, spin: { best: 2160, wave: 4 }, cometEndless: { best: 70, row: 9 }, binary: { best: 6520 },
  daily: { day: 20261225, best: 2310, wave: 4, top: 5120 },
  duel: { won: { easy: 2, normal: 0, hard: 1 }, lost: { easy: 1, normal: 0, hard: 0 } },
};
const packed = L.packSave({ ...save, sound: false, blur: false, webgl: false });

check('nothing is lost, settings stay out', () => assert.deepStrictEqual(L.unpackSave(packed), save));
check('text around the code and broken lines', () => assert.deepStrictEqual(L.unpackSave(`Mój kod: ${packed.replace(/(.{40})/g, '$1\n ')} pa!`), save));
check('a code cut anywhere is refused', () => { for (let i = 0; i < packed.length; i++) assert.strictEqual(L.unpackSave(packed.slice(0, i)), null); });
check('other text is refused', () => { for (const t of ['', 'abc', 'STARS1..', 'STARS1.AAAA.', code(null), code([]), code(5), code({})]) assert.strictEqual(L.unpackSave(t), null, t); });
check('wrong types become an empty save', () => {
  const bad = L.unpackSave(code({ unlocked: 1e9, stars: null, best: 7, carry: { 1: 'x', 2: [null, { special: 'bomb' }] }, spinLevels: null, cometLevels: [], infinity: null, spin: 4, duel: null, name: 5 }));
  assert.strictEqual(bad.unlocked, L.LEVEL_COUNT);
  assert.deepStrictEqual([bad.stars, bad.best, bad.carry, bad.spinLevels.unlocked, bad.infinity.best, bad.name], [{}, {}, {}, 1, 0, undefined]);
});
check('no HTML gets into the numbers', () => {
  const html = '<img src=x onerror=alert(1)>';
  const bad = L.unpackSave(code({ unlocked: 5, stars: { 1: html }, infinity: { best: html, wave: html }, binary: { best: html }, duel: { won: { [html]: 1, easy: html } } }));
  assert.ok(!JSON.stringify(bad).includes('<'));
});
check('the help shows the version of the game', () => {
  const read = (f) => require('fs').readFileSync(`${__dirname}/../www/${f}`, 'utf8');
  assert.strictEqual(read('index.html').match(/class="version">.*<\/span> (\d+)</)[1], read('sw.js').match(/'stars-v(\d+)'/)[1]);
});

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
