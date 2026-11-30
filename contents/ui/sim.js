/*
    The inhabitants of the aquarium and how they move.

    Ported from atlantis.c, swim.c, scuttle.c, float.c and util.c of the Compiz
    "atlantis" plugin:
    SPDX-FileCopyrightText: 2007-2008 David Mikos <infiniteloopcounter@gmail.com>
    SPDX-FileCopyrightText: 2007 Dennis Kasprzyk <onestone@compiz.org>

    SPDX-License-Identifier: GPL-2.0-or-later
*/

.pragma library

/*
    Coordinates

    Creatures use the coordinates of atlantis: x points at the first desktop, y
    is sideways and z is the height, all in tank units (see tank.js). A creature
    at (x, y, z) is drawn at scene position (y, z, x). psi is the heading in
    degrees in the x/y plane, theta the pitch.

    The state lives in this library rather than in the scene, because the scene
    is destroyed every time the cube is put away and the fish should not start
    over each time it is shown again.
*/

const BUTTERFLYFISH = 0;
const CHROMIS = 1;
const CHROMIS2 = 2;
const CHROMIS3 = 3;
const FISH = 4;
const FISH2 = 5;
const DOLPHIN = 6;
const SHARK = 7;
const WHALE = 8;
const CRAB = 9;

const CORAL = 0;
const CORAL2 = 1;
const AERATOR = 2;

// Fish are split in groups so that only some of them rethink where the school
// is heading on any one step.
const NUM_GROUPS = 6;
const BUBBLES_PER_AERATOR = 20;

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

// Atlantis moves everything by a fixed amount per painted frame. Here one such
// frame is 1/60 s, however fast the screen refreshes.
const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

// What can live in the tank, in the order atlantis lists them. `setting` is
// the name of the setting that says how many there are. Sizes and colours are
// the defaults of atlantis where it has any.
const CREATURES = [
    { setting: "NumButterflyfish", type: BUTTERFLYFISH, size: 4000, color: [1.0, 1.0, 1.0] },
    { setting: "NumChromis", type: CHROMIS, size: 3500, color: [0.376, 0.627, 1.0] },
    { setting: "NumChromis2", type: CHROMIS2, size: 3500, color: [0.2, 0.75, 0.55] },
    { setting: "NumChromis3", type: CHROMIS3, size: 3500, color: [1.0, 0.439, 0.0] },
    { setting: "NumFish", type: FISH, size: 3500, color: [1.0, 1.0, 0.0] },
    { setting: "NumFish2", type: FISH2, size: 3500, color: [0.9, 0.35, 0.55] },
    { setting: "NumDolphins", type: DOLPHIN, size: 3500, color: [0.55, 0.62, 0.72] },
    { setting: "NumSharks", type: SHARK, size: 3500, color: [0.5, 0.52, 0.56] },
    { setting: "NumWhales", type: WHALE, size: 9000, color: [0.3, 0.36, 0.48] },
    { setting: "NumCrabs", type: CRAB, size: 4000, color: [1.0, 0.0, 0.0] },
];
const PLANTS = [
    { setting: "NumCorals", type: CORAL, size: 5000, color: [0.0, 0.816, 0.063] },
    { setting: "NumCorals2", type: CORAL2, size: 5000, color: [0.0, 0.816, 0.063] },
    { setting: "NumAerators", type: AERATOR, size: 800, color: [0.5, 0.565, 1.0] },
];

// Turns the settings into the list of groups to create. `settings` is anything
// with a number for each `setting` above.
function population(settings) {
    function groups(kinds) {
        const result = [];
        for (let i = 0; i < kinds.length; ++i) {
            const count = Math.max(0, Math.min(200, Math.floor(Number(settings[kinds[i].setting]) || 0)));
            if (count > 0) {
                result.push({ type: kinds[i].type, count: count, size: kinds[i].size, color: kinds[i].color });
            }
        }
        return result;
    }

    const creatures = groups(CREATURES);
    const plants = groups(PLANTS);
    let key = "";
    for (let i = 0; i < creatures.length; ++i) {
        key += creatures[i].type + "x" + creatures[i].count + " ";
    }
    for (let i = 0; i < plants.length; ++i) {
        key += "p" + plants[i].type + "x" + plants[i].count + " ";
    }
    return { creatures: creatures, plants: plants, key: key };
}

