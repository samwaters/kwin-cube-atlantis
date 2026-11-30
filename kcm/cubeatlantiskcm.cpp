/*
    Settings dialog of the Cube Atlantis effect.

    It shows contents/ui/config.ui of the installed effect, as the dialog KWin
    gives to scripted effects does, and adds what that one cannot: the table of
    keyboard shortcuts, colour buttons and a file chooser.

    Modelled on the settings modules of KWin's cube effect and of its scripted
    effects:
    SPDX-FileCopyrightText: 2022 Vlad Zahorodnii <vlad.zahorodnii@kde.org>
    SPDX-FileCopyrightText: 2013 Martin Gräßlin <mgraesslin@kde.org>
    SPDX-FileCopyrightText: 2026 Sam Waters <sam@t-rex-labs.com>

    SPDX-License-Identifier: GPL-2.0-only OR GPL-3.0-only
*/

#include <KActionCollection>
#include <KCModule>
#include <KColorButton>
#include <KConfigGroup>
#include <KConfigLoader>
#include <KGlobalAccel>
#include <KPluginFactory>
#include <KSharedConfig>
#include <KShortcutsEditor>
#include <KUrlRequester>

#include <QAction>
#include <QDBusConnection>
#include <QDBusMessage>
#include <QFile>
#include <QKeySequence>
#include <QLabel>
#include <QStandardPaths>
#include <QUiLoader>
#include <QVBoxLayout>

namespace
{

// The name of the effect's folder and of its group in kwinrc: "Id" in metadata.json.
QString effectId()
{
    return QStringLiteral("cubeatlantis");
}

// The next three must be the name, text and sequence of the ShortcutHandler in
// contents/ui/main.qml. The name is what ties the row in the table to the
// shortcut KWin listens for.
QString shortcutName()
{
    return QStringLiteral("CubeAtlantis");
}

QString shortcutText()
{
    return QStringLiteral("Toggle Cube Atlantis");
}

QKeySequence standardShortcut()
{
    return QKeySequence::fromString(QStringLiteral("Meta+Shift+C"));
}

// Builds the three KDE widgets config.ui names. Qt can only build them by
// itself where KDE's Designer plugins are installed, which is rare.
class DialogLoader : public QUiLoader
{
public:
    QWidget *createWidget(const QString &className, QWidget *parent = nullptr, const QString &name = QString()) override
    {
        QWidget *widget = nullptr;
        if (className == QLatin1String("KColorButton")) {
            widget = new KColorButton(parent);
        } else if (className == QLatin1String("KUrlRequester")) {
            widget = new KUrlRequester(parent);
        } else if (className == QLatin1String("KShortcutsEditor")) {
            // Global shortcuts only: Action | Global | Global Alternate.
            widget = new KShortcutsEditor(parent, KShortcutsEditor::GlobalAction);
        } else {
            return QUiLoader::createWidget(className, parent, name);
        }
        widget->setObjectName(name);
        return widget;
    }
};

}

class CubeAtlantisConfig : public KCModule
{
    Q_OBJECT

public:
    CubeAtlantisConfig(QObject *parent, const KPluginMetaData &data);

public Q_SLOTS:
    void save() override;
    void defaults() override;

private:
    KShortcutsEditor *m_shortcuts = nullptr;
};

K_PLUGIN_CLASS(CubeAtlantisConfig)

CubeAtlantisConfig::CubeAtlantisConfig(QObject *parent, const KPluginMetaData &data)
    : KCModule(parent, data)
{
    auto layout = new QVBoxLayout(widget());

    // Found at run time, so that a copy of the effect in the home folder, which
    // KWin prefers to the installed one, also brings its own dialog.
    const QString package = QStandardPaths::locate(QStandardPaths::GenericDataLocation,
                                                   QStringLiteral("kwin/effects/") + effectId(),
                                                   QStandardPaths::LocateDirectory);
    const QString settingsPath = package + QStringLiteral("/contents/config/main.xml");
    const QString dialogPath = package + QStringLiteral("/contents/ui/config.ui");
    if (package.isEmpty() || !QFile::exists(settingsPath)) {
        layout->addWidget(new QLabel(QStringLiteral("The Cube Atlantis effect is not installed: its settings were not found.")));
        return;
    }

    QFile dialogFile(dialogPath);
    if (!dialogFile.open(QFile::ReadOnly)) {
        layout->addWidget(new QLabel(QStringLiteral("Could not read %1: %2").arg(dialogPath, dialogFile.errorString())));
        return;
    }

    DialogLoader loader;
    QWidget *form = loader.load(&dialogFile, widget());
    if (!form) {
        layout->addWidget(new QLabel(QStringLiteral("Could not load %1: %2").arg(dialogPath, loader.errorString())));
        return;
    }
    layout->addWidget(form);

    // Ties every widget named kcfg_<Setting> to that setting.
    QFile settingsFile(settingsPath);
    const KConfigGroup group = KSharedConfig::openConfig(QStringLiteral("kwinrc"))->group(QStringLiteral("Effect-") + effectId());
    addConfig(new KConfigLoader(group, &settingsFile, this), form);

    m_shortcuts = form->findChild<KShortcutsEditor *>();
    if (!m_shortcuts) {
        return;
    }

    auto actions = new KActionCollection(this, QStringLiteral("kwin"));
    actions->setComponentDisplayName(QStringLiteral("KWin"));
    actions->setConfigGroup(shortcutName());
    actions->setConfigGlobal(true);

    QAction *toggle = actions->addAction(shortcutName());
    toggle->setText(shortcutText());
    // Only here to be edited: this dialog must not react to the keys itself.
    toggle->setProperty("isConfigurationAction", true);
    KGlobalAccel::self()->setDefaultShortcut(toggle, {standardShortcut()});
    KGlobalAccel::self()->setShortcut(toggle, {standardShortcut()});

    m_shortcuts->addCollection(actions);
    connect(m_shortcuts, &KShortcutsEditor::keyChange, this, &CubeAtlantisConfig::markAsChanged);
}

void CubeAtlantisConfig::save()
{
    if (m_shortcuts) {
        m_shortcuts->save();
    }
    KCModule::save();

    QDBusMessage reconfigure = QDBusMessage::createMethodCall(QStringLiteral("org.kde.KWin"),
                                                              QStringLiteral("/Effects"),
                                                              QStringLiteral("org.kde.kwin.Effects"),
                                                              QStringLiteral("reconfigureEffect"));
    reconfigure.setArguments({effectId()});
    QDBusConnection::sessionBus().call(reconfigure);
}

void CubeAtlantisConfig::defaults()
{
    KCModule::defaults();
    if (m_shortcuts) {
        m_shortcuts->allDefault();
    }
}

#include "cubeatlantiskcm.moc"
