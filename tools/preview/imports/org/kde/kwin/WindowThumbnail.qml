// Stand-in for a window thumbnail: a coloured sheet with the desktop number.
import QtQuick

Rectangle {
    property var wId: 0

    width: parent ? parent.width : 0
    height: parent ? parent.height : 0
    color: Qt.hsla((Number(wId) * 0.61803) % 1, 0.45, 0.4, 1)

    Text {
        anchors.centerIn: parent
        text: "Desktop " + parent.wId
        color: "white"
        font.pixelSize: parent.height / 5
    }
}