const worlds = {};
let revisionCounter = 0;

function randf(x) {
    return Math.random() * x;
}

function nrand(n) {
    return Math.floor(Math.random() * n);
}

// A number in [-1, 1], biased towards 0.
function symmDistr() {
    const x = 2 * randf(1) - 1;
    return x * (1 - Math.cbrt(1 - Math.abs(x)));
}

function clamp(value, low, high) {
    return value < low ? low : (value > high ? high : value);
}

// Brings an angle in degrees into [-180, 180].
function wrap180(angle) {
    angle = angle % 360;
    if (angle > 180) {
        angle -= 360;
    } else if (angle < -180) {
        angle += 360;
    }
    return angle;
}

function similarColor(base, randomOffset, randomness) {
    const ro = randf(randomOffset) - randomOffset / 2 - randomness / 2;
    return [
        clamp(base[0] + ro + randf(randomness), 0, 1),
        clamp(base[1] + ro + randf(randomness), 0, 1),
        clamp(base[2] + ro + randf(randomness), 0, 1),
    ];
}

function mix(a, b, t) {
    return a + (b - a) * t;
}

// Interpolates between two angles in degrees, going the short way round.
function mixAngle(a, b, t) {
    return a + wrap180(b - a) * t;
}

// Height of the sand under (x, y), in tank units. This is the height field of
// tank.js (see makeWave() and sample() there), repeated here so that this
// library does not depend on another one being loaded alongside it.
function groundHeight(w, x, y) {
    const wave = w.groundWave;
    const p = (x / wave.span) * (y / wave.span);
    const h = wave.base
            + wave.amp * Math.sin(wave.phase1 + wave.freq * p)
            + wave.amp2 * Math.sin(wave.phase2 + wave.freq2 * p);
    return clamp(h, -0.5, 0.5) * 100000;
}

function setDimensions(w, shape) {
    w.hsize = shape.sides;
    w.arcAngle = 360 / shape.sides;
    w.arcRad = 2 * Math.PI / shape.sides;
    // Distance from the centre to the middle of a wall, and to a corner.
    w.sideDistance = shape.side;
    w.radius = shape.side / Math.cos(Math.PI / shape.sides);
    w.ratio = shape.ratio;
}

// Picks a spot on the floor, more likely near the walls than in the middle.
function randomLocation(w, size) {
    const sector = nrand(w.hsize);
    let ang = randf(w.arcRad) - w.arcRad / 2;
    const r = w.radius - size / 2;
    let d = randf(1);
    const factor = Math.cos(0.5 * w.arcRad) / Math.cos(0.5 * w.arcRad - Math.abs(ang));

    ang += (0.5 + sector) * w.arcRad;
    ang = ang % (2 * Math.PI);

    d = (1 - d * d) * r * factor;

    return { x: d * Math.cos(ang), y: d * Math.sin(ang) };
}

