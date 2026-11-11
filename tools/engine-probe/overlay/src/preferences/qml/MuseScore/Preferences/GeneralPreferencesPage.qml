/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2021 MuseScore Limited and others
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3 as
 * published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
import QtQuick

import Muse.Ui
import Muse.UiComponents
import MuseScore.Preferences

import "internal"

PreferencesPage {
    id: root

    Component.onCompleted: {
        preferencesModel.load()
    }

    GeneralPreferencesModel {
        id: preferencesModel

        onReceivingUpdateForCurrentLanguage: function(current, total, status) {
            languagesSection.setUpdateProgress(current, total, status)
        }
    }

    Column {
        width: parent.width
        spacing: root.sectionsSpacing

        LanguagesSection {
            id: languagesSection

            languages: preferencesModel.languages
            currentLanguageCode: preferencesModel.currentLanguageCode
            restartRequired: preferencesModel.restartRequired

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 1

            onLanguageSelected: function(languageCode) {
                preferencesModel.currentLanguageCode = languageCode
            }

            onCheckForUpdateRequested: {
                preferencesModel.checkUpdateForCurrentLanguage()
            }
        }

        SeparatorLine { }

        ProgramStartSection {
            model: preferencesModel

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 2
        }

        // parity overlay (item 2e2c2): the web has no welcome dialog, and the user chose (2026-11-11) to hide its
        // section here, with the line before it, rather than show a box that does nothing. The setting it writes
        // (application/welcomeDialogShowOnStartup) stays as it is in MuseScore4.ini.
        /*
        SeparatorLine { }

        WelcomeDialogSection {
            model: preferencesModel

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 3
        }
        */

        /*
         * TODO: https://github.com/musescore/MuseScore/issues/9807
        KeyboardLayoutsSection {
            keyboardLayouts: preferencesModel.keyboardLayouts
            currentKeyboardLayout: preferencesModel.currentKeyboardLayout

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 2

            onKeyboardLayoutSelected: function(keyboardLayout) {
                preferencesModel.currentKeyboardLayout = keyboardLayout
            }
        }

        SeparatorLine { }
        */

        /*
         * TODO: https://github.com/musescore/MuseScore/issues/9807
        SeparatorLine { }

        RemoteControlSection {
            isOSCRemoteControl: preferencesModel.isOSCRemoteControl
            oscPort: preferencesModel.oscPort

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 4

            onRemoteControlChanged: function(control) {
                preferencesModel.isOSCRemoteControl = control
            }

            onPortChanged: function(port) {
                preferencesModel.oscPort = port
            }
        }*/

        // parity overlay (item 2e2c2): the web has no updater (the site is updated on the server), and the user
        // accepted that as an exception (2026-11-11) and chose to hide this section, with the line before it. The
        // setting it writes (application/checkForUpdate) stays as it is in MuseScore4.ini.
        /*
        SeparatorLine { }

        AutomaticUpdateSection {
            isAppUpdatable: preferencesModel.isAppUpdatable()
            needCheckForNewAppVersion: preferencesModel.needCheckForNewAppVersion
            museScorePrivacyPolicyUrl: preferencesModel.museScorePrivacyPolicyUrl()

            navigation.section: root.navigationSection
            navigation.order: root.navigationOrderStart + 4

            onNeedCheckForNewAppVersionChangeRequested: function(check) {
                preferencesModel.needCheckForNewAppVersion = check
            }
        }
        */
    }
}
