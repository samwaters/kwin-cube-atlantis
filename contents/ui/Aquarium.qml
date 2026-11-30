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

import "models.js" as Models
import "sim.js" as Sim
import "tank.js" as Tank

Node {
    id: aquarium

    // Set by ScreenView.
    // The direction the cube is being looked at from, in degrees about the
    // vertical; the light comes from the same side.
    property real viewAzimuth: 0
    // Names the world of this screen; the fish carry on where they left off the
    // next time the cube is shown on it.
    property string key: ""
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

    // Height of the water surface in tank units.
    readonly property real waterLevel: settings.WaterHeight * 100000 - 50000

    // The creatures (see sim.js). `revision` changes whenever they are replaced.
    property var world: null
    property int revision: 0

    property real waveTime: 0
    property string waterTopology: ""

    property string lastError: ""

    // Runs fn and keeps going if it fails, so that one bad step does not stop
    // the water or flood the log: each distinct failure is reported once.
    function guarded(what, fn) {
        try {
            return fn();
        } catch (e) {
            const message = what + ": " + e + (e && e.fileName ? " (" + e.fileName + ":" + e.lineNumber + ")" : "");
            if (message !== lastError) {
                lastError = message;
                console.warn("Cube Atlantis:", message);
            }
            return undefined;
        }
    }

    function attachWorld() {
        if (!shape || key === "") {
            world = null;
            return;
        }
        // Not the groundWave property: when the shape has only just changed,
        // that may still describe the previous shape.
        const sand = Tank.makeWave(-0.45, 0.1, 2.0, 0.02, 10.0, 0.4, 0.8, shape.ratio);
        const attached = guarded("attach", () => Sim.attach(key, shape, sand, waterLevel, settings.SpeedFactor,
                                                             Sim.population(settings)));
        if (attached) {
            world = attached;
            revision = attached.revision;
        } else {
            world = null;
        }
    }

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

    // Puts every moving thing where the world says it is. `blend` is how far
    // the world is between its previous step (0) and its latest one (1).
    function placeCreatures(blend) {
        const w = world;

        let count = Math.min(fishRepeater.count, w.fish.length);
        for (let i = 0; i < count; ++i) {
            const item = fishRepeater.objectAt(i);
            const c = w.fish[i];
            if (!item) {
                continue;
            }
            // A creature at (x, y, z) is drawn at scene position (y, z, x).
            item.position = Qt.vector3d(Sim.mix(c.py, c.y, blend), Sim.mix(c.pz, c.z, blend), Sim.mix(c.px, c.x, blend));
            item.eulerRotation = Qt.vector3d(Sim.mix(c.ptheta, c.theta, blend) + c.wobble, Sim.mixAngle(c.ppsi, c.psi, blend) + 180, 0);
            item.swing = c.swing;
            item.flex = c.vtail;
        }

        count = Math.min(crabRepeater.count, w.crabs.length);
        for (let i = 0; i < count; ++i) {
            const item = crabRepeater.objectAt(i);
            const c = w.crabs[i];
            if (!item) {
                continue;
            }
            item.position = Qt.vector3d(Sim.mix(c.py, c.y, blend), Sim.mix(c.pz, c.z, blend), Sim.mix(c.px, c.x, blend));
            item.eulerRotation = Qt.vector3d(Sim.mix(c.ptheta, c.theta, blend), Sim.mixAngle(c.ppsi, c.psi, blend) + 180, 0);
        }

        count = Math.min(bubbleRepeater.count, w.bubbles.length);
        for (let i = 0; i < count; ++i) {
            const item = bubbleRepeater.objectAt(i);
            const c = w.bubbles[i];
            if (!item) {
                continue;
            }
            // Atlantis draws a bubble resting on its position, not centred on it.
            item.position = Qt.vector3d(Sim.mix(c.py, c.y, blend), Sim.mix(c.pz, c.z, blend) + c.size, Sim.mix(c.px, c.x, blend));
        }
    }

    onKeyChanged: attachWorld()
    onShapeChanged: {
        attachWorld();
        updateWater();
    }
    Component.onCompleted: {
        attachWorld();
        updateWater();
    }

    FrameAnimation {
        running: aquarium.valid
        onTriggered: {
            aquarium.waveTime = (aquarium.waveTime + frameTime * aquarium.settings.SpeedFactor) % (2 * Math.PI);
            aquarium.updateWater();

            const w = aquarium.world;
            if (w) {
                w.speedFactor = aquarium.settings.SpeedFactor;
                w.waterHeight = aquarium.waterLevel;
                w.schoolSimilarGroups = aquarium.settings.SchoolSimilarGroups;
                const blend = aquarium.guarded("advance", () => Sim.advance(w, frameTime));
                if (blend !== undefined) {
                    aquarium.guarded("place", () => aquarium.placeCreatures(blend));
                }
            }
        }
    }

    // How much light reaches every surface whichever way it faces, from 0 to 1.
    readonly property real ambient: Math.max(0, Math.min(100, settings.LightAmbient)) / 100

    // The cube faces are unlit, so this only lights the tank. LightInclination
    // is how steeply the light comes down: 0 shines level from where the
    // viewer is, 90 straight down, 180 level from behind the tank.
    DirectionalLight {
        eulerRotation: Qt.vector3d(-aquarium.settings.LightInclination, aquarium.viewAzimuth, 0)
        brightness: 1
        // Slightly blue, like light that has come through water.
        ambientColor: Qt.rgba(aquarium.ambient, aquarium.ambient, Math.min(1, aquarium.ambient * 1.125), 1)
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
                baseColor: aquarium.settings.SandColor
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
                baseColor: aquarium.settings.WaterTint
                opacity: aquarium.settings.WaterOpacity
                alphaMode: PrincipledMaterial.Blend
                roughness: 0.1
                metalness: 0
                cullMode: Material.NoCulling
            }
        ]
    }

    // The creature models, shared by all creatures of a kind.
    component ModelMesh: ProceduralMesh {
        property string modelName
        property string modelPart: "tinted"
        readonly property var arrays: Models.mesh(modelName, modelPart) || Models.emptyMesh()

        positions: arrays.positions
        normals: arrays.normals
        colors: arrays.colors
        // How each vertex swings as the tail beats; see Fish.qml.
        uv0s: arrays.swings
        uv1s: arrays.flexes
        indexes: arrays.indexes
    }

    ModelMesh { id: bfishTinted; modelName: "bfish" }
    ModelMesh { id: bfishFixed; modelName: "bfish"; modelPart: "fixed" }
    ModelMesh { id: chromisTinted; modelName: "chromis" }
    ModelMesh { id: chromisFixed; modelName: "chromis"; modelPart: "fixed" }
    ModelMesh { id: chromis2Tinted; modelName: "chromis2" }
    ModelMesh { id: chromis2Fixed; modelName: "chromis2"; modelPart: "fixed" }
    ModelMesh { id: chromis3Tinted; modelName: "chromis3" }
    ModelMesh { id: chromis3Fixed; modelName: "chromis3"; modelPart: "fixed" }
    ModelMesh { id: fishTinted; modelName: "fish" }
    ModelMesh { id: fishFixed; modelName: "fish"; modelPart: "fixed" }
    ModelMesh { id: fish2Tinted; modelName: "fish2" }
    ModelMesh { id: fish2Fixed; modelName: "fish2"; modelPart: "fixed" }
    ModelMesh { id: dolphinMesh; modelName: "dolphin" }
    ModelMesh { id: sharkMesh; modelName: "shark" }
    ModelMesh { id: whaleMesh; modelName: "whale" }
    ModelMesh { id: crabMesh; modelName: "crab" }
    ModelMesh { id: coralMesh; modelName: "coral" }
    ModelMesh { id: coral2Mesh; modelName: "coral2" }

    // Indexed by the creature types of sim.js: butterflyfish, chromis 1 to 3,
    // fish 1 and 2, dolphin, shark, whale.
    readonly property var tintedMeshes: [bfishTinted, chromisTinted, chromis2Tinted, chromis3Tinted, fishTinted, fish2Tinted,
                                         dolphinMesh, sharkMesh, whaleMesh]
    readonly property var fixedMeshes: [bfishFixed, chromisFixed, chromis2Fixed, chromis3Fixed, fishFixed, fish2Fixed,
                                        null, null, null]
    // The direction each of them bends in as it swims: fish and the shark
    // sideways, the dolphin and the whale up and down.
    readonly property var swingAxes: [Qt.vector3d(1, 0, 0), Qt.vector3d(1, 0, 0), Qt.vector3d(1, 0, 0), Qt.vector3d(1, 0, 0),
                                      Qt.vector3d(1, 0, 0), Qt.vector3d(1, 0, 0),
                                      Qt.vector3d(0, 1, 0), Qt.vector3d(1, 0, 0), Qt.vector3d(0, 1, 0)]

    Repeater3D {
        id: fishRepeater
        model: aquarium.world ? aquarium.world.fish.length : 0
        delegate: Fish {
            readonly property var record: {
                aquarium.revision;
                return aquarium.world ? aquarium.world.fish[index] : null;
            }

            tint: record ? Qt.rgba(record.color[0], record.color[1], record.color[2], 1) : "white"
            size: record ? record.size : 0
            tintedGeometry: record && record.type < aquarium.tintedMeshes.length ? aquarium.tintedMeshes[record.type] : null
            fixedGeometry: record && record.type < aquarium.fixedMeshes.length ? aquarium.fixedMeshes[record.type] : null
            swingAxis: record && record.type < aquarium.swingAxes.length ? aquarium.swingAxes[record.type] : Qt.vector3d(1, 0, 0)
            position: record ? Qt.vector3d(record.y, record.z, record.x) : Qt.vector3d(0, 0, 0)
        }
    }

    Repeater3D {
        id: crabRepeater
        model: aquarium.world ? aquarium.world.crabs.length : 0
        delegate: Creature {
            readonly property var record: {
                aquarium.revision;
                return aquarium.world ? aquarium.world.crabs[index] : null;
            }

            tint: record ? Qt.rgba(record.color[0], record.color[1], record.color[2], 1) : "white"
            size: record ? record.size : 0
            tintedGeometry: crabMesh
            position: record ? Qt.vector3d(record.y, record.z, record.x) : Qt.vector3d(0, 0, 0)
        }
    }

    Repeater3D {
        id: coralRepeater
        model: aquarium.world ? aquarium.world.corals.length : 0
        delegate: Creature {
            readonly property var record: {
                aquarium.revision;
                return aquarium.world ? aquarium.world.corals[index] : null;
            }

            tint: record ? Qt.rgba(record.color[0], record.color[1], record.color[2], 1) : "white"
            size: record ? record.size : 0
            tintedGeometry: record && record.type === 1 ? coral2Mesh : coralMesh
            position: record ? Qt.vector3d(record.y, record.z, record.x) : Qt.vector3d(0, 0, 0)
            eulerRotation.y: record ? -record.psi : 0
        }
    }

    PrincipledMaterial {
        id: bubbleMaterial
        baseColor: "#c8d8ff"
        opacity: 0.35
        alphaMode: PrincipledMaterial.Blend
        roughness: 0.05
        metalness: 0
    }

    Repeater3D {
        id: bubbleRepeater
        model: aquarium.world ? aquarium.world.bubbles.length : 0
        delegate: Model {
            required property int index
            readonly property var record: {
                aquarium.revision;
                return aquarium.world ? aquarium.world.bubbles[index] : null;
            }
            // The built-in sphere is 100 units across; a bubble's size is its radius.
            readonly property real factor: record ? record.size / 50 : 0

            source: "#Sphere"
            scale: Qt.vector3d(factor, factor, factor)
            position: record ? Qt.vector3d(record.y, record.z + record.size, record.x) : Qt.vector3d(0, 0, 0)
            materials: [ bubbleMaterial ]
        }
    }
}