function createCreatures(w) {
    w.fish = [];
    w.crabs = [];

    for (let k = 0; k < w.population.creatures.length; ++k) {
        const group = w.population.creatures[k];
        let first = null;

        for (let j = 0; j < group.count; ++j) {
            let size = group.size;
            const color = first ? similarColor(first.color, 0.2, 0.1)
                                : similarColor(group.color, 0.2, 0.1);

            if (group.type !== CRAB) {
                if (group.type === WHALE) {
                    size /= 2;
                } else if (group.type === DOLPHIN) {
                    size *= 2;
                } else if (group.type === SHARK) {
                    size *= 3;
                }

                const fish = {
                    type: group.type,
                    size: Math.floor(randf(Math.sqrt(size)) + size),
                    speed: randf(150) + 50,
                    color: color,
                    x: randf(size),
                    y: randf(size),
                    z: (w.waterHeight - 50000) / 2 + randf(size * 0.02) - size * 0.01,
                    psi: randf(360) - 180,
                    theta: randf(100) - 50,
                    htail: 0,
                    swing: 0,
                    // Extra pitch from the beat of the tail (dolphin and
                    // whale), and how far the tail trails behind when the
                    // fish tips up or down (shark).
                    wobble: 0,
                    vtail: 0,
                    group: k,
                    boidsCounter: w.fish.length % NUM_GROUPS,
                    smoothTurnCounter: nrand(3),
                    smoothTurnAmount: nrand(3) - 1,
                    smoothTurnTh: 0,
                };
                fish.boidsPsi = fish.psi;
                fish.boidsTheta = fish.theta;
                remember(fish);
                w.fish.push(fish);
                first = first || fish;
            } else {
                const crab = {
                    type: CRAB,
                    size: Math.floor(randf(Math.sqrt(size)) + size),
                    speed: randf(100) + 50,
                    color: color,
                    x: randf(2 * size) - size,
                    y: randf(2 * size) - size,
                    // Dropped in from the middle of the water.
                    z: (w.waterHeight - 50000) / 2,
                    isFalling: true,
                    psi: randf(360),
                    theta: 0,
                    scuttlePsi: 0,
                    scuttleTheta: 0,
                    scuttleAmount: nrand(3) - 1,
                };
                remember(crab);
                w.crabs.push(crab);
                first = first || crab;
            }
        }
    }
}

function createPlants(w) {
    w.corals = [];
    w.aerators = [];
    w.bubbles = [];

    for (let k = 0; k < w.population.plants.length; ++k) {
        const group = w.population.plants[k];
        let first = null;

        for (let j = 0; j < group.count; ++j) {
            if (group.type === AERATOR) {
                const spot = randomLocation(w, group.size);
                const aerator = {
                    size: Math.floor(randf(Math.sqrt(group.size)) + group.size),
                    color: group.color,
                    x: spot.x,
                    y: spot.y,
                    z: groundHeight(w, spot.x, spot.y),
                };
                w.aerators.push(aerator);

                for (let b = 0; b < BUBBLES_PER_AERATOR; ++b) {
                    const bubble = {
                        aerator: aerator,
                        size: group.size,
                        color: group.color,
                        x: aerator.x,
                        y: aerator.y,
                        // Atlantis releases them all from the bottom at once;
                        // spread them out so there is a column straight away.
                        z: mix(aerator.z, w.waterHeight, randf(1)),
                        speed: 100 + randf(150),
                        offset: randf(2 * Math.PI),
                        counter: 0,
                    };
                    remember(bubble);
                    w.bubbles.push(bubble);
                }
            } else {
                const spot = randomLocation(w, 3 * group.size);
                const coral = {
                    type: group.type,
                    size: Math.floor(randf(Math.sqrt(group.size)) + group.size),
                    color: first ? similarColor(first.color, 0.2, 0.2)
                                 : similarColor(group.color, 0.2, 0.2),
                    psi: randf(360),
                    x: spot.x,
                    y: spot.y,
                    z: groundHeight(w, spot.x, spot.y),
                };
                w.corals.push(coral);
                first = first || coral;
            }
        }
    }
}

// Stores where a creature is now, so that drawing can blend from here to
// wherever the next step takes it.
function remember(c) {
    c.px = c.x;
    c.py = c.y;
    c.pz = c.z;
    c.ppsi = c.psi;
    c.ptheta = c.theta;
}

