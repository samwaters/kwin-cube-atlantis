import sys
from PySide6.QtWidgets import QApplication, QTabWidget
from PySide6.QtUiTools import QUiLoader
from PySide6.QtCore import QFile, QTimer
app = QApplication(sys.argv[:1])
f = QFile(sys.argv[1]); f.open(QFile.ReadOnly)
loader = QUiLoader()
w = loader.load(f)
if w is None:
    sys.exit("failed to load: " + loader.errorString())
tabs = w.findChild(QTabWidget, "tabs")
print("loaded; tabs:", [tabs.tabText(i) for i in range(tabs.count())])
w.resize(480, 460); w.show()
def shoot(i=[0]):
    tabs.setCurrentIndex(i[0]); app.processEvents(); w.grab().save("%s-%d.png" % (sys.argv[2], i[0])); i[0] += 1
    if i[0] >= tabs.count(): app.quit()
t = QTimer(); t.timeout.connect(shoot); t.start(300)
app.exec()
