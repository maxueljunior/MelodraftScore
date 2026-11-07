/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-Studio-CLA-applies
 *
 * MuseScore Studio
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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
#ifndef MU_APPSHELL_WEBPANELSSTATE_H
#define MU_APPSHELL_WEBPANELSSTATE_H

#include <QSet>
#include <QString>

#include "async/channel.h"

#include "../appshelltypes.h"

namespace mu::appshell {
//! The web shell has no docking (MUSE_MODULE_DOCKWINDOW is off), so which panels are open is kept
//! here: the toggle actions change it, the View menu's check marks read it, and NotationFrame.qml
//! shows the panels. On the desktop, the dock window keeps this.
class WebPanelsState
{
public:
    static WebPanelsState& instance()
    {
        static WebPanelsState state;
        return state;
    }

    bool isOpen(const QString& name) const { return m_open.contains(name); }

    void setOpen(const QString& name, bool open)
    {
        if (isOpen(name) == open) {
            return;
        }

        if (open) {
            m_open.insert(name);
        } else {
            m_open.remove(name);
        }

        m_openChanged.send(name);
    }

    void toggle(const QString& name) { setOpen(name, !isOpen(name)); }

    muse::async::Channel<QString> openChanged() const { return m_openChanged; }

private:
    //! Open at the start as on the desktop's notation page: the status bar (the mixer and the other
    //! panels start closed).
    QSet<QString> m_open { NOTATION_STATUSBAR_NAME };
    muse::async::Channel<QString> m_openChanged;
};
}

#endif // MU_APPSHELL_WEBPANELSSTATE_H