/*
    Returns the world for `key` (one per screen), creating or adapting it to the
    tank described by `shape`. Like atlantis: a tank that lost walls or changed
    proportions is repopulated from scratch, one that gained walls only has its
    plants moved, and the fish swim on into the extra room.

    waterHeight is the height of the surface in tank units, `inhabitants` what
    population() returned; a different population also starts the tank afresh.
    `revision` changes whenever creatures or plants have been replaced.
*/
function attach(key, shape, groundWave, waterHeight, speedFactor, inhabitants) {
    let w = worlds[key];

    if (!w || shape.sides < w.hsize || Math.abs(shape.ratio - w.ratio) > 0.0001
            || inhabitants.key !== w.population.key) {
        w = { key: key, accumulator: 0, population: inhabitants, schoolSimilarGroups: true };
        setDimensions(w, shape);
        w.groundWave = groundWave;
        w.waterHeight = waterHeight;
        w.speedFactor = speedFactor;
        createCreatures(w);
        createPlants(w);
        w.revision = ++revisionCounter;
        worlds[key] = w;
        return w;
    }

    const resized = shape.sides !== w.hsize || shape.side !== w.sideDistance;
    setDimensions(w, shape);
    w.groundWave = groundWave;
    w.waterHeight = waterHeight;
    w.speedFactor = speedFactor;
    if (resized) {
        createPlants(w);
        w.revision = ++revisionCounter;
    }
    return w;
}

// Moves the world on by dt seconds. Returns how far the world is between its
// previous step (0) and its latest one (1), for blending when drawing.
function advance(w, dt) {
    w.accumulator += Math.min(dt, 0.25);

    let steps = 0;
    while (w.accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
        step(w);
        w.accumulator -= STEP;
        ++steps;
    }
    if (w.accumulator >= STEP) {
        // Too far behind to catch up; let the time go.
        w.accumulator = 0;
    }

    return w.accumulator / STEP;
}

function step(w) {
    for (let i = 0; i < w.fish.length; ++i) {
        const fish = w.fish[i];
        remember(fish);
        fishPilot(w, i);

        // Where the tail is in its beat, as an angle.
        if (fish.type <= FISH2) {
            fish.htail = (fish.htail + 0.00025 * fish.speed * w.speedFactor) % 1;
            fish.swing = fish.htail * 2 * Math.PI;
        } else {
            // The big ones beat at a steady pace: 10 degrees a step for the
            // dolphin, 5 for the shark and the whale.
            fish.htail = (fish.htail - (fish.type === DOLPHIN ? 10 : 5) * w.speedFactor) % 360;
            fish.swing = fish.htail * RAD;

            if (fish.type === SHARK) {
                // The tail lags behind when the shark tips up or down, and
                // catches up over the next few steps.
                const dtheta = fish.theta - fish.ptheta;
                fish.vtail = clamp(fish.vtail + (dtheta - fish.vtail) * 0.1, -0.5, 0.5);
            } else {
                // The dolphin and the whale nod by a degree as the tail beats.
                fish.wobble = Math.sin((fish.htail + (fish.type === DOLPHIN ? 180 : -160)) * RAD);
            }
        }
    }

    for (let i = 0; i < w.crabs.length; ++i) {
        remember(w.crabs[i]);
        crabPilot(w, w.crabs[i]);
    }

    for (let i = 0; i < w.bubbles.length; ++i) {
        remember(w.bubbles[i]);
        bubblePilot(w, w.bubbles[i]);
    }
}

