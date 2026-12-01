/*
    SPDX-FileCopyrightText: 2022 Vlad Zahorodnii <vlad.zahorodnii@kde.org>

    SPDX-License-Identifier: GPL-2.0-only OR GPL-3.0-only OR LicenseRef-KDE-Accepted-GPL
*/

import QtQuick
import QtQuick.Window
import QtQuick3D
import org.kde.kwin as KWinComponents

import "constants.js" as Constants

Item {
    id: root
    focus: true

    readonly property QtObject targetScreen: KWinComponents.SceneView.screen

    // Created by hand rather than declared inline so that the cube keeps working,
    // and can say what went wrong, if the aquarium fails to load.
    readonly property Component aquariumComponent: Qt.createComponent("Aquarium.qml")
    readonly property bool aquariumFailed: aquariumComponent.status === Component.Error

    function switchTo(desktop) {
        KWinComponents.Workspace.currentDesktop = desktop;
        effect.deactivate();
    }

    function switchToSelected() {
        const eulerRotation = cameraController.rotation.toEulerAngles();
        switchTo(cube.desktopAt(eulerRotation.y));
    }

    View3D {
        id: view
        anchors.fill: parent
        // Not View3D.Underlay: from Plasma 6.7 KWin has Qt draw effects mirrored
        // vertically (QQuickRenderTarget::mirrorVertically()), which Qt Quick 3D
        // ignores in that mode, so the whole scene came out upside down. The
        // stock cube made the same change.
        renderMode: View3D.Offscreen

        Loader {
            id: transparentSceneEnvironment
            active: effect.configuration.Background == Constants.Background.Color
            sourceComponent: SceneEnvironment {
                backgroundMode: SceneEnvironment.Transparent

                // The 3D view is see-through here, so the colour behind the cube
                // is the colour of the window it sits in.
                Binding {
                    target: root.Window.window
                    property: "color"
                    value: effect.configuration.BackdropColor
                }
            }
        }

        Loader {
            id: skyboxSceneEnvironment
            active: effect.configuration.Background == Constants.Background.SkyBox
            sourceComponent: SceneEnvironment {
                backgroundMode: SceneEnvironment.SkyBox
                lightProbe: Texture {
                    source: effect.configuration.SkyBox
                }
            }
        }

        environment: {
            if (skyboxSceneEnvironment.active) {
                return skyboxSceneEnvironment.item;
            } else {
                return transparentSceneEnvironment.item;
            }
        }

        PerspectiveCamera {
            id: camera
            clipNear: 10.0
            clipFar: 100000.0
        }

        Cube {
            id: cube
            faceDisplacement: effect.configuration.CubeFaceDisplacement
            faceSize: Qt.size(root.width, root.height)
            // See-through while the cube is shown, so that the tank inside is
            // visible; opaque when zoomed in on a desktop.
            faceOpacity: effect.activated && aquariumLoader.status === Loader3D.Ready ? effect.configuration.FaceOpacity : 1

            Behavior on faceOpacity {
                NumberAnimation {
                    duration: effect.animationDuration
                    easing.type: Easing.OutCubic
                }
            }
        }

        Loader3D {
            id: aquariumLoader
            active: effect.configuration.ShowAquarium && root.aquariumComponent.status === Component.Ready
            sourceComponent: root.aquariumComponent
        }
        Binding {
            target: aquariumLoader.item
            property: "key"
            value: root.targetScreen.name
            when: aquariumLoader.status === Loader3D.Ready
        }
        Binding {
            target: aquariumLoader.item
            property: "viewAzimuth"
            value: cameraController.rotation.toEulerAngles().y
            when: aquariumLoader.status === Loader3D.Ready
        }
        Binding {
            target: aquariumLoader.item
            property: "sides"
            value: cube.faceCount
            when: aquariumLoader.status === Loader3D.Ready
        }
        Binding {
            target: aquariumLoader.item
            property: "faceSize"
            value: cube.faceSize
            when: aquariumLoader.status === Loader3D.Ready
        }
        Binding {
            target: aquariumLoader.item
            property: "apothem"
            // A hair inside the faces, so the two never share the same depth.
            value: Math.max(1, cube.innerDistance - 2)
            when: aquariumLoader.status === Loader3D.Ready
        }

        CubeCameraController {
            id: cameraController
            anchors.fill: parent
            state: effect.activated ? "distant" : "close"
            camera: camera
            xInvert: effect.configuration.MouseInvertedX
            yInvert: effect.configuration.MouseInvertedY

            states: [
                State {
                    name: "close"
                    PropertyChanges {
                        target: cameraController
                        radius: cube.faceDistance + 0.5 * cube.faceSize.height / Math.tan(0.5 * camera.fieldOfView * Math.PI / 180)
                        rotation: Quaternion.fromEulerAngles(0, cube.desktopAzimuth(KWinComponents.Workspace.currentDesktop), 0)
                    }
                },
                State {
                    name: "distant"
                    PropertyChanges {
                        target: cameraController
                        radius: cube.faceDistance * effect.configuration.DistanceFactor + 0.5 * cube.faceSize.height / Math.tan(0.5 * camera.fieldOfView * Math.PI / 180)
                        rotation: Quaternion.fromEulerAngles(0, cube.desktopAzimuth(KWinComponents.Workspace.currentDesktop), 0).times(Quaternion.fromEulerAngles(-20, 0, 0))
                    }
                }
            ]

            Behavior on rotation {
                enabled: !cameraController.busy
                QuaternionAnimation {
                    id: rotationAnimation
                    duration: effect.animationDuration
                    easing.type: Easing.OutCubic
                }
            }
            Behavior on radius {
                NumberAnimation {
                    duration: effect.animationDuration
                    easing.type: Easing.OutCubic
                }
            }

            function rotateToLeft() {
                if (rotationAnimation.running) {
                    return;
                }
                const eulerAngles = rotation.toEulerAngles();
                let next = Math.floor(eulerAngles.y / cube.angleTick) * cube.angleTick;
                if (Math.abs(next - eulerAngles.y) < 0.05 * cube.angleTick) {
                    next -= cube.angleTick;
                }
                rotation = Quaternion.fromEulerAngles(0, next - eulerAngles.y, 0).times(rotation);
            }

            function rotateToRight() {
                if (rotationAnimation.running) {
                    return;
                }
                const eulerAngles = rotation.toEulerAngles();
                let next = Math.ceil(eulerAngles.y / cube.angleTick) * cube.angleTick;
                if (Math.abs(next - eulerAngles.y) < 0.05 * cube.angleTick) {
                    next += cube.angleTick;
                }
                rotation = Quaternion.fromEulerAngles(0, next - eulerAngles.y, 0).times(rotation);
            }
        }
    }

    Rectangle {
        visible: root.aquariumFailed
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        height: aquariumError.implicitHeight + 24
        color: "#c0000000"

        Text {
            id: aquariumError
            anchors.fill: parent
            anchors.margins: 12
            color: "#ff9090"
            font.pointSize: 12
            wrapMode: Text.Wrap
            text: root.aquariumFailed ? "Cube Atlantis: the aquarium failed to load\n" + root.aquariumComponent.errorString() : ""
        }
    }

    MouseArea {
        anchors.fill: view
        onClicked: mouse => {
            const hitResult = view.pick(mouse.x, mouse.y);
            if (hitResult.objectHit) {
                root.switchTo(hitResult.objectHit.desktop);
            } else {
                root.switchToSelected();
            }
        }
    }

    Keys.onEscapePressed: effect.deactivate();
    Keys.onLeftPressed: cameraController.rotateToLeft();
    Keys.onRightPressed: cameraController.rotateToRight();
    Keys.onEnterPressed: root.switchToSelected();
    Keys.onReturnPressed: root.switchToSelected();
    Keys.onSpacePressed: root.switchToSelected();
}
