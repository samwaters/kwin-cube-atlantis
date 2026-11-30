const fs = require('fs');
const dir = process.argv[2];
const strip = s => s.replace(/^\.pragma library$/m, '').replace(/^\.import .*$/m, '');
const Qt = { vector3d: (x, y, z) => ({ x, y, z }) };
const Tank = new Function('Qt', strip(fs.readFileSync(dir + '/tank.js', 'utf8')) + '\nreturn { makeShape, makeWave, heightAt };')(Qt);
const Sim = new Function(strip(fs.readFileSync(dir + '/sim.js', 'utf8')) + '\nreturn { attach, advance, step, mixAngle, STEP, worlds, groundHeight, population };')();

const DEFAULTS = { NumButterflyfish: 5, NumChromis: 5, NumChromis3: 5, NumFish: 5, NumCrabs: 5, NumCorals: 8, NumCorals2: 8, NumAerators: 1 };
const BIG = Object.assign({}, DEFAULTS, { NumDolphins: 2, NumSharks: 2, NumWhales: 1, NumChromis2: 3, NumFish2: 3 });
let failures = 0;
const check = (c, m) => { if (!c) { failures++; if (failures < 15) console.log('FAIL', m); } };

function outside(w, x, y, margin) { // how far beyond the walls (shrunk by margin); <= 0 means inside
    let worst = -Infinity;
    for (let i = 0; i < w.hsize; ++i) worst = Math.max(worst, x * Math.cos(i * w.arcRad) + y * Math.sin(i * w.arcRad) - (w.sideDistance - margin));
    return worst;
}

for (const [sides, width, height, sf] of [[3, 1920, 1080, 1], [4, 1920, 1080, 1], [4, 1080, 1920, 1], [5, 2560, 1440, 1], [8, 1920, 1080, 3], [20, 3440, 1440, 0.5]]) {
    const apothem = Math.max(1, 0.5 * width / Math.tan(Math.PI / sides) - 2);
    const shape = Tank.makeShape(sides, width, height, apothem);
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    const w = Sim.attach('s' + sides + width, shape, gw, 35000, sf, Sim.population(DEFAULTS));
    check(w.fish.length === 20 && w.crabs.length === 5 && w.corals.length === 16 && w.bubbles.length === 20, 'population');
    for (const c of w.corals) check(outside(w, c.x, c.y, 0) <= 1 && Math.abs(c.z - Tank.heightAt(gw, c.y, c.x)) < 1e-6, 'coral placed inside, on the sand');

    let maxOut = -Infinity, maxAbove = -Infinity, maxBelow = -Infinity, maxStep = 0, maxTurn = 0, crabOut = -Infinity, bubbleOut = -Infinity;
    let rSum = 0, zSum = 0, n = 0, nearWall = 0, crabsLanded = 0, moved = 0;
    const start = w.fish.map(f => [f.x, f.y]);
    const STEPS = 30000;
    for (let s = 0; s < STEPS; ++s) {
        Sim.step(w);
        for (const f of w.fish) {
            if (![f.x, f.y, f.z, f.psi, f.theta, f.speed, f.htail].every(Number.isFinite)) { check(false, 'fish NaN at step ' + s); s = STEPS; break; }
            const o = outside(w, f.x, f.y, f.size / 2);
            maxOut = Math.max(maxOut, o);
            maxAbove = Math.max(maxAbove, f.z - (w.waterHeight - f.size / 2));
            maxBelow = Math.max(maxBelow, (Tank.heightAt(gw, f.y, f.x) + f.size / 2) - f.z);
            maxStep = Math.max(maxStep, Math.hypot(f.x - f.px, f.y - f.py, f.z - f.pz));
            maxTurn = Math.max(maxTurn, Math.abs(Sim.mixAngle(f.ppsi, f.psi, 1) - f.ppsi));
            if (s > 2000) { rSum += Math.hypot(f.x, f.y) / w.sideDistance; zSum += f.z; n++; if (o > -f.size) nearWall++; }
        }
        for (const c of w.crabs) {
            check(Number.isFinite(c.x + c.y + c.z + c.psi), 'crab NaN');
            crabOut = Math.max(crabOut, outside(w, c.x, c.y, 0.75 * c.size));
            check(c.z >= Tank.heightAt(gw, c.y, c.x) - 1e-6, 'crab above sand');
        }
        for (const b of w.bubbles) {
            check(Number.isFinite(b.x + b.y + b.z), 'bubble NaN');
            bubbleOut = Math.max(bubbleOut, outside(w, b.x, b.y, b.size));
            check(b.z <= w.waterHeight + 1 && b.z >= -50000 - 1, 'bubble height');
        }
    }
    crabsLanded = w.crabs.filter(c => !c.isFalling).length;
    moved = w.fish.filter((f, i) => Math.hypot(f.x - start[i][0], f.y - start[i][1]) > 1000).length;
    check(maxOut < 400 * sf, 'fish stay inside walls (worst ' + maxOut.toFixed(0) + ')');
    check(maxAbove < 250 * sf, 'fish stay under the surface (worst ' + maxAbove.toFixed(0) + ')');
    check(maxBelow < 250 * sf, 'fish stay above the sand (worst ' + maxBelow.toFixed(0) + ')');
    check(maxStep <= 2 * 200 * sf, 'fish step length bounded (worst ' + maxStep.toFixed(0) + ')'); console.log('  longest single step', maxStep.toFixed(0), 'of at most', 200 * sf, 'swimming');
    check(maxTurn <= 15 * sf + 1e-6, 'fish turn per step bounded');
    check(crabOut < 1 && crabsLanded === 5, 'crabs inside and landed');
    check(bubbleOut < 1, 'bubbles inside');
    console.log(`sides=${sides} ${width}x${height} speed=${sf} sideDistance=${w.sideDistance.toFixed(0)} | fish: worst beyond wall ${maxOut.toFixed(0)}, above surface ${maxAbove.toFixed(0)}, below sand ${maxBelow.toFixed(0)}, mean r/apothem ${(rSum / n).toFixed(2)}, mean height ${(zSum / n).toFixed(0)}, near a wall ${(100 * nearWall / n).toFixed(1)}% of the time, ${moved}/20 moved`);
}