// Steers one fish: keeps it inside the tank, turns it towards where the school
// wants to go, away from walls that are in the way, and moves it forward.
function fishPilot(w, index) {
    const fish = w.fish[index];

    const speed = fish.speed;
    let x = fish.x;
    let y = fish.y;
    const z = fish.z;

    const maxVel = w.speedFactor * speed;
    const maxTurnAng = 15 * w.speedFactor; // left/right, in degrees
    const maxTurnTh = 5 * w.speedFactor;   // up/down, in degrees

    const minOppTurnAng = [0, 0];

    let tempAng = Math.atan2(y, x);
    let dist = Math.hypot(x, y);
    const perpDist = w.sideDistance - fish.size / 2;

    let t = Infinity;
    let iWall = 0; // the wall most in the way of the fish

    const sign = [1, -1];

    let turnAng = 0;
    let turnTh = 0;
    let prefTurnAng;

    fish.psi = wrap180(fish.psi);

    if (w.waterHeight - fish.size / 2 - z < 0 && fish.type !== DOLPHIN) {
        // dolphins are allowed to jump out of the top briefly
        fish.z = w.waterHeight - fish.size / 2;
    }

    const bottomTank = groundHeight(w, x, y);
    if (z - bottomTank - fish.size / 2 < 0) {
        // stop all fish from going too far down
        fish.z = bottomTank + fish.size / 2;
    }

    for (let i = 0; i < w.hsize; ++i) {
        const wallAng = i * w.arcRad;
        const cosAng = Math.cos((wallAng - tempAng) % (2 * Math.PI));

        // distance to the wall when not changing direction
        let tTemp = (perpDist - dist * cosAng) / Math.cos((fish.psi * RAD - wallAng) % (2 * Math.PI));

        if (cosAng > 0) {
            const d = dist * cosAng - perpDist;

            if (d > 0) {
                // Through the wall: put it back. (Atlantis pulls the fish
                // towards the centre here, which only gets it part of the way;
                // moving it straight back along the wall's normal always does.)
                x -= d * Math.cos(wallAng);
                y -= d * Math.sin(wallAng);
                fish.x = x;
                fish.y = y;
                tTemp = 0.1;
                tempAng = Math.atan2(y, x);
                dist = Math.hypot(x, y);
            }
        }

        if (tTemp < t && tTemp >= 0) {
            t = tTemp;
            iWall = i;
        }
    }

    /* Consider walls iWall and iWall + 1 for clockwise, iWall and iWall - 1 for
       anticlockwise. We want the smallest angle the fish can turn right/left
       such that it can still dodge the wall smoothly in the next step. */

    const ang = fish.psi - iWall * w.arcAngle;

    for (let j = 0; j < 2; ++j) {
        let signAng = sign[j] * ang;
        let i = iWall;

        for (let pass = 0; pass < 2; ++pass) {
            if (pass === 1) {
                // the neighbouring wall on this side
                signAng -= sign[j] * w.arcAngle;
                i = j === 0 ? (iWall + 1) % w.hsize : (iWall + w.hsize - 1) % w.hsize;
            }

            const cosAng = Math.cos((i * w.arcRad - tempAng) % (2 * Math.PI));
            const distRem = Math.abs(perpDist - dist * cosAng);

            // 90 degrees if heading straight at the wall
            let turnRem = (90 - signAng) % 360;
            if (turnRem < 0) {
                turnRem += 360;
            }

            const top = Math.sin((signAng + turnRem) * RAD) - Math.sin(signAng * RAD);
            const bottom = 2 * distRem / maxVel + Math.cos(signAng * RAD)
                         - Math.cos((signAng + turnRem) * RAD);

            let q1 = (2 * Math.atan2(top, bottom) * DEG) % 360;
            if (q1 < 0) {
                q1 += 360;
            }

            // minimum opposite turn angle
            let mota = turnRem - maxTurnAng * (turnRem / q1 - 1);
            if (turnRem / q1 <= 1 && turnRem / q1 >= 0) {
                mota = q1;
            }

            if (mota > minOppTurnAng[j] && (pass === 1 || mota < 300)) {
                minOppTurnAng[j] = mota;
            }
        }
    }

    if (fish.boidsCounter <= 0) {
        boidsAngle(w, index);
        fish.boidsCounter = Math.floor(2 + NUM_GROUPS / w.speedFactor);
    }
    fish.boidsCounter--;

    const prefTurnTh = wrap180(fish.boidsTheta - fish.theta);

    if (fish.smoothTurnCounter <= 0) {
        // Decide how to spread the turn the school wants over the next steps.
        prefTurnAng = wrap180(fish.boidsPsi - fish.psi);

        const perSize = Math.floor(10000 / fish.size);
        let divideAmount;
        switch (fish.type) {
        case SHARK:
            divideAmount = 5 + perSize + randf(perSize + 8);
            break;
        case DOLPHIN:
            divideAmount = 4 + perSize + randf(perSize + 5);
            break;
        default:
            divideAmount = 1 + perSize + randf(1.2 * 10000 / fish.size + 5);
            break;
        }
        if (divideAmount <= 1) {
            divideAmount = 1;
        }

        fish.smoothTurnCounter = Math.floor(1 + Math.abs(prefTurnAng / (divideAmount * w.speedFactor / 2)));
        turnAng = prefTurnAng / fish.smoothTurnCounter;
        fish.smoothTurnAmount = turnAng;

        turnTh = prefTurnTh / fish.smoothTurnCounter;
        fish.smoothTurnTh = turnTh;
    } else {
        turnAng = fish.smoothTurnAmount;
        turnTh = prefTurnTh;

        // As in atlantis, whether a wall forces the turn is judged against the
        // vertical turn; it is part of how the fish end up moving.
        prefTurnAng = fish.smoothTurnTh;

        if (minOppTurnAng[0] > prefTurnAng && -minOppTurnAng[0] < prefTurnAng) {
            if (Math.abs(minOppTurnAng[0] - prefTurnAng) < Math.abs(-minOppTurnAng[1] - prefTurnAng)) {
                turnAng = minOppTurnAng[0];
            } else {
                turnAng = -minOppTurnAng[1];
            }
        }
    }
    fish.smoothTurnCounter--;

    fish.speed = clamp(fish.speed + randf(40) - 20, 50, 200);

    fish.psi = wrap180(fish.psi + clamp(turnAng, -maxTurnAng, maxTurnAng));
    fish.theta = clamp(fish.theta + clamp(turnTh, -maxTurnTh, maxTurnTh), -50, 50);

    fish.x += maxVel * Math.cos(fish.psi * RAD) * Math.cos(fish.theta * RAD);
    fish.y += maxVel * Math.sin(fish.psi * RAD) * Math.cos(fish.theta * RAD);
    fish.z += maxVel * Math.sin(fish.theta * RAD);
}

