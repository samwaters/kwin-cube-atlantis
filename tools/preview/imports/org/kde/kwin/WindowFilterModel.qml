// Stand-in for KWin's WindowFilterModel: one fake full-screen window per
// desktop, so that every face of the cube has something on it.
import QtQuick

ListModel {
    id: model

    property string activity
    property QtObject desktop
    property string screenName
    property QtObject windowModel

    function fill() {
        clear();
        if (desktop) {
            append({ window: { internalId: desktop.x11DesktopNumber, x: 0, y: 0, stackingOrder: 0, minimized: false } });
        }
    }

    onDesktopChanged: fill()
    Component.onCompleted: fill()
}
