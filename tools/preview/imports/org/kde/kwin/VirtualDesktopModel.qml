// Stand-in for KWin's VirtualDesktopModel: one row per desktop, role "desktop".
import QtQuick

ListModel {
    id: model

    function fill() {
        clear();
        for (let i = 0; i < Workspace.desktops.length; ++i) {
            append({ desktop: Workspace.desktops[i] });
        }
    }

    property var watcher: Connections {
        target: Workspace
        function onDesktopsChanged() {
            model.fill();
        }
    }

    Component.onCompleted: fill()
}