// Works out which way fish i would like to head: away from walls, the surface
// and the floor, along with its own kind and away from bigger fish.
function boidsAngle(w, i) {
    const self = w.fish[i];

    const x = self.x;
    const y = self.y;
    const z = self.z;
    const psi = self.psi;
    const theta = self.theta;
    const type = self.type;

    let factor = 5 + 5 * Math.abs(symmDistr());
    const randPsi = 10 * symmDistr();
    const randTh = 10 * symmDistr();

    // (X, Y, Z) is the direction to head in
    let X = factor * Math.cos((psi + randPsi) * RAD) * Math.cos((theta + randTh) * RAD) / 50000;
    let Y = factor * Math.sin((psi + randPsi) * RAD) * Math.cos((theta + randTh) * RAD) / 50000;
    let Z = factor * Math.sin((theta + randTh) * RAD) / 50000;

    const tempAng = Math.atan2(y, x);
    const dist = Math.hypot(x, y);

    let perpDist;

    for (let j = 0; j < w.hsize; ++j) {
        // side walls
        const wTheta = j * w.arcRad;
        const cosAng = Math.cos((wTheta - tempAng) % (2 * Math.PI));

        perpDist = Math.abs(w.sideDistance - self.size / 2 - dist * cosAng);
        if (perpDist > 50000) {
            continue;
        }
        if (perpDist <= self.size / 2) {
            perpDist = self.size / 2;
        }

        factor = 1 / w.hsize;
        if (perpDist <= self.size) {
            factor *= self.size / perpDist;
        }

        X -= factor * Math.cos(wTheta) / perpDist;
        Y -= factor * Math.sin(wTheta) / perpDist;
    }

    // the surface
    perpDist = w.waterHeight - z;
    if (perpDist <= self.size / 2) {
        perpDist = self.size / 2;
    }
    factor = 1;
    if (perpDist <= self.size) {
        factor = self.size / perpDist;
    }
    Z -= factor / perpDist;

    // the floor
    perpDist = z - groundHeight(w, x, y);
    if (perpDist <= self.size / 2) {
        perpDist = self.size / 2;
    }
    factor = 1;
    if (perpDist <= self.size) {
        factor = self.size / perpDist;
    }
    Z += factor / perpDist;

    for (let j = 0; j < w.fish.length; ++j) {
        if (j === i) {
            continue;
        }
        const other = w.fish[j];

        // Positive means form a group, negative means stay away, in proportion
        // to how much the two fish matter to each other.
        factor = 1;
        if (type < other.type) {
            if (other.type <= FISH2) {
                factor = -1; // a different kind of small fish
            } else {
                factor = (type - other.type) * 3; // a shark and the like
            }
        } else if (type === other.type) {
            if (self.group !== other.group && !w.schoolSimilarGroups) {
                factor = -1;
            }
        } else {
            continue; // whales are not bothered, sharks are not bothered by fish, ...
        }

        if (w.schoolSimilarGroups) {
            if ((type === CHROMIS && (other.type === CHROMIS2 || other.type === CHROMIS3))
                    || (type === CHROMIS2 && (other.type === CHROMIS || other.type === CHROMIS3))
                    || (type === CHROMIS3 && (other.type === CHROMIS || other.type === CHROMIS2))) {
                factor = 1;
            }
        }

        const xt = other.x - x;
        const yt = other.y - y;
        const zt = other.z - z;
        let d = Math.sqrt(xt * xt + yt * yt + zt * zt);

        let th = wrap180(Math.atan2(yt, xt) * DEG - psi);

        if (Math.abs(th) < 80 && Math.abs(Math.asin(zt / d) * DEG - theta) < 80) {
            // in the field of view of the fish
            th = wrap180(other.psi - psi);

            if (factor > 0 && (Math.abs(th) > 90 || Math.abs(other.theta - theta) < 90)) {
                // A friendly fish: turn to form a group, by taking the lead or
                // by sneaking in behind.
                if (d > 25000) {
                    d = Math.pow(d, 1 + (d - 25000) / 75000);
                }

                factor /= d;
                X += factor * Math.cos(other.psi * RAD) * Math.cos(other.theta * RAD);
                Y += factor * Math.sin(other.psi * RAD) * Math.cos(other.theta * RAD);
                Z += factor * Math.sin(other.theta * RAD);
            } else {
                if (d > 25000) {
                    d = Math.pow(d, 2 + (d - 25000) / 75000);
                } else {
                    d *= d;
                }

                factor /= d;
                X += factor * xt;
                Y += factor * yt;
                Z += factor * zt;
            }
        }
    }

    // Absolute angles, not relative to where the fish is heading now.
    self.boidsPsi = Math.atan2(Y, X) * DEG;
    if (isNaN(self.boidsPsi)) {
        self.boidsPsi = psi;
    }

    self.boidsTheta = Math.asin(Z / Math.sqrt(X * X + Y * Y + Z * Z)) * DEG;
    if (isNaN(self.boidsTheta)) {
        self.boidsTheta = theta;
    }
}

