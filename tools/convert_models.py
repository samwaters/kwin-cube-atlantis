#!/usr/bin/env python3
"""Converts the creature models of the Compiz "atlantis" plugin into contents/ui/models.js.

Usage: tools/convert_models.py /path/to/compiz-plugins-experimental/src/atlantis

The plugin stores each model as C arrays (points, normals, indices) in a header,
and draws it as a list of index ranges, each with its own material. Qt Quick 3D
wants one material per mesh, so every model is split in two:

  tinted  the parts that take the creature's colour. The vertex colour holds the
          brightness factor atlantis applies to that part (body 0.8, fins 0.64, ...).
  fixed   the parts with a colour of their own (eyes, stripes). The vertex colour
          is that colour.

The 270 degree turn about Y that every initDraw*() applies is baked into the data.
"""

import re
import sys
from pathlib import Path

# name -> (source, header, array prefix, draw function, {material: factor or (r, g, b)}, animate function)
# A material that is not listed keeps the diffuse colour from the header. The
# factors come from the initDraw*() function of each model.
MODELS = {
    "bfish": ("bfish.c", "bfish.h", "BFish", "DrawAnimatedBFish", {"UserDefined_body": 0.8}, "AnimateBFish"),
    "chromis": ("chromis.c", "chromis.h", "Chromis", "DrawAnimatedChromis", {
        "userDefined_body": 0.95, "userDefined_border": 0.7,
        "userDefined_tailfin": 0.6, "userDefined_DS_fin": 0.6}, "AnimateChromis"),
    "chromis2": ("chromis.c", "chromis.h", "Chromis", "DrawAnimatedChromis", {
        "userDefined_body": 0.95, "userDefined_border": 0.95,
        "userDefined_tailfin": 0.6, "userDefined_DS_fin": 0.6}, "AnimateChromis"),
    "chromis3": ("chromis.c", "chromis.h", "Chromis", "DrawAnimatedChromis", {
        "userDefined_body": 0.95, "userDefined_border": (1.0, 1.0, 1.0),
        "userDefined_tailfin": 0.6, "userDefined_DS_fin": 0.6}, "AnimateChromis"),
    "fish": ("fish.c", "fish.h", "Fish", "DrawAnimatedFish", {
        "UserDefined": 0.8, "UserDefined_DS_80": 0.64}, "AnimateFish"),
    "fish2": ("fish2.c", "fish2.h", "Fish2", "DrawAnimatedFish2", {
        "UserDefined": 0.8, "UserDefined_DS_85": 0.68}, "AnimateFish2"),
    # These three are drawn in one go, in the colour of the creature.
    "crab": ("crab.c", "crab.h", "Crab", "DrawCrab", None, None),
    "coral": ("coral.c", "coral.h", "Coral", "DrawCoral", None, None),
    "coral2": ("coral2.c", "coral2.h", "Coral2", "DrawCoral2", None, None),
}


# The dolphin, shark and whale come from the original atlantis screensaver and
# are stored differently: named points and normals, drawn as polygons by a set
# of functions in the header. Their bodies bend in segments, each point moving
# along one axis by amplitude * sin(beat + offset).
#
# name -> (source, header, pattern of the drawing functions, thrash, axis that
#          bends, constant added to "chomp" points, (sx, sy, sz, tz, turned))
# The last item is the transform the draw function applies: scale, then a shift
# along z, after an optional half turn about Y.
LEGACY = {
    "dolphin": ("dolphin.c", "dolphin.h", r"Dolphin\d{3}", 70.0, 1, 100.0, (1.0, 1.0, 1.0, 7000.0, True)),
    "shark": ("shark.c", "shark.h", r"Fish\d{3}", 50.0, 0, 0.0, (2.0, 1.0, 1.0, -3000.0, False)),
    "whale": ("whale.c", "whale.h", r"Whale\d{3}", 70.0, 1, 0.0, (3.0, 3.0, 3.0, 8000.0, True)),
}


