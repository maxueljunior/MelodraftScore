/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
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

#include "dialogview.h"

#include <QApplication>
#include <QQuickView>
#include <QScreen>
#include <QStyle>

#ifdef Q_OS_WASM
#include <algorithm>
#endif

#ifdef Q_OS_MAC
#include "internal/platform/macos/macoswindowlevelcontroller.h"
#endif

#include "log.h"

using namespace Qt::Literals::StringLiterals;

using namespace muse::uicomponents;

static const int DIALOG_WINDOW_FRAME_HEIGHT(20);

DialogView::DialogView(QQuickItem* parent)
    : WindowView(parent)
{
    setObjectName("DialogView");
    setRetCode(Ret::Code::Ok);
}

void DialogView::initView()
{
    QQuickWindow::setDefaultAlphaBuffer(m_frameless);

    WindowView::initView();

    m_view->setFlags(Qt::Dialog);
    m_view->setIcon(QIcon(uiConfiguration()->appIconPath().toString()));

    if (m_frameless) {
        m_view->setColor(QColor(Qt::transparent));
    } else {
        auto updateBackgroundColor = [this]() {
            if (!m_view) {
                return;
            }

            QString bgColorStr = uiConfiguration()->currentTheme().values.value(ui::BACKGROUND_PRIMARY_COLOR).toString();
            m_view->setColor(QColor(bgColorStr));
        };

        uiConfiguration()->currentThemeChanged().onNotify(this, updateBackgroundColor);

        updateBackgroundColor();
    }
}

void DialogView::beforeOpen()
{
    IF_ASSERT_FAILED(m_view) {
        return;
    }

    //! NOTE Set default title
    if (m_title.isEmpty()) {
#ifdef Q_OS_WASM
        //! parity overlay (item 2f6, found with the workspace dialogs): a dialog with no title of its own (the
        //! workspace dialogs, the questions) is titled with the program's name, and this build is published as
        //! Notavia (item 3d of docs/PARIDADE.md); application()->title() is MuseScore Studio
        setTitle(QStringLiteral("Notavia"));
#else
        setTitle(application()->title());
#endif
    }

    m_view->setTitle(m_title);
    m_view->setFlag(Qt::FramelessWindowHint, m_frameless);

#ifdef MUSE_MODULE_UI_DISABLE_MODALITY
    m_view->setModality(Qt::NonModal);
#else
    m_view->setModality(m_modal ? Qt::ApplicationModal : Qt::NonModal);
#endif

    //! NOTE ok will be if they call accept
    setRetCode(Ret::Code::Cancel);

    windowsController()->regWindow(m_view->winId());
}

void DialogView::onHidden()
{
    WindowView::onHidden();

    windowsController()->unregWindow(m_view->winId());
}

void DialogView::afterShow()
{
#ifdef Q_OS_MAC
    if (m_alwaysAboveApp) {
        MacOSWindowLevelController::setAlwaysAboveApp(m_view);
    }
#endif
}

