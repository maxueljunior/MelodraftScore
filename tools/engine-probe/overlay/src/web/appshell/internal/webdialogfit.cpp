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
#include "webdialogfit.h"

#include <QDialog>
#include <QEvent>
#include <QLayout>
#include <QScreen>
#include <QScrollArea>
#include <QScrollBar>
#include <QScroller>
#include <QScrollerProperties>
#include <QStyle>
#include <QTimer>
#include <QVBoxLayout>
#include <QWindow>

#include <algorithm>
#include <memory>

#include "log.h"

using namespace mu::appshell;

static const char SCROLL_AREA_NAME[] = "webDialogFitScrollArea";
static const char WANTED_SIZE[] = "webDialogFitWantedSize";
static const char WATCHED[] = "webDialogFitWatched";
static const int EDGE = 2;

//! The page gives the app these on a touch screen only (distr/touchinput.js): the touch scale, or the touch bar
static bool isTouchScreen()
{
    const QByteArray scale = qgetenv("QT_SCALE_FACTOR");
    return (!scale.isEmpty() && scale.toDouble() != 1.0) || qEnvironmentVariableIntValue("NOTAVIA_TOUCH_BAR") == 1;
}

static QScrollArea* scrollAreaOf(const QDialog* dialog)
{
    return dialog->findChild<QScrollArea*>(QString::fromLatin1(SCROLL_AREA_NAME), Qt::FindDirectChildrenOnly);
}

//! The dialog's layout, with its widgets, moved into a scroll area that fills the dialog (QWidget::setLayout takes a
//! layout from the widget it was on and reparents its widgets). The content is laid out as the dialog was, and
//! squeezes as a desktop dialog does when made smaller, down to its layout's minimum; past that, it scrolls.
static QScrollArea* moveIntoScrollArea(QDialog* dialog)
{
    QLayout* layout = dialog->layout();
    if (!layout) {
        return nullptr;
    }

    auto* area = new QScrollArea(dialog);
    area->setObjectName(QString::fromLatin1(SCROLL_AREA_NAME));
    area->setFrameShape(QFrame::NoFrame);
    area->setWidgetResizable(true);

    auto* content = new QWidget();
    area->setWidget(content);
    //! shown before it gets the widgets: a visible container shows the widgets it takes again (those not hidden)
    area->show();

    content->setLayout(layout);

    auto* outer = new QVBoxLayout(dialog);
    outer->setContentsMargins(0, 0, 0, 0);
    outer->setSpacing(0);
    outer->addWidget(area);

    //! the old layout may have fixed the dialog's size (QLayout::SetFixedSize); the dialog is now sized here
    dialog->setMinimumSize(0, 0);
    dialog->setMaximumSize(QWIDGETSIZE_MAX, QWIDGETSIZE_MAX);

    if (isTouchScreen()) {
        //! a finger moves the content, as in the QML dialogs of items 4a and 4b (a Flickable): a press is held back
        //! for a moment (QScrollerProperties::MousePressEventDelay), so a tap still reaches the button under it, a
        //! drag scrolls, and a slider is dragged as before (QAbstractScrollArea doesn't start scrolling on one)
        QScroller::grabGesture(area->viewport(), QScroller::LeftMouseButtonGesture);
        QScroller* scroller = QScroller::scroller(area->viewport());
        QScrollerProperties properties = scroller->scrollerProperties();
        properties.setScrollMetric(QScrollerProperties::HorizontalOvershootPolicy,
                                   QVariant::fromValue(QScrollerProperties::OvershootAlwaysOff));
        properties.setScrollMetric(QScrollerProperties::VerticalOvershootPolicy,
                                   QVariant::fromValue(QScrollerProperties::OvershootAlwaysOff));
        //! a fling as fast as the finger: quick flings one after the other don't add up to a faster one
        properties.setScrollMetric(QScrollerProperties::AcceleratingFlickSpeedupFactor, qreal(1.0));
        scroller->setScrollerProperties(properties);

        //! Without overshoot a fling that reaches the end of the content stops there on the screen, but the scroller
        //! goes on "scrolling" for the rest of the fling's time (QScrollerPrivate::pushSegment), seconds after a
        //! few quick flings, redrawing the dialog each frame; meanwhile a tap on the close button did nothing. So,
        //! while it scrolls, the scroller is stopped as soon as the content stood still for a moment (50 ms): at the
        //! end of the content, or at the very end of a fling.
        auto* watch = new QTimer(area);
        watch->setInterval(50);
        auto last = std::make_shared<QPoint>(-1, -1);
        auto position = [area]() {
            return QPoint(area->horizontalScrollBar()->value(), area->verticalScrollBar()->value());
        };
        QObject::connect(watch, &QTimer::timeout, area, [scroller, watch, last, position]() {
            if (scroller->state() != QScroller::Scrolling) {
                watch->stop();
                return;
            }
            const QPoint now = position();
            if (now == *last) {
                watch->stop();
                scroller->stop();
                return;
            }
            *last = now;
        });
        QObject::connect(scroller, &QScroller::stateChanged, area, [watch, last, position](QScroller::State state) {
            if (state == QScroller::Scrolling) {
                *last = position();
                watch->start();
            } else {
                watch->stop();
            }
        });
    }

    return area;
}

