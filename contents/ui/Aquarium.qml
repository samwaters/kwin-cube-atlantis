/*
    The fish tank inside the cube.

    Based on the Compiz "atlantis" plugin:
    SPDX-FileCopyrightText: 2007-2008 David Mikos <infiniteloopcounter@gmail.com>
    SPDX-FileCopyrightText: 2007 Dennis Kasprzyk <onestone@compiz.org>

    SPDX-License-Identifier: GPL-2.0-or-later
*/

import QtQuick
import QtQuick3D
import QtQuick3D.Helpers

import "tank.js" as Tank

Node {
    id: aquarium

    // Set by ScreenView from the cube.
    property int sides: 0
    property size faceSize: Qt.size(0, 0)
    // Distance in pixels from the centre of the cube to the middle of a wall.
    property real apothem: 0

    readonly property var settings: effect.configuration

    // Null until the cube has at least 3 faces and a size.
    readonly property var shape: Tank.makeShape(sides, faceSize.width, faceSize.height, apothem)
    readonly property bool valid: shape !== null

    // The children are laid out in atlantis units: the tank is 100000 units tall.
    readonly property real unit: faceSize.height > 0 ? faceSize.height / 100000 : 1
    scale: Qt.vector3d(unit, unit, unit)
    visible: valid

    // Same numbers as atlantis uses for its sand, with fixed phases so that the
    // sand looks the same every time the cube is shown.
    readonly property var groundWave: Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8,
                                                    shape ? shape.ratio : 1)

    property real waveTime: 0
    property string waterTopology: ""

    function updateWater() {
        if (!shape) {
            return;
        }

        const topology = shape.sides + "/" + shape.rows;
        if (topology !== waterTopology) {
            waterMesh.indexes = Tank.waterIndexes(shape);
            waterTopology = topology;
        }

        const wave = Tank.makeWave(settings.WaterHeight - 0.5,
                                   settings.WaveAmplitude, settings.WaveFrequency,
                                   settings.SmallWaveAmplitude, settings.SmallWaveFrequency,
                                   waveTime, waveTime, shape.ratio);
        const vertices = Tank.waterVertices(shape, wave, groundWave);
        waterMesh.positions = vertices.positions;
        waterMesh.normals = vertices.normals;
    }

    onShapeChanged: updateWater()
    Component.onCompleted: updateWater()

    FrameAnimation {
        running: aquarium.valid
        onTriggered: {
            aquarium.waveTime = (aquarium.waveTime + frameTime * aquarium.settings.SpeedFactor) % (2 * Math.PI);
            aquarium.updateWater();
        }
    }

    // The cube faces are unlit, so this only lights the tank.
    DirectionalLight {
        eulerRotation.x: -60
        eulerRotation.y: 25
        brightness: 1
        ambientColor: Qt.rgba(0.4, 0.4, 0.45, 1)
    }

    Model {
        id: ground

        geometry: ProceduralMesh {
            readonly property var arrays: Tank.buildGround(aquarium.shape, aquarium.groundWave)
            positions: arrays.positions
            normals: arrays.normals
            indexes: arrays.indexes
        }
        materials: [
            PrincipledMaterial {
                baseColor: aquarium.settings.GroundColor
                roughness: 0.9
                metalness: 0
                cullMode: Material.NoCulling
            }
        ]
    }

    Model {
        id: water

        geometry: ProceduralMesh {
            id: waterMesh
        }
        materials: [
            PrincipledMaterial {
                baseColor: aquarium.settings.WaterColor
                opacity: aquarium.settings.WaterOpacity
                alphaMode: PrincipledMaterial.Blend
                roughness: 0.1
                metalness: 0
                cullMode: Material.NoCulling
            }
        ]
    }
}