void DialogView::updateGeometry()
{
    QRect anchorRect = currentScreenGeometry();

    const QWindow* qMainWindow = mainWindow()->qWindow();
    bool mainWindowVisible = qMainWindow->isVisible();
    QRect referenceRect = qMainWindow->geometry();

    if (referenceRect.isEmpty() || !mainWindowVisible) {
        referenceRect = anchorRect;
    }

    QRect dlgRect = viewGeometry();

    // position the dialog in the center of the main window
    dlgRect.moveLeft(referenceRect.x() + (referenceRect.width() - dlgRect.width()) / 2);
    dlgRect.moveTop(referenceRect.y() + (referenceRect.height() - dlgRect.height()) / 2 + DIALOG_WINDOW_FRAME_HEIGHT);

    dlgRect.moveLeft(dlgRect.x());
    dlgRect.moveTop(dlgRect.y());

    // try to move the dialog if it doesn't fit on the screen

    int titleBarHeight = QApplication::style()->pixelMetric(QStyle::PM_TitleBarHeight);

    if (dlgRect.left() <= anchorRect.left()) {
        dlgRect.moveLeft(anchorRect.left() + DIALOG_WINDOW_FRAME_HEIGHT);
    }

    if (dlgRect.top() - titleBarHeight <= anchorRect.top()) {
        dlgRect.moveTop(anchorRect.top() + titleBarHeight + DIALOG_WINDOW_FRAME_HEIGHT);
    }

    if (dlgRect.right() >= anchorRect.right()) {
        dlgRect.moveRight(anchorRect.right() - DIALOG_WINDOW_FRAME_HEIGHT);
    }

    if (dlgRect.bottom() >= anchorRect.bottom()) {
        dlgRect.moveBottom(anchorRect.bottom() - DIALOG_WINDOW_FRAME_HEIGHT);
    }

    // if after moving the dialog does not fit on the screen, then adjust the size of the dialog
    if (!anchorRect.contains(dlgRect)) {
        anchorRect -= QMargins(DIALOG_WINDOW_FRAME_HEIGHT, DIALOG_WINDOW_FRAME_HEIGHT + titleBarHeight,
                               DIALOG_WINDOW_FRAME_HEIGHT, DIALOG_WINDOW_FRAME_HEIGHT);
        dlgRect = anchorRect.intersected(dlgRect);
    }

#ifdef Q_OS_WASM
    //! parity overlay (item 7a3 of docs/PARIDADE.md, a tablet): the window is the content with StyledDialogView's
    //! margins around it (its rootContainer is contentWidth + 2 * margins wide, and as high), but the lines above
    //! place and narrow the content alone. A dialog narrowed to the page (Export, 24 px of margins; Project
    //! properties, 16; Add or remove instruments, 12; Create new workspace, 12) went past its right edge by twice
    //! its margins, its close button off the page, and the question of File > Close (16), centred on its content,
    //! too where the page is narrow. Where the window with its margins is not inside the screen, it is moved in,
    //! with the same room as above, and its content made narrower (or lower) by the margins where it has to be.
    //! A window inside the screen (any desktop screen) is placed as in the tag.
    //! Lote K of docs/TABLET.md: a dialog may ask for less room at the sides (webSideRoom, StyledDialogView.qml; the
    //! questions on a touch screen), so that one that fits the page with it keeps its width: the question of File >
    //! Close (527 logical px with its margins) was narrowed to 506 on an iPad upright (546), its Cancel cut.
    {
        const int margins = std::max(0, property("margins").toInt());
        const QRect screenRect = currentScreenGeometry();
        QRect window = dlgRect.adjusted(0, 0, 2 * margins, 2 * margins);
        if (margins > 0 && !screenRect.contains(window)) {
            const QVariant askedSideRoom = property("webSideRoom");
            const int side = askedSideRoom.isValid() && askedSideRoom.toInt() >= 0 ? askedSideRoom.toInt() : DIALOG_WINDOW_FRAME_HEIGHT;
            const QRect room = screenRect.adjusted(side, DIALOG_WINDOW_FRAME_HEIGHT + titleBarHeight,
                                                   -side, -DIALOG_WINDOW_FRAME_HEIGHT);
            window.setWidth(std::min(window.width(), room.width()));
            window.setHeight(std::min(window.height(), room.height()));
            window.moveLeft(std::clamp(window.left(), room.left(), room.right() + 1 - window.width()));
            window.moveTop(std::clamp(window.top(), room.top(), room.bottom() + 1 - window.height()));
            dlgRect = QRect(window.topLeft(), window.size() - QSize(2 * margins, 2 * margins));
        }
    }
    //! Lote L of docs/TABLET.md: a dialog that sets webFillHeight (StyledDialogView.qml; New score and Add or remove
    //! instruments, on a touch screen) and was narrowed under 600 logical px, where its columns go one under the
    //! other, takes the page's height, with the room of the lines above around its window: upright, the list of
    //! instruments showed 4½ rows in New score (600 high) and 3½ in Add or remove instruments (500), on an iPad too,
    //! with a third of the page empty around the dialog.
    if (property("webFillHeight").toBool() && dlgRect.width() < 600) {
        const int margins = std::max(0, property("margins").toInt());
        const QRect screenRect = currentScreenGeometry();
        const int top = screenRect.top() + DIALOG_WINDOW_FRAME_HEIGHT + titleBarHeight;
        const int height = screenRect.bottom() + 1 - DIALOG_WINDOW_FRAME_HEIGHT - top - 2 * margins;
        if (height > dlgRect.height()) {
            dlgRect.moveTop(top);
            dlgRect.setHeight(height);
        }
    }
#endif

    m_globalPos = dlgRect.topLeft();

#ifdef Q_OS_WASM
    //! parity overlay (item 4a of docs/PARIDADE.md, a tablet upright): a dialog wider than the page is narrowed
    //! to fit, as above, but most dialogs lay out their columns for their own width and cut what doesn't fit
    //! (on an iPad upright, New score lost the Add button and the list of chosen instruments). The width the
    //! dialog wanted goes to StyledDialogView.qml, which lays the content out at it and lets a finger move it
    //! sideways inside the narrowed dialog. 0 when the dialog fits, as on any desktop screen.
    {
        //! lote K of docs/TABLET.md: the width it got, before webRequestedWidth turns StyledDialogView.webCompact on
        //! (a question then lays its content out at this width, StandardDialog.qml)
        if (property("webGotWidth").isValid()) {
            setProperty("webGotWidth", dlgRect.width());
        }
        const int wanted = viewGeometry().width();
        const int kept = property("webRequestedWidth").toInt();
        const int requested = dlgRect.width() < wanted ? wanted : (kept > dlgRect.width() ? kept : 0);
        setProperty("webRequestedWidth", requested);
    }
    //! The same for the height (item 4b, an Android tablet on its side, 427 logical px high at 1.5): New score
    //! asks for 600 and got 333; its second page has rows of a fixed height, and the buttons were drawn over the
    //! composer field, with Subtitle, Lyricist and Copyright out of reach. The content is laid out at the height
    //! the dialog wanted, and a finger moves it up and down as well. Only when it lost more than a tenth of its
    //! height: a few pixels less (New score on the same tablet upright gets 587 of its 600) are taken up by the
    //! layouts' spacing, as before, and panning a few pixels would only put a scroll bar over the content.
    {
        const int wanted = viewGeometry().height();
        const int kept = property("webRequestedHeight").toInt();
        const int requested = dlgRect.height() < wanted * 9 / 10 ? wanted : (kept > dlgRect.height() ? kept : 0);
        setProperty("webRequestedHeight", requested);
    }
#endif

    setContentWidth(dlgRect.width());
    setContentHeight(dlgRect.height());
}

