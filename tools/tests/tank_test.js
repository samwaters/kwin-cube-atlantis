const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8').replace('.pragma library', '');
const Qt = { vector3d: (x, y, z) => ({ x, y, z }) };
const Tank = new Function('Qt', src + '\nreturn { makeShape, makeWave, buildGround, waterIndexes, waterVertices, heightAt, rowsFor };')(Qt);

let failures = 0;
function check(cond, msg) { if (!cond) { failures++; console.log('FAIL', msg); } }
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

function checkMesh(name, positions, normals, indexes, sides, side) {
    check(positions.length === normals.length, name + ' positions/normals length');
    check(indexes.length % 3 === 0, name + ' index count multiple of 3');
    let degenerate = 0, backwards = 0;
    for (let i = 0; i < indexes.length; i += 3) {
        const [a, b, c] = [indexes[i], indexes[i + 1], indexes[i + 2]];
        check(a >= 0 && a < positions.length && b >= 0 && b < positions.length && c >= 0 && c < positions.length, name + ' index in range');
        const n = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]));
        const len = Math.sqrt(dot(n, n));
        if (len < 1e-3) { degenerate++; continue; }
        // Face normal must agree with every vertex normal (correct winding).
        for (const v of [a, b, c]) if (dot(n, normals[v]) <= 0) backwards++;
    }
    check(backwards === 0, name + ' winding agrees with normals (' + backwards + ' disagree)');
    for (const n of normals) check(Math.abs(dot(n, n) - 1) < 1e-6, name + ' unit normal');
    // Everything must be inside the prism and between floor and ceiling.
    for (const p of positions) {
        check(p.y >= -50000 - 1e-6 && p.y <= 50000 + 1e-6, name + ' height in range');
        for (let j = 0; j < sides; ++j) {
            const a = j * 2 * Math.PI / sides;
            check(p.x * Math.sin(a) + p.z * Math.cos(a) <= side + 1e-3, name + ' inside wall ' + j);
        }
    }
    return degenerate;
}

for (const sides of [3, 4, 5, 6, 8, 12, 20]) {
    const w = 1920, h = 1080;
    const apothem = 0.5 * w / Math.tan(Math.PI / sides);
    const shape = Tank.makeShape(sides, w, h, apothem);
    const rows = shape.rows;
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    const g = Tank.buildGround(shape, gw);
    const surf = sides * rows * (rows + 1) / 2 + 1;
    check(g.positions.length === surf + sides * (rows + 1) * 2 + 1 + sides, 'ground vertex count ' + sides);
    check(g.indexes.length === 3 * (sides * rows * rows + sides * rows * 2 + sides), 'ground index count ' + sides);
    const gd = checkMesh('ground' + sides, g.positions, g.normals, g.indexes, sides, shape.side);

    const idx = Tank.waterIndexes(shape);
    let wd = 0;
    for (const t of [0, 1.3, 4.0]) {
        const ww = Tank.makeWave(0.35, 0.02, 20, 0.01, 40, t, t, shape.ratio);
        const v = Tank.waterVertices(shape, ww, gw);
        check(v.positions.length === surf + sides * (rows + 1) * 2, 'water vertex count ' + sides);
        check(Math.max(...idx) === v.positions.length - 1, 'water max index ' + sides);
        wd = checkMesh('water' + sides, v.positions, v.normals, idx, sides, shape.side);
        // wall tops meet the surface, wall bottoms meet the sand
        for (let i = surf; i < v.positions.length; i += 2) {
            const top = v.positions[i], bottom = v.positions[i + 1];
            check(top.y >= bottom.y, 'water wall top above bottom');
            check(Math.abs(bottom.y - Tank.heightAt(gw, bottom.x, bottom.z)) < 1e-6, 'water wall bottom on sand');
            check(Math.abs(top.y - Tank.heightAt(ww, top.x, top.z)) < 1e-6, 'water wall top on surface');
        }
    }
    // the corner radius and the apothem, in pixels
    const unit = h / 100000;
    const maxR = Math.max(...g.positions.map(p => Math.hypot(p.x, p.z))) * unit;
    console.log(`sides=${sides} rows=${rows} groundVerts=${g.positions.length} waterVerts=${surf + sides * (rows + 1) * 2} tris=${idx.length / 3} cornerRadiusPx=${maxR.toFixed(1)} expected=${(apothem / Math.cos(Math.PI / sides)).toFixed(1)} degenerate(g/w)=${gd}/${wd}`);
}
check(Tank.makeShape(2, 1920, 1080, 10) === null, 'no shape for 2 sides');
check(Tank.makeShape(4, 0, 0, 0) === null, 'no shape without size');
check(Tank.buildGround(null, null).positions.length === 0, 'empty ground without shape');
check(Tank.waterIndexes(null).length === 0, 'empty water without shape');

// Wall 0 must face +Z (desktop 1) and wall 1 must be rotated towards +X, like Cube.qml.
{
    const shape = Tank.makeShape(4, 1000, 1000, 500);
    const v = Tank.waterVertices(shape, Tank.makeWave(0.35, 0, 0, 0, 0, 0, 0, 1), Tank.makeWave(-0.45, 0, 0, 0, 0, 0, 0, 1));
    const surf = 4 * 8 * 9 / 2 + 1;
    const w0 = v.positions[surf], n0 = v.normals[surf];
    const w1 = v.positions[surf + 18], n1 = v.normals[surf + 18];
    check(Math.abs(w0.z - 50000) < 1e-6 && Math.abs(n0.z - 1) < 1e-9, 'wall 0 at +Z');
    check(Math.abs(w1.x - 50000) < 1e-6 && Math.abs(n1.x - 1) < 1e-9, 'wall 1 at +X');
    check(Math.abs(w0.y - 35000) < 1e-6, 'water height 0.85 -> +35000');
}
console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' FAILURES');
process.exit(failures ? 1 : 0);
