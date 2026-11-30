const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8').replace('.pragma library', '');
const Qt = { vector3d: (x, y, z) => ({ x, y, z }), vector4d: (x, y, z, w) => ({ x, y, z, w }), vector2d: (x, y) => ({ x, y }) };
const M = new Function('Qt', src + '\nreturn { data, mesh };')(Qt);
let bad = 0;
for (const name of Object.keys(M.data)) for (const part of ['tinted', 'fixed']) {
    const m = M.mesh(name, part);
    if (!m) { console.log(name, part, 'none'); continue; }
    const n = m.positions.length;
    if (m.normals.length !== n || m.colors.length !== n || m.indexes.length % 3) { bad++; console.log('BAD lengths', name, part); }
    if (Math.max(...m.indexes) !== n - 1 || Math.min(...m.indexes) !== 0) { bad++; console.log('BAD index range', name, part); }
    for (const v of m.normals) { const l = Math.hypot(v.x, v.y, v.z); if (!(l > 0.9 && l < 1.1)) { bad++; console.log('BAD normal', name, part, l); break; } }
    const ext = a => [Math.min(...m.positions.map(p => p[a])).toFixed(0), Math.max(...m.positions.map(p => p[a])).toFixed(0)];
    const cols = [...new Set(m.colors.map(c => [c.x, c.y, c.z].join(' ')))];
    if (typeof M.data[name].tinted !== 'string') { bad++; console.log('BAD not JSON text', name); } console.log(name.padEnd(9), part.padEnd(7), 'verts', String(n).padStart(4), 'x', ext('x'), 'y', ext('y'), 'z', ext('z'), 'colours', cols.length <= 4 ? cols.join(' | ') : cols.length);
}
console.log(bad ? bad + ' PROBLEMS' : 'MODELS OK');
