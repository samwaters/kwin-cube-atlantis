// Stand-in for KWin's Workspace: a list of virtual desktops and nothing else.
pragma Singleton
import QtQuick

QtObject {
    id: workspace

    property int desktopCount: 4
    property var desktops: []
    property var currentDesktop: null
    property string currentActivity: "preview"

    property Component desktopComponent: Component {
        QtObject {
            property int x11DesktopNumber: 1
            property string name: ""
        }
    }

    function rebuild() {
        const list = [];
        for (let i = 0; i < desktopCount; ++i) {
            list.push(desktopComponent.createObject(workspace, { x11DesktopNumber: i + 1, name: "Desktop " + (i + 1) }));
        }
        desktops = list;
        currentDesktop = list.length > 0 ? list[0] : null;
    }

    onDesktopCountChanged: rebuild()
    Component.onCompleted: rebuild()
}