WebDialogFit::WebDialogFit(QObject* parent)
    : QObject(parent)
{
}

void WebDialogFit::fit(QDialog* dialog)
{
    QWindow* window = dialog->windowHandle();
    QScreen* screen = dialog->screen();
    if (!dialog->isVisible() || !window || !screen) {
        return;
    }

    //! Qt's frame (the title bar, drawn in the page) is measured from the page (QWasmWindow::frameMargins): only
    //! once the window is shown, which is why this waits for the event loop after the show
    //! less a logical pixel or two at the right and the bottom: at the touch scale (1.5) Qt's frame, measured in
    //! CSS pixels, rounds to logical ones, and a dialog placed against the edge went past it by a few pixels
    const QRect available = screen->availableGeometry().adjusted(0, 0, -EDGE, -EDGE);
    const QMargins frame = window->frameMargins();
    const QSize room(available.width() - frame.left() - frame.right(), available.height() - frame.top() - frame.bottom());
    if (room.isEmpty()) {
        return;
    }

    QScrollArea* area = scrollAreaOf(dialog);
    const QSize wanted = area ? dialog->property(WANTED_SIZE).toSize() : dialog->size();
    const bool sideways = wanted.width() > room.width();
    const bool upAndDown = wanted.height() > room.height();

    if (!area && (sideways || upAndDown)) {
        area = moveIntoScrollArea(dialog);
        if (area) {
            dialog->setProperty(WANTED_SIZE, wanted);
            LOGI() << "a dialog larger than the page: " << dialog->metaObject()->className() << " "
                   << wanted.width() << "x" << wanted.height() << " in " << room.width() << "x" << room.height()
                   << ", its content scrolls";
        } else {
            //! no layout to move: as large as the page, its content cut
            dialog->setMinimumSize(0, 0);
        }
    }

    QSize size = wanted;
    if (area) {
        //! a scroll bar's room the other way, where the content scrolls one way only and fits the other
        const int bar = area->style()->pixelMetric(QStyle::PM_ScrollBarExtent, nullptr, area);
        if (upAndDown && !sideways) {
            size.rwidth() += bar;
        }
        if (sideways && !upAndDown) {
            size.rheight() += bar;
        }
    }
    size = size.boundedTo(room);
    if (size != dialog->size()) {
        dialog->resize(size);
    }

    const QRect frameRect = dialog->frameGeometry();
    const int x = std::clamp(frameRect.x(), available.left(), std::max(available.left(), available.right() + 1 - frameRect.width()));
    const int y = std::clamp(frameRect.y(), available.top(), std::max(available.top(), available.bottom() + 1 - frameRect.height()));
    if (x != frameRect.x() || y != frameRect.y()) {
        dialog->move(x, y);
    }

    if (area) {
        //! how far the content scrolls, once laid out at the new size (the page's checks read it)
        QTimer::singleShot(200, area, [area]() {
            LOGI() << "a dialog's content scrolls by " << area->horizontalScrollBar()->maximum() << " sideways and "
                   << area->verticalScrollBar()->maximum() << " up and down";
        });
    }
}

bool WebDialogFit::eventFilter(QObject* watched, QEvent* event)
{
    if (event->type() != QEvent::Show || !watched->isWidgetType()) {
        return false;
    }

    auto* widget = static_cast<QWidget*>(watched);
    if (!widget->isWindow()) {
        return false;
    }

    QDialog* dialog = qobject_cast<QDialog*>(widget);
    if (!dialog) {
        return false;
    }

    //! after the show: the dialog's own showEvent (most restore their saved geometry there) and Qt's frame
    QTimer::singleShot(0, dialog, [dialog]() { fit(dialog); });

    //! and again when the page changes size (a tablet turned)
    if (!dialog->property(WATCHED).toBool() && dialog->screen()) {
        dialog->setProperty(WATCHED, true);
        QObject::connect(dialog->screen(), &QScreen::availableGeometryChanged, dialog, [dialog]() {
            QTimer::singleShot(0, dialog, [dialog]() { fit(dialog); });
        });
    }

    return false;
}
