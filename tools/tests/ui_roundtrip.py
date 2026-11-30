# Mimics what KDE's settings dialog does with each kcfg_ widget: write the
# setting into the widget's "user" property, read it back, store it.
import sys, re
import xml.etree.ElementTree as ET
from PySide6.QtWidgets import QApplication, QWidget, QPushButton
from PySide6.QtUiTools import QUiLoader
from PySide6.QtCore import QFile, QUrl, QMetaType
from PySide6.QtGui import QColor

app = QApplication(sys.argv[:1])
f = QFile(sys.argv[1]); f.open(QFile.ReadOnly)
form = QUiLoader().load(f)
ns = {"k": "http://www.kde.org/standards/kcfg/1.0"}
bad = 0
for entry in ET.parse(sys.argv[2]).getroot().iterfind(".//k:entry", ns):
    name, kind = entry.get("name"), entry.get("type")
    default = entry.find("k:default", ns)
    text = default.text if default is not None and default.text else ""
    widget = form.findChild(QWidget, "kcfg_" + name)
    if widget is None:
        print("%-22s no widget (%s)" % (name, kind)); continue
    user = widget.metaObject().userProperty().name()
    if widget.metaObject().className() == "QComboBox":
        user = "currentIndex"  # KDE's dialog uses the index for combo boxes that cannot be typed in
    cls = widget.metaObject().className()
    if kind == "Color":
        ok = widget.setProperty(user, QColor(text))
        back = widget.property(user)
        restored = QColor(back) if isinstance(back, str) else back
        good = isinstance(restored, QColor) and restored.isValid() and restored.name() == QColor(text).name()
        print("%-22s %-14s via '%s': %s -> %r -> %s  %s" % (name, cls, user, text, back, restored.name() if isinstance(restored, QColor) else restored, "OK" if good else "LOST"))
        bad += not good
    elif kind == "Url":
        widget.setProperty(user, QUrl("file:///home/me/sky.png"))
        back = widget.property(user)
        good = QUrl(back) == QUrl("file:///home/me/sky.png") if isinstance(back, str) else back == QUrl("file:///home/me/sky.png")
        print("%-22s %-14s via '%s': %r  %s" % (name, cls, user, back, "OK" if good else "LOST")); bad += not good
    else:
        value = float(text or 0) if kind == "Double" else int(text or 0) if kind == "Int" else (text == "true") if kind == "Bool" else 0
        widget.setProperty(user, value); back = widget.property(user)
        good = abs(float(back) - float(value)) < 1e-9
        if not good:
            print("%-22s %-14s via '%s': %r -> %r  CHANGED (outside the widget's range?)" % (name, cls, user, value, back)); bad += 1
# what the old dialog did: a push button's user property is its on/off state
button = QPushButton(); print("old fallback: QPushButton user property is '%s' = %r  (this is what got saved as the colour)" % (button.metaObject().userProperty().name(), button.property(button.metaObject().userProperty().name())))
print("ROUND TRIP OK" if not bad else "%d PROBLEMS" % bad)
