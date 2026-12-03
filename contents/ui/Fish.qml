/*
    A fish: like Creature, but with a tail that beats.

    SPDX-FileCopyrightText: 2026 Sam Waters <sam@t-rex-labs.com>
    SPDX-License-Identifier: GPL-2.0-or-later
*/

import QtQuick
import QtQuick3D

Node {
    id: fish

    required property int index

    // The colour of this particular fish.
    property color tint: "white"
    // Size in tank units; the models are about 6000 units long.
    property real size: 0
    // Where the tail is in its beat, as an angle in radians, and the direction
    // the body bends in.
    property real swing: 0
    property vector3d swingAxis: Qt.vector3d(1, 0, 0)
    // How far the tail trails behind, up or down, from -0.5 to 0.5.
    property real flex: 0
    // The parts that take the colour of the fish, and the parts that have a
    // colour of their own (eyes, stripes). Both are ProceduralMesh objects that
    // are shared between all fish of a kind.
    property var tintedGeometry: null
    property var fixedGeometry: null

    scale: Qt.vector3d(size / 6000, size / 6000, size / 6000)

    component SwingMaterial: CustomMaterial {
        property color tint: "white"
        property real swing: fish.swing
        property vector3d swingAxis: fish.swingAxis
        property real flex: fish.flex

        shadingMode: CustomMaterial.Shaded
        // Fins are single sheets of triangles.
        cullMode: Material.NoCulling
        vertexShader: "shaders/fish.vert"
        fragmentShader: "shaders/fish.frag"
    }

    Model {
        visible: fish.tintedGeometry !== null
        geometry: fish.tintedGeometry
        materials: [
            SwingMaterial {
                tint: fish.tint
            }
        ]
    }

    Model {
        visible: fish.fixedGeometry !== null
        geometry: fish.fixedGeometry
        materials: [
            SwingMaterial {
            }
        ]
    }
}
