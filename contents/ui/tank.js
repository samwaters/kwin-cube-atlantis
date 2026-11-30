/*
    Tank geometry for the aquarium inside the cube.

    Ported from water.c of the Compiz "atlantis" plugin:
    SPDX-FileCopyrightText: 2007-2008 David Mikos <infiniteloopcounter@gmail.com>
    SPDX-FileCopyrightText: 2007 Dennis Kasprzyk <onestone@compiz.org>

    SPDX-License-Identifier: GPL-2.0-or-later
*/

.pragma library

/*
    Units and axes

    Everything here is in "tank units", the same units atlantis uses: the tank is
    100000 units tall, with the floor at -50000 and the ceiling at +50000. The
    Aquarium node scales tank units to pixels.

    Axes are the scene's: Y is up, +Z points at the first desktop. The tank is a
    regular prism with one wall per desktop; wall i has its outward normal rotated
    i * 360 / sides degrees about Y, starting from +Z and turning towards +X. That
    is exactly how Cube.qml places face i, so wall i sits behind desktop i + 1.
*/

const WORLD = 100000;
const HALF = 50000;

// Rows of triangles between the centre and a wall. Atlantis defaults to 8; the
// water is rebuilt every frame, so use fewer when there are many walls.
function rowsFor(sides) {
    if (sides <= 4) {
        return 8;
    }
    if (sides <= 8) {
        return 4;
    }
    return 2;
}

// Describes the prism. faceWidth, faceHeight and apothem are in pixels; apothem
// is the distance from the centre to the middle of a wall. Returns null when
// there is no tank to build (fewer than 3 desktops, or no size yet).
function makeShape(sides, faceWidth, faceHeight, apothem) {
    if (!(sides >= 3) || !(faceWidth > 0) || !(faceHeight > 0) || !(apothem > 0)) {
        return null;
    }
    return {
        sides: sides,
        rows: rowsFor(sides),
        side: apothem * WORLD / faceHeight,
        ratio: faceWidth / faceHeight,
    };
}

// A height field: base + amp * sin(phase1 + freq * u * v) + amp2 * sin(phase2 + freq2 * u * v).
// Heights are fractions of the tank height (-0.5 is the floor, 0.5 the ceiling).
function makeWave(base, amp, freq, amp2, freq2, phase1, phase2, ratio) {
    return {
        base: base,
        amp: amp,
        freq: freq,
        amp2: amp2,
        freq2: freq2,
        phase1: phase1,
        phase2: phase2,
        // Horizontal scale of the pattern. Atlantis evaluates it in cube units,
        // where a face is as wide as it is tall, hence the aspect ratio.
        span: WORLD * ratio,
        ratio: ratio,
    };
}

// Evaluates a height field at (x, z) and stores the height and the unit normal
// in `out` (y, nx, ny, nz).
function sample(wave, x, z, out) {
    const u = x / wave.span;
    const v = z / wave.span;
    const p = u * v;

    const h = wave.base
            + wave.amp * Math.sin(wave.phase1 + wave.freq * p)
            + wave.amp2 * Math.sin(wave.phase2 + wave.freq2 * p);

    if (h >= 0.5 || h <= -0.5) {
        // Clipped against the ceiling or the floor.
        out.y = h > 0 ? HALF : -HALF;
        out.nx = 0;
        out.ny = 1;
        out.nz = 0;
        return;
    }

    const c = wave.amp * wave.freq * Math.cos(wave.phase1 + wave.freq * p)
            + wave.amp2 * wave.freq2 * Math.cos(wave.phase2 + wave.freq2 * p);
    const slopeX = c * v / wave.ratio;
    const slopeZ = c * u / wave.ratio;
    const length = Math.sqrt(slopeX * slopeX + 1 + slopeZ * slopeZ);

    out.y = h * WORLD;
    out.nx = -slopeX / length;
    out.ny = 1 / length;
    out.nz = -slopeZ / length;
}

// Height of a height field at (x, z), in tank units.
function heightAt(wave, x, z) {
    const out = {};
    sample(wave, x, z, out);
    return out.y;
}

/*
    The horizontal layout shared by the ground and the water surface.

    Vertex 0 is the centre. Ring r (1..rows) holds sides * r vertices: for each
    wall j, r points running along the wall from corner j - 1 towards corner j,
    scaled by r / rows. Corner j lies between walls j and j + 1.
*/
function surfaceIndex(sides, r, j, k) {
    if (r === 0) {
        return 0;
    }
    if (k === r) {
        j = (j + 1) % sides;
        k = 0;
    }
    return 1 + sides * r * (r - 1) / 2 + j * r + k;
}

const gridCache = {};
let gridCacheSize = 0;

