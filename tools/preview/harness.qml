// Runs contents/ui/ScreenView.qml outside KWin. previewConfiguration,
// previewSource and previewAnimationDuration are provided by run.py.
import QtQuick
import QtQuick.Window

Window {
    id: window

    visible: true
    color: "#212427"
    flags: Qt.Window | Qt.WindowDoesNotAcceptFocus

    // What the QML files of the effect know as `effect`.
    Item {
        id: effect
        objectName: "effect"

        property bool activated: false
        property int animationDuration: previewAnimationDuration
        property var configuration: previewConfiguration

        function activate() {
            activated = true;
        }
        function deactivate() {
            activated = false;
        }
    }

    Loader {
        objectName: "view"
        anchors.fill: parent
        focus: true
        source: previewSource
    }
}