// Lets a crab sink to the floor, then scuttle about on it in short bursts.
function crabPilot(w, crab) {
    let moveAmount = 0; // how much of this step went into falling
    const maxVel = crab.speed;

    let x = crab.x;
    let y = crab.y;
    let z = crab.z;

    const bottom = groundHeight(w, x, y);

    if (z > bottom) {
        const fallDist = w.speedFactor * crab.size / 5;
        z -= fallDist;

        if (z <= bottom) {
            if (crab.isFalling) {
                moveAmount = (crab.z - z) / fallDist;
            }
            z = bottom;
            crab.isFalling = false;
        } else {
            crab.scuttleAmount = 0;
            crab.isFalling = true;
        }
    }

    if (!crab.isFalling && moveAmount <= 1) {
        // walking along the floor
        let factor = w.speedFactor * (1 - moveAmount);

        if (crab.scuttleAmount <= 0) {
            crab.speed = 1 + randf(200);
            const temp = 20 / Math.sqrt(crab.speed);
            crab.scuttlePsi = randf(2 * temp) - temp;
            if (nrand(2) === 0) {
                crab.speed *= -1;
            }

            crab.scuttleTheta = 0;
            crab.scuttleAmount = Math.max(1, Math.floor((randf(30) + 7) / w.speedFactor));
        }
        crab.scuttleAmount--;

        crab.psi = (crab.psi + factor * crab.scuttlePsi) % 360;
        crab.theta = (crab.theta + factor * crab.scuttleTheta) % 360;

        factor *= maxVel;
        x += factor * Math.cos(crab.psi * RAD) * Math.cos(crab.theta * RAD);
        y += factor * Math.sin(crab.psi * RAD) * Math.cos(crab.theta * RAD);

        const ang = Math.atan2(y, x);
        for (let i = 0; i < w.hsize; ++i) {
            const cosAng = Math.cos((i * w.arcRad - ang) % (2 * Math.PI));
            if (cosAng <= 0) {
                continue;
            }

            const d = (w.sideDistance - 0.75 * crab.size) / cosAng;
            if (Math.hypot(x, y) > d) {
                x = d * Math.cos(ang);
                y = d * Math.sin(ang);
            }
        }

        z = groundHeight(w, x, y);
    }

    crab.x = x;
    crab.y = y;
    crab.z = Math.max(z, groundHeight(w, x, y));
}