def convert_legacy(source_dir, name):
    source, header, functions, thrash, axis, chomp, (sx, sy, sz, tz, turned) = LEGACY[name]
    code = (source_dir / source).read_text()
    data = (source_dir / header).read_text()

    vectors = {}
    for m in re.finditer(r"static\s+(?:const\s+)?float\s+(i?[PN]\d+)\s*\[3\]\s*=\s*\{([^}]*)\}", data):
        vectors[m.group(1)] = [float(v) for v in m.group(2).split(",")]

    # seg3 = 1.0 * thrash * sin((fish->htail + 4.0) * RRAD);
    segments = {}
    for m in re.finditer(r"(seg\d+)\s*=\s*([\d.]+)\s*\*\s*thrash\s*\*\s*sin\(\(?fish->htail(?:\s*\+\s*([\d.]+))?\)?\s*\*\s*RRAD\)", code):
        segments[m.group(1)] = (float(m.group(2)) * thrash, float(m.group(3) or 0.0))

    # P012[1] = iP012[1] + seg5 * 1.5;
    rest = {}
    swing = {}
    flex = {}
    for m in re.finditer(r"(P\d+)\[(\d)\]\s*=\s*i\1\[\2\]\s*\+\s*(\w+)(?:\s*\*\s*([\d.]+))?;", code):
        point, coordinate, variable, factor = m.group(1), int(m.group(2)), m.group(3), float(m.group(4) or 1.0)
        rest.setdefault(point, list(vectors["i" + point]))
        if variable == "chomp":
            rest[point][coordinate] += chomp * factor
        elif variable in segments:
            assert coordinate == axis and point not in swing, (name, point)
            amplitude, offset = segments[variable]
            swing[point] = (amplitude * factor, offset)
        elif variable == "segup":
            # segup = thrash * vtail: the tail trails behind, up or down, when
            # the shark tips. The point moves along y by flex * vtail.
            assert coordinate == 1 and point not in flex, (name, point)
            flex[point] = thrash * factor
        else:
            raise SystemExit("unknown animation variable %s in %s" % (variable, source))

    def place(x, y, z):
        if turned:
            x, z = -x, -z
        return [x * sx, y * sy, (z + tz) * sz]

    def turn(nx, ny, nz):
        if turned:
            nx, nz = -nx, -nz
        nx, ny, nz = nx / sx, ny / sy, nz / sz
        length = (nx * nx + ny * ny + nz * nz) ** 0.5 or 1.0
        return [nx / length, ny / length, nz / length]

    part = Part()
    part.animated = True
    scale = (sx, sy, sz)[axis]

    def vertex(point, normal):
        key = (point, normal)
        if key not in part.lookup:
            part.lookup[key] = len(part.positions) // 3
            part.positions += place(*rest.get(point, vectors[point]))
            part.normals += turn(*vectors[normal])
            part.colors += [1.0, 1.0, 1.0]
            amplitude, offset = swing.get(point, (0.0, 0.0))
            # moves along the axis by amplitude * sin(beat + offset)
            part.swings += [amplitude * scale, -offset * 3.141592653589793 / 180.0]
            part.flexes.append(flex.get(point, 0.0) * sy)
        return part.lookup[key]

    flat = 0
    for m in re.finditer(r"^(%s)\(GLenum cap\)\s*\{(.*?)^\}" % functions, data, re.S | re.M):
        # The normal is whatever was set last, as in OpenGL. A function that
        # draws before setting one gets the normal of the polygon itself.
        normal = None
        polygon = None
        for call, argument in re.findall(r"(glNormal3fv|glVertex3fv|glBegin|glEnd)\((\w*)\)", m.group(2)):
            if call == "glNormal3fv":
                normal = argument
            elif call == "glBegin":
                polygon = []
            elif call == "glVertex3fv":
                polygon.append((argument, normal))
            elif call == "glEnd":
                if any(n is None for _, n in polygon):
                    a, b, c = (rest.get(point, vectors[point]) for point, _ in polygon[:3])
                    u = [b[i] - a[i] for i in range(3)]
                    v = [c[i] - a[i] for i in range(3)]
                    face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
                    length = sum(f * f for f in face) ** 0.5 or 1.0
                    flat += 1
                    vectors["flat%d" % flat] = [f / length for f in face]
                    polygon = [(point, n or "flat%d" % flat) for point, n in polygon]
                corners = [vertex(point, n) for point, n in polygon]
                for i in range(1, len(corners) - 1):
                    part.indexes += [corners[0], corners[i], corners[i + 1]]
    if flat:
        print("%-9s %d polygons drawn before any normal was set; gave them their own" % (name, flat))
    assert part.indexes, name
    return part, Part()