// advance(): fixed steps and blending
{
    const shape = Tank.makeShape(4, 1920, 1080, 958);
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    const w = Sim.attach('adv', shape, gw, 35000, 1, Sim.population(DEFAULTS));
    const rev = w.revision;
    let a = Sim.advance(w, 1 / 144); check(a > 0.41 && a < 0.42, '144 Hz frame: no step yet, alpha ' + a);
    a = Sim.advance(w, 1 / 144); check(a > 0.83 && a < 0.84, 'second frame alpha ' + a);
    a = Sim.advance(w, 1 / 144); check(a > 0.24 && a < 0.26, 'third frame stepped once, alpha ' + a);
    a = Sim.advance(w, 10); check(a >= 0 && a < 1, 'long stall does not spiral, alpha ' + a);
    // same tank again: same world, nothing replaced
    check(Sim.attach('adv', Tank.makeShape(4, 1920, 1080, 958), gw, 35000, 1, Sim.population(DEFAULTS)) === w && w.revision === rev, 'reattach keeps the world');
    const fishBefore = w.fish[0];
    // more walls: fish kept, plants moved
    const w5 = Sim.attach('adv', Tank.makeShape(5, 1920, 1080, 1319), gw, 35000, 1, Sim.population(DEFAULTS));
    check(w5 === w && w.fish[0] === fishBefore && w.revision !== rev && w.hsize === 5, 'growing keeps the fish, moves the plants');
    // fewer walls: everything new
    const w3 = Sim.attach('adv', Tank.makeShape(3, 1920, 1080, 552), gw, 35000, 1, Sim.population(DEFAULTS));
    check(w3 !== w && w3.fish[0] !== fishBefore && w3.hsize === 3, 'shrinking repopulates');
}
{
    // a tank with the big ones in it, and a population change
    const shape = Tank.makeShape(4, 1920, 1080, 958);
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    const w0 = Sim.attach('big', shape, gw, 35000, 1, Sim.population(DEFAULTS));
    const w = Sim.attach('big', shape, gw, 35000, 1, Sim.population(BIG));
    check(w !== w0 && w.fish.length === 31, 'changing the population repopulates: ' + w.fish.length + ' fish');
    check(Sim.attach('big', shape, gw, 35000, 1, Sim.population(BIG)) === w, 'same population keeps the world');
    let worst = -Infinity, bad = 0;
    for (let s = 0; s < 30000; ++s) {
        Sim.step(w);
        for (const f of w.fish) {
            if (![f.x, f.y, f.z, f.psi, f.theta, f.swing].every(Number.isFinite)) bad++;
            worst = Math.max(worst, outside(w, f.x, f.y, f.size / 2));
        }
    }
    const big = w.fish.filter(f => f.type >= 6);
    check(bad === 0, 'big tank: no NaN');
    check(worst < 400, 'big tank: fish stay inside (worst ' + worst.toFixed(0) + ')');
    console.log('big tank: types', [...new Set(w.fish.map(f => f.type))].join(','), '| sizes of dolphin/shark/whale', big.map(f => f.type + ':' + f.size).join(' '), '| worst beyond wall', worst.toFixed(0));
    check(Sim.population({}).creatures.length === 0 && Sim.population({ NumCrabs: 'x', NumFish: -3, NumWhales: 999 }).creatures[0].count === 200, 'population() tolerates bad numbers');
}
{
    // the small motions of the big ones
    const shape = Tank.makeShape(4, 1920, 1080, 958);
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    const w = Sim.attach('motion', shape, gw, 35000, 1, Sim.population({ NumDolphins: 2, NumSharks: 3, NumWhales: 1, NumFish: 3 }));
    let wobbleMax = 0, vtailMax = 0, otherMoved = 0, bad = 0;
    for (let s = 0; s < 20000; ++s) {
        Sim.step(w);
        for (const f of w.fish) {
            if (!Number.isFinite(f.wobble) || !Number.isFinite(f.vtail)) bad++;
            if (f.type === 6 || f.type === 8) wobbleMax = Math.max(wobbleMax, Math.abs(f.wobble));
            else if (f.type === 7) vtailMax = Math.max(vtailMax, Math.abs(f.vtail));
            if (f.type < 6 && (f.wobble !== 0 || f.vtail !== 0)) otherMoved++;
            if (f.type !== 7 && f.vtail !== 0) otherMoved++;
        }
    }
    check(bad === 0, 'wobble and tail flex are numbers');
    check(wobbleMax > 0.9 && wobbleMax <= 1, 'dolphin and whale nod by up to a degree (' + wobbleMax.toFixed(3) + ')');
    check(vtailMax > 0.05 && vtailMax <= 0.5, 'shark tail trails by up to 0.5 (' + vtailMax.toFixed(3) + ')');
    check(otherMoved === 0, 'small fish have neither');
    console.log('motion: nod up to', wobbleMax.toFixed(2), 'degrees; shark tail flex up to', vtailMax.toFixed(2));
}
{
    // schooling of similar kinds: with it on, plain and striped chromis should
    // end up closer together than with it off
    const shape = Tank.makeShape(4, 1920, 1080, 958);
    const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
    function meanGap(on, run) {
        const w = Sim.attach('school' + on + run, shape, gw, 35000, 1, Sim.population({ NumChromis: 5, NumChromis3: 5 }));
        check(w.schoolSimilarGroups === true, 'schooling is on in a new world');
        w.schoolSimilarGroups = on;
        let sum = 0, n = 0;
        for (let s = 0; s < 40000; ++s) {
            Sim.step(w);
            if (s > 5000 && s % 20 === 0) {
                for (const a of w.fish) for (const b of w.fish) if (a.type === 1 && b.type === 3) { sum += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); n++; }
            }
        }
        return sum / n;
    }
    let on = 0, off = 0;
    for (let run = 0; run < 4; ++run) { on += meanGap(true, run) / 4; off += meanGap(false, run) / 4; }
    console.log('schooling: mean distance between plain and striped chromis, on', on.toFixed(0), 'off', off.toFixed(0));
    check(on < off, 'schooling brings the chromis kinds together');
}
console.log(failures === 0 ? 'ALL CHECKS PASSED' : failures + ' FAILURES');
{
    let worst = 0;
    for (const ratio of [0.5625, 1, 1.778, 2.389]) {
        const gw = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, ratio);
        for (let i = 0; i < 20000; ++i) {
            const x = (Math.random() - 0.5) * 1.5e6, y = (Math.random() - 0.5) * 1.5e6;
            worst = Math.max(worst, Math.abs(Sim.groundHeight({ groundWave: gw }, x, y) - Tank.heightAt(gw, y, x)));
        }
    }
    console.log('sand height: sim.js vs tank.js, worst difference', worst, worst < 1e-6 ? 'OK' : 'MISMATCH');
}