// Lets a bubble wobble up to the surface, then sends it back to its aerator.
function bubblePilot(w, bubble) {
    let x = bubble.x;
    let y = bubble.y;
    let z = bubble.z;

    const perpDist = w.sideDistance - bubble.size;
    let restarted = false;

    z += w.speedFactor * bubble.speed;

    if (z > w.waterHeight - 2 * bubble.size) {
        x = bubble.aerator.x;
        y = bubble.aerator.y;
        z = bubble.aerator.z;
        bubble.speed = 100 + randf(150);
        bubble.offset = randf(2 * Math.PI);
        bubble.counter = 0;
        restarted = true;
    }
    bubble.counter++;

    let tempAng = (0.1 * bubble.counter * w.speedFactor + bubble.offset) % (2 * Math.PI);
    x += 50 * Math.sin(tempAng);
    y += 50 * Math.cos(tempAng);

    tempAng = Math.atan2(y, x);
    let dist = Math.hypot(x, y);

    for (let i = 0; i < w.hsize; ++i) {
        const cosAng = Math.cos((i * w.arcRad - tempAng) % (2 * Math.PI));
        if (cosAng <= 0) {
            continue;
        }

        const directDist = perpDist / cosAng;
        if (dist > directDist) {
            x = directDist * Math.cos(tempAng);
            y = directDist * Math.sin(tempAng);
            tempAng = Math.atan2(y, x);
            dist = Math.hypot(x, y);
        }
    }

    bubble.x = x;
    bubble.y = y;
    bubble.z = z;

    if (restarted) {
        // Do not draw it streaking down from the surface.
        remember(bubble);
    }
}