def read_array(text, name):
    match = re.search(r"\b%s\s*\[\d*\]\s*=\s*\{(.*?)\};" % re.escape(name), text, re.S)
    if not match:
        raise SystemExit("array %s not found" % name)
    body = re.sub(r"//[^\n]*", "", match.group(1))
    return [float(v) for v in re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", body)]


def function_body(text, name):
    match = re.search(r"^%s\s*\([^)]*\)\s*\{(.*?)^\}" % re.escape(name), text, re.S | re.M)
    if not match:
        raise SystemExit("function %s not found" % name)
    return match.group(1)


def draw_groups(body, prefix):
    """Yields (material, mode, count, offset) for every glDrawElements call."""
    material = None
    for line in body.splitlines():
        m = re.search(r"glMaterialfv\s*\(\s*\w+\s*,\s*GL_DIFFUSE\s*,\s*(\w+)_diffuse\s*\)", line)
        if m:
            material = m.group(1)
            continue
        m = re.search(r"glDrawElements\s*\(\s*(\w+)\s*,\s*(\d+)\s*,\s*GL_UNSIGNED_INT\s*,"
                      r"\s*&\(%sIndices\[(\d+)\]\)\)" % re.escape(prefix), line)
        if m:
            mode = m.group(1)
            if mode == "cap":
                mode = "GL_TRIANGLES"
            yield material, mode, int(m.group(2)), int(m.group(3))


def swings(body, prefix):
    """Reads an Animate*() function: {vertex: (rest, amplitude, phase)}.

    Each animated vertex has its third coordinate replaced every frame by
    rest + amplitude * sin(w - phase), where w runs from 0 to 2 pi over one
    beat of the tail. Some vertices simply copy another one.
    """
    result = {}
    copies = {}
    for line in body.splitlines():
        m = re.match(r"\s*%sPoints\[2\+3\*(\d+)\]\s*=\s*([-\d.]+)\+([\d.]+)\*sinf\(w-([\d.]+)\);" % re.escape(prefix), line)
        if m:
            result[int(m.group(1))] = (float(m.group(2)), float(m.group(3)), float(m.group(4)))
            continue
        m = re.match(r"\s*%sPoints\[2\+3\*(\d+)\]\s*=\s*%sPoints\[2\+3\*(\d+)\];" % (re.escape(prefix), re.escape(prefix)), line)
        if m:
            copies[int(m.group(1))] = int(m.group(2))
            continue
        if "Points[" in line:
            raise SystemExit("unrecognised animation line: " + line.strip())
    for vertex, source in copies.items():
        result[vertex] = result[source]
    return result


def triangles(mode, indices):
    if mode == "GL_TRIANGLES":
        assert len(indices) % 3 == 0
        return [tuple(indices[i:i + 3]) for i in range(0, len(indices), 3)]
    if mode == "GL_QUADS":
        assert len(indices) % 4 == 0
        out = []
        for i in range(0, len(indices), 4):
            a, b, c, d = indices[i:i + 4]
            out += [(a, b, c), (a, c, d)]
        return out
    raise SystemExit("unsupported primitive %s" % mode)


class Part:
    def __init__(self):
        self.lookup = {}
        self.positions = []
        self.normals = []
        self.colors = []
        self.swings = []
        self.flexes = []
        self.indexes = []
        self.animated = False

    def vertex(self, index, color, points, normals, swing):
        key = (index, color)
        if key not in self.lookup:
            x, y, z = points[3 * index:3 * index + 3]
            nx, ny, nz = normals[3 * index:3 * index + 3]
            amplitude, phase = 0.0, 0.0
            if index in swing:
                z, amplitude, phase = swing[index]
            self.lookup[key] = len(self.positions) // 3
            # glRotatef(270, 0, 1, 0): x' = -z, z' = x
            self.positions += [-z, y, x]
            self.normals += [-nz, ny, nx]
            self.colors += list(color)
            # The vertex swings sideways: x = rest - amplitude * sin(w - phase).
            # Stored negated, so that every model moves along its axis by
            # s[0] * sin(beat - s[1]).
            self.swings += [-amplitude, phase]
        return self.lookup[key]

    def dump(self):
        def numbers(values, digits):
            return "[" + ",".join(("%.*f" % (digits, v)).rstrip("0").rstrip(".") or "0"
                                  for v in values) + "]"
        # JSON inside a string: parsed on first use, which is quicker to load
        # than tens of thousands of numbers written out as script.
        return "'{\"p\":%s,\"n\":%s,\"c\":%s,\"s\":%s,\"f\":%s,\"i\":[%s]}'" % (
            numbers(self.positions, 1), numbers(self.normals, 3), numbers(self.colors, 3),
            numbers(self.swings, 4) if self.animated else "null",
            numbers(self.flexes, 1) if any(self.flexes) else "null",
            ",".join(str(i) for i in self.indexes))


def convert(source_dir, name):
    source, header, prefix, draw, factors, animate = MODELS[name]
    code = (source_dir / source).read_text()
    data = (source_dir / header).read_text()

    points = read_array(data, prefix + "Points")
    normals = read_array(data, prefix + "Normals")
    indices = [int(v) for v in read_array(data, prefix + "Indices")]
    assert len(points) == len(normals) and len(points) % 3 == 0

    swing = swings(function_body(code, animate), prefix) if animate else {}

    tinted, fixed = Part(), Part()
    # Both parts of a fish go through the same shader, so both carry swing
    # data, even where nothing moves.
    tinted.animated = fixed.animated = bool(animate)
    for material, mode, count, offset in draw_groups(function_body(code, draw), prefix):
        if factors is None:
            part, color = tinted, (1.0, 1.0, 1.0)
        elif isinstance(factors.get(material), float):
            factor = factors[material]
            part, color = tinted, (factor, factor, factor)
        elif material in factors:
            part, color = fixed, factors[material]
        else:
            part, color = fixed, tuple(read_array(data, material + "_diffuse")[:3])
        for triangle in triangles(mode, indices[offset:offset + count]):
            part.indexes += [part.vertex(i, color, points, normals, swing) for i in triangle]

    assert tinted.indexes, name
    return tinted, fixed


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    source_dir = Path(sys.argv[1])
    target = Path(__file__).resolve().parent.parent / "contents" / "ui" / "models.js"

    entries = []
    for name in list(MODELS) + list(LEGACY):
        tinted, fixed = convert(source_dir, name) if name in MODELS else convert_legacy(source_dir, name)
        print("%-9s tinted: %4d vertices %5d triangles   fixed: %4d vertices %5d triangles" % (
            name, len(tinted.positions) // 3, len(tinted.indexes) // 3,
            len(fixed.positions) // 3, len(fixed.indexes) // 3))
        entries.append("    %s: {\n        tinted: %s,\n        fixed: %s,\n    }," % (
            name, tinted.dump(), fixed.dump() if fixed.indexes else "null"))

    target.write_text(HEADER + "const data = {\n" + "\n".join(entries) + "\n};\n" + FOOTER)
    print("wrote %s (%d bytes)" % (target, target.stat().st_size))


HEADER = """/*
    Creature models of the Compiz "atlantis" plugin.

    Generated by tools/convert_models.py from the model headers of the plugin.
    Do not edit by hand.

    SPDX-FileCopyrightText: 2007-2008 David Mikos <infiniteloopcounter@gmail.com>
    SPDX-FileCopyrightText: 2007 Dennis Kasprzyk <onestone@compiz.org>

    Detailed fish, fish2 and coral models made by Biswajyoti Mahanta.
    Butterflyfish and chromis models by "unpush".

    SPDX-License-Identifier: GPL-2.0-or-later

    The dolphin, shark and whale come from the "atlantis" OpenGL demo written by
    Mark J. Kilgard and ported to xlock by Eric Lassauge. Their notices follow.

    Copyright (c) E. Lassauge, 1998.

    Permission to use, copy, modify, and distribute this software and its
    documentation for any purpose and without fee is hereby granted,
    provided that the above copyright notice appear in all copies and that
    both that copyright notice and this permission notice appear in
    supporting documentation.

    This file is provided AS IS with no warranties of any kind.  The author
    shall have no liability with respect to the infringement of copyrights,
    trade secrets or any patents by this file or any part thereof.  In no
    event will the author be liable for any lost revenue or profits or
    other special, indirect and consequential damages.

    (c) Copyright 1993, 1994, Silicon Graphics, Inc.
    ALL RIGHTS RESERVED
    Permission to use, copy, modify, and distribute this software for
    any purpose and without fee is hereby granted, provided that the above
    copyright notice appear in all copies and that both the copyright notice
    and this permission notice appear in supporting documentation, and that
    the name of Silicon Graphics, Inc. not be used in advertising
    or publicity pertaining to distribution of the software without specific,
    written prior permission.

    THE MATERIAL EMBODIED ON THIS SOFTWARE IS PROVIDED TO YOU "AS-IS"
    AND WITHOUT WARRANTY OF ANY KIND, EXPRESS, IMPLIED OR OTHERWISE,
    INCLUDING WITHOUT LIMITATION, ANY WARRANTY OF MERCHANTABILITY OR
    FITNESS FOR A PARTICULAR PURPOSE.  IN NO EVENT SHALL SILICON
    GRAPHICS, INC.  BE LIABLE TO YOU OR ANYONE ELSE FOR ANY DIRECT,
    SPECIAL, INCIDENTAL, INDIRECT OR CONSEQUENTIAL DAMAGES OF ANY
    KIND, OR ANY DAMAGES WHATSOEVER, INCLUDING WITHOUT LIMITATION,
    LOSS OF PROFIT, LOSS OF USE, SAVINGS OR REVENUE, OR THE CLAIMS OF
    THIRD PARTIES, WHETHER OR NOT SILICON GRAPHICS, INC.  HAS BEEN
    ADVISED OF THE POSSIBILITY OF SUCH LOSS, HOWEVER CAUSED AND ON
    ANY THEORY OF LIABILITY, ARISING OUT OF OR IN CONNECTION WITH THE
    POSSESSION, USE OR PERFORMANCE OF THIS SOFTWARE.

    US Government Users Restricted Rights
    Use, duplication, or disclosure by the Government is subject to
    restrictions set forth in FAR 52.227.19(c)(2) or subparagraph
    (c)(1)(ii) of the Rights in Technical Data and Computer Software
    clause at DFARS 252.227-7013 and/or in similar or successor
    clauses in the FAR or the DOD or NASA FAR Supplement.
    Unpublished-- rights reserved under the copyright laws of the
    United States.  Contractor/manufacturer is Silicon Graphics,
    Inc., 2011 N.  Shoreline Blvd., Mountain View, CA 94039-7311.

    OpenGL(TM) is a trademark of Silicon Graphics, Inc.
*/

.pragma library

// Each part is JSON: p: positions (x, y, z), n: normals, c: colours (r, g, b),
// i: triangle indexes, and for everything that swims s: how each vertex swings as
// the tail beats, or null. A vertex moves along the axis its model bends in by
// s[0] * sin(beat - s[1]). The shark also has f: how far each vertex trails up
// or down when it tips.
"""

FOOTER = """
const cache = {};

// Returns the mesh of a model as the lists a ProceduralMesh takes, or null if
// the model has no such part. part is "tinted" (the parts that take the colour
// of the creature) or "fixed" (the parts with a colour of their own).
function mesh(name, part) {
    const key = name + "/" + part;
    if (key in cache) {
        return cache[key];
    }

    const model = data[name];
    const source = model && model[part] ? JSON.parse(model[part]) : null;
    let result = null;
    if (source) {
        const positions = [];
        const normals = [];
        const colors = [];
        const swings = [];
        const flexes = [];
        for (let i = 0; source.s && i < source.s.length; i += 2) {
            swings.push(Qt.vector2d(source.s[i], source.s[i + 1]));
            // Everything that swims gets one, so that they can share a shader.
            flexes.push(Qt.vector2d(source.f ? source.f[i / 2] : 0, 0));
        }
        for (let i = 0; i < source.p.length; i += 3) {
            positions.push(Qt.vector3d(source.p[i], source.p[i + 1], source.p[i + 2]));
            normals.push(Qt.vector3d(source.n[i], source.n[i + 1], source.n[i + 2]));
            // The colours in the data are what should end up on screen. Vertex
            // colours are used as linear light, so undo the display curve here.
            colors.push(Qt.vector4d(Math.pow(source.c[i], 2.2), Math.pow(source.c[i + 1], 2.2),
                                    Math.pow(source.c[i + 2], 2.2), 1));
        }
        result = { positions: positions, normals: normals, colors: colors, swings: swings, flexes: flexes,
                   indexes: source.i };
    }
    cache[key] = result;
    return result;
}

function emptyMesh() {
    return { positions: [], normals: [], colors: [], swings: [], flexes: [], indexes: [] };
}
"""

if __name__ == "__main__":
    main()
