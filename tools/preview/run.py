#!/usr/bin/env python3
"""Runs the cube outside KWin and saves screenshots of it.

Usage: .venv/bin/python tools/preview/run.py [options]

The KWin parts the effect relies on (virtual desktops, window thumbnails, the
effect object) are replaced by the stand-ins in tools/preview/imports. Settings
come from the defaults in contents/config/main.xml.
"""

import argparse
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from PySide6.QtCore import QObject, QTimer, QUrl, Qt, qInstallMessageHandler, QCoreApplication, QEvent
from PySide6.QtGui import QGuiApplication, QKeyEvent
from PySide6.QtQml import QQmlApplicationEngine
from PySide6.QtQuick import QQuickWindow  # noqa: F401 - needed so the window is wrapped as one

ROOT = Path(__file__).resolve().parent.parent.parent
HERE = Path(__file__).resolve().parent


def default_configuration():
    ns = {"k": "http://www.kde.org/standards/kcfg/1.0"}
    config = {}
    for entry in ET.parse(ROOT / "contents" / "config" / "main.xml").getroot().iterfind(".//k:entry", ns):
        name, kind = entry.get("name"), entry.get("type")
        default = entry.find("k:default", ns)
        text = default.text if default is not None and default.text else ""
        if kind == "Double":
            config[name] = float(text or 0)
        elif kind == "Int":
            config[name] = int(text or 0)
        elif kind == "Bool":
            config[name] = text == "true"
        elif kind == "Enum":
            choices = [c.get("name") for c in entry.iterfind(".//k:choice", ns)]
            config[name] = choices.index(text) if text in choices else 0
        elif kind == "IntList":
            config[name] = []
        else:
            config[name] = text
    return config


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--desktops", type=int, default=4)
    parser.add_argument("--size", default="1280x720")
    parser.add_argument("--out", default=str(ROOT / "dist" / "preview"))
    parser.add_argument("--name", default="shot")
    parser.add_argument("--shots", default="1.5,4", help="seconds after showing the cube at which to save a screenshot")
    parser.add_argument("--set", action="append", default=[], metavar="Name=value", help="override a setting")
    parser.add_argument("--current", type=int, default=1, help="number of the current desktop, which faces the viewer")
    parser.add_argument("--keys", default="", help="keys to press before the first shot, e.g. 'Right,Right'")
    parser.add_argument("--root", default=str(ROOT), help="folder holding contents/ (default: this project)")
    parser.add_argument("--no-activate", action="store_true", help="leave the cube zoomed in on a desktop")
    args = parser.parse_args()

    config = default_configuration()
    for override in args.set:
        name, _, value = override.partition("=")
        if name not in config:
            sys.exit("unknown setting %s" % name)
        old = config[name]
        config[name] = (value == "true") if isinstance(old, bool) else float(value) if isinstance(old, float) else \
            int(value) if isinstance(old, int) else value

    messages = []

    def on_message(kind, context, message):
        line = message
        if context.file:
            line += "  [%s:%s]" % (Path(context.file).name if "://" not in context.file else context.file.rsplit("/", 1)[-1],
                                  context.line)
        messages.append(line)
        print("QT:", line, flush=True)

    qInstallMessageHandler(on_message)

    app = QGuiApplication(sys.argv[:1])
    engine = QQmlApplicationEngine()
    engine.addImportPath(str(HERE / "imports"))
    context = engine.rootContext()
    context.setContextProperty("previewConfiguration", config)
    context.setContextProperty("previewAnimationDuration", 300)
    context.setContextProperty("previewSource", QUrl.fromLocalFile(str(Path(args.root) / "contents" / "ui" / "ScreenView.qml")))

    # The stand-in workspace is a singleton; set the number of desktops before anything uses it.
    from PySide6.QtQml import QQmlComponent
    setup = QQmlComponent(engine)
    setup.setData(b'import QtQuick\nimport org.kde.kwin as KWin\nQtObject { property int count: 0; onCountChanged: KWin.Workspace.desktopCount = count; property int current: 0; onCurrentChanged: KWin.Workspace.currentDesktop = KWin.Workspace.desktops[current - 1] }',
                  QUrl.fromLocalFile(str(HERE / "setup.qml")))
    holder = setup.create()
    if holder is None:
        sys.exit("setup failed: %s" % setup.errorString())
    holder.setProperty("count", args.desktops)
    holder.setProperty("current", args.current)

    engine.load(QUrl.fromLocalFile(str(HERE / "harness.qml")))
    if not engine.rootObjects():
        sys.exit("harness failed to load")
    window = engine.rootObjects()[0]
    width, height = (int(v) for v in args.size.split("x"))
    window.setWidth(width)
    window.setHeight(height)
    effect = window.findChild(QObject, "effect")

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    shots = [float(v) for v in args.shots.split(",") if v]

    def press(name):
        key = getattr(Qt.Key, "Key_" + name)
        for kind in (QEvent.Type.KeyPress, QEvent.Type.KeyRelease):
            QCoreApplication.sendEvent(window, QKeyEvent(kind, key, Qt.KeyboardModifier.NoModifier))

    def activate():
        if not args.no_activate:
            effect.setProperty("activated", True)
        for index, name in enumerate(k for k in args.keys.split(",") if k):
            QTimer.singleShot(450 * (index + 1), lambda n=name: press(n))

    def shoot(index):
        path = out / ("%s-%d.png" % (args.name, index))
        image = window.grabWindow()
        image.save(str(path))
        print("saved %s (%dx%d)" % (path, image.width(), image.height()), flush=True)
        if index == len(shots) - 1:
            app.quit()

    QTimer.singleShot(500, activate)
    for index, at in enumerate(shots):
        QTimer.singleShot(int(500 + at * 1000), lambda i=index: shoot(i))
    QTimer.singleShot(int(500 + (max(shots) if shots else 1) * 1000 + 5000), app.quit)

    app.exec()
    print("%d message(s) from Qt" % len(messages))


if __name__ == "__main__":
    main()
