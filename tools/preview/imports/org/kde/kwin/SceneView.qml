// Stand-in for the SceneView attached object: the screen the view is on.
pragma Singleton
import QtQuick

QtObject {
    property QtObject screen: QtObject {
        property string name: "preview-0"
        property rect geometry: Qt.rect(0, 0, 0, 0)
    }
}