QRect DialogView::viewGeometry() const
{
    return QRect(m_globalPos.toPoint(), QSize(contentWidth(), contentHeight()));
}

QString DialogView::title() const
{
    return m_title;
}

void DialogView::setTitle(QString title)
{
    if (m_title == title) {
        return;
    }

    m_title = title;
    emit titleChanged(m_title);

    if (isOpened()) {
        m_view->setTitle(title);
    }
}

QString DialogView::objectId() const
{
    return m_objectId;
}

void DialogView::setObjectId(QString objectId)
{
    if (m_objectId == objectId) {
        return;
    }

    m_objectId = objectId;
    emit objectIdChanged(m_objectId);
}

bool DialogView::modal() const
{
    return m_modal;
}

void DialogView::setModal(bool modal)
{
    if (m_modal == modal) {
        return;
    }

    m_modal = modal;
    emit modalChanged(m_modal);
}

bool DialogView::frameless() const
{
    return m_frameless;
}

void DialogView::setFrameless(bool frameless)
{
    if (m_frameless == frameless) {
        return;
    }

    m_frameless = frameless;
    emit framelessChanged(m_frameless);
}

bool DialogView::resizable() const
{
    return m_resizable;
}

void DialogView::setResizable(bool resizable)
{
    if (m_resizable == resizable) {
        return;
    }

    m_resizable = resizable;
    emit resizableChanged(m_resizable);

    if (isOpened()) {
        updateSize(m_view->size());
    }
}

bool DialogView::alwaysAboveApp() const
{
    return m_alwaysAboveApp;
}

void DialogView::setAlwaysAboveApp(bool alwaysAbove)
{
    if (m_alwaysAboveApp == alwaysAbove) {
        return;
    }

    m_alwaysAboveApp = alwaysAbove;
    emit alwaysAboveAppChanged();
}

QVariantMap DialogView::ret() const
{
    return m_ret;
}

void DialogView::setRet(QVariantMap ret)
{
    if (m_ret == ret) {
        return;
    }

    m_ret = ret;
    emit retChanged(m_ret);
}

void DialogView::setRetCode(Ret::Code code)
{
    QVariantMap ret;
    ret[u"errcode"_s] = static_cast<int>(code);
    setRet(ret);
}

void DialogView::show()
{
    open();
}

void DialogView::hide()
{
    close();
}

void DialogView::raise()
{
    if (isOpened()) {
        m_view->raise();
    }
}

void DialogView::accept()
{
    setRetCode(Ret::Code::Ok);
    close();
}

void DialogView::reject(int code)
{
    if (code > 0) {
        setRetCode(static_cast<Ret::Code>(code));
    } else {
        setRetCode(Ret::Code::Cancel);
    }

    close();
}
