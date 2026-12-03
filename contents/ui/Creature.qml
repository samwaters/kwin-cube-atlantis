/*
    One inhabitant of the aquarium: a fish, a crab or a coral.

    SPDX-FileCopyrightText: 2026 Sam Waters <sam@t-rex-labs.com>
    SPDX-License-Identifier: GPL-2.0-or-later
*/

import QtQuick
import QtQuick3D

Node {
    id: creature

    required property int index

    // The colour of this particular creature.
    property color tint: "white"
    // Size in tank units; the models are about 6000 units long.
    property real size: 0
    // The parts that take the colour of the creature, and the parts that have a
    // colour of their own (eyes, stripes). Both are ProceduralMesh objects that
    // are shared between all creatures of a kind; the second one may be null.
    property var tintedGeometry: null
    property var fixedGeometry: null

    scale: Qt.vector3d(size / 6000, size / 6000, size / 6000)

    Model {
        visible: creature.tintedGeometry !== null
        geometry: creature.tintedGeometry
        materials: [
            PrincipledMaterial {
                baseColor: creature.tint
                vertexColorsEnabled: true
                roughness: 0.45
                metalness: 0
                // Fins are single sheets of triangles.
                cullMode: Material.NoCulling
            }
        ]
    }

    Model {
        visible: creature.fixedGeometry !== null
        geometry: creature.fixedGeometry
        materials: [
            PrincipledMaterial {
                baseColor: "white"
                vertexColorsEnabled: true
                roughness: 0.45
                metalness: 0
                cullMode: Material.NoCulling
            }
        ]
    }
}