function grid(shape) {
    const key = shape.sides + "/" + shape.rows + "/" + shape.side;
    let g = gridCache[key];
    if (g) {
        return g;
    }

    const sides = shape.sides;
    const rows = shape.rows;
    const step = 2 * Math.PI / sides;
    const radius = shape.side / Math.cos(Math.PI / sides);

    const cornerX = [];
    const cornerZ = [];
    const wallX = [];
    const wallZ = [];
    for (let j = 0; j < sides; ++j) {
        cornerX.push(radius * Math.sin((j + 0.5) * step));
        cornerZ.push(radius * Math.cos((j + 0.5) * step));
        wallX.push(Math.sin(j * step));
        wallZ.push(Math.cos(j * step));
    }

    const xs = [0];
    const zs = [0];
    for (let r = 1; r <= rows; ++r) {
        const f = r / rows;
        for (let j = 0; j < sides; ++j) {
            const a = (j + sides - 1) % sides;
            for (let k = 0; k < r; ++k) {
                const t = k / r;
                xs.push(f * (cornerX[a] + (cornerX[j] - cornerX[a]) * t));
                zs.push(f * (cornerZ[a] + (cornerZ[j] - cornerZ[a]) * t));
            }
        }
    }

    // Triangles of the surface, counter-clockwise seen from above.
    const indexes = [];
    for (let r = 1; r <= rows; ++r) {
        for (let j = 0; j < sides; ++j) {
            for (let k = 0; k < r; ++k) {
                indexes.push(surfaceIndex(sides, r, j, k),
                             surfaceIndex(sides, r, j, k + 1),
                             surfaceIndex(sides, r - 1, j, k));
                if (k < r - 1) {
                    indexes.push(surfaceIndex(sides, r - 1, j, k),
                                 surfaceIndex(sides, r, j, k + 1),
                                 surfaceIndex(sides, r - 1, j, k + 1));
                }
            }
        }
    }

    // Surface vertices along the top edge of each wall, left to right seen from outside.
    const edges = [];
    for (let j = 0; j < sides; ++j) {
        const edge = [];
        for (let k = 0; k <= rows; ++k) {
            edge.push(surfaceIndex(sides, rows, j, k));
        }
        edges.push(edge);
    }

    g = {
        key: key,
        sides: sides,
        rows: rows,
        count: xs.length,
        xs: xs,
        zs: zs,
        indexes: indexes,
        edges: edges,
        cornerX: cornerX,
        cornerZ: cornerZ,
        wallX: wallX,
        wallZ: wallZ,
    };

    if (gridCacheSize >= 16) {
        for (const old in gridCache) {
            delete gridCache[old];
        }
        gridCacheSize = 0;
    }
    gridCache[key] = g;
    ++gridCacheSize;
    return g;
}

// Appends the triangles of the walls. Each wall has rows + 1 pairs of vertices
// (top, bottom) starting at `base`, in the order produced by appendWalls().
function appendWallIndexes(g, base, indexes) {
    const perWall = (g.rows + 1) * 2;
    for (let j = 0; j < g.sides; ++j) {
        for (let k = 0; k < g.rows; ++k) {
            const top = base + j * perWall + k * 2;
            indexes.push(top, top + 1, top + 3,
                         top, top + 3, top + 2);
        }
    }
}

function emptyMesh() {
    return { positions: [], normals: [], indexes: [] };
}

// The sand: an uneven surface, closed off down to the floor so that it also
// looks solid from the side and from below.
function buildGround(shape, wave) {
    if (!shape) {
        return emptyMesh();
    }

    const g = grid(shape);
    const positions = [];
    const normals = [];
    const heights = [];
    const s = {};

    for (let i = 0; i < g.count; ++i) {
        sample(wave, g.xs[i], g.zs[i], s);
        heights.push(s.y);
        positions.push(Qt.vector3d(g.xs[i], s.y, g.zs[i]));
        normals.push(Qt.vector3d(s.nx, s.ny, s.nz));
    }

    const indexes = g.indexes.slice();

    // Walls from the edge of the surface down to the floor.
    appendWallIndexes(g, positions.length, indexes);
    for (let j = 0; j < g.sides; ++j) {
        const normal = Qt.vector3d(g.wallX[j], 0, g.wallZ[j]);
        for (let k = 0; k <= g.rows; ++k) {
            const i = g.edges[j][k];
            positions.push(Qt.vector3d(g.xs[i], heights[i], g.zs[i]));
            positions.push(Qt.vector3d(g.xs[i], -HALF, g.zs[i]));
            normals.push(normal, normal);
        }
    }

    // Underside.
    const centre = positions.length;
    const down = Qt.vector3d(0, -1, 0);
    positions.push(Qt.vector3d(0, -HALF, 0));
    normals.push(down);
    for (let j = 0; j < g.sides; ++j) {
        positions.push(Qt.vector3d(g.cornerX[j], -HALF, g.cornerZ[j]));
        normals.push(down);
    }
    for (let j = 0; j < g.sides; ++j) {
        indexes.push(centre, centre + 1 + j, centre + 1 + (j + g.sides - 1) % g.sides);
    }

    return { positions: positions, normals: normals, indexes: indexes };
}

// Triangles of the water: the surface, then one wall per side. Only depends on
// the number of sides and rows, so it is rebuilt far less often than the vertices.
function waterIndexes(shape) {
    if (!shape) {
        return [];
    }
    const g = grid(shape);
    const indexes = g.indexes.slice();
    appendWallIndexes(g, g.count, indexes);
    return indexes;
}

// Vertices of the water for the current wave state. The walls run from the
// surface down to the sand, so they never overlap the sides of the ground.
function waterVertices(shape, wave, groundWave) {
    if (!shape) {
        return { positions: [], normals: [] };
    }

    const g = grid(shape);
    const positions = [];
    const normals = [];
    const heights = [];
    const s = {};

    for (let i = 0; i < g.count; ++i) {
        sample(wave, g.xs[i], g.zs[i], s);
        heights.push(s.y);
        positions.push(Qt.vector3d(g.xs[i], s.y, g.zs[i]));
        normals.push(Qt.vector3d(s.nx, s.ny, s.nz));
    }

    for (let j = 0; j < g.sides; ++j) {
        const normal = Qt.vector3d(g.wallX[j], 0, g.wallZ[j]);
        for (let k = 0; k <= g.rows; ++k) {
            const i = g.edges[j][k];
            sample(groundWave, g.xs[i], g.zs[i], s);
            const bottom = s.y;
            const top = Math.max(heights[i], bottom);
            positions.push(Qt.vector3d(g.xs[i], top, g.zs[i]));
            positions.push(Qt.vector3d(g.xs[i], bottom, g.zs[i]));
            normals.push(normal, normal);
        }
    }

    return { positions: positions, normals: normals };
}
