const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8').replace('.pragma library', '');
const Qt = { vector3d: (x, y, z) => ({ x, y, z }), vector4d: (x, y, z, w) => ({ x, y, z, w }), vector2d: (x, y) => ({ x, y }) };
const M = new Function('Qt', src + '\nreturn { data, mesh };')(Qt);
let bad = 0;
for (const name of Object.keys(M.data)) for (const part of ['tinted', 'fixed']) {
    const m = M.mesh(name, part); if (!m) continue;
    const moving = m.swings.filter(s => s.x > 0);
    const ok = m.swings.length === 0 || m.swings.length === m.positions.length;
    if (!ok) bad++;
    const zs = m.positions.map(p => p.z); const big = m.swings.map((s, i) => [s.x, i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    console.log(name.padEnd(9), part.padEnd(7), ok ? 'ok ' : 'BAD', 'vertices', String(m.positions.length).padStart(4), 'swinging', String(moving.length).padStart(3), moving.length ? 'widest ' + Math.max(...moving.map(s => s.x)).toFixed(0) + ' at z ' + big.map(b => zs[b[1]].toFixed(0)).join(',') + ' (model z ' + Math.min(...zs).toFixed(0) + '..' + Math.max(...zs).toFixed(0) + ')' : '');
}
console.log(bad ? 'PROBLEMS' : 'SWING DATA OK');
