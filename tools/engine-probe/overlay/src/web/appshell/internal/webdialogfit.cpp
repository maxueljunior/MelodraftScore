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

#include <QAbstractItemView>
#include <QApplication>
#include <QBoxLayout>
#include <QDialog>
#include <QDialogButtonBox>
#include <QElapsedTimer>
#include <QEvent>
#include <QFrame>
#include <QGesture>
#include <QGestureRecognizer>
#include <QGridLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLabel>
#include <QLayout>
#include <QListView>
#include <QMouseEvent>
#include <QPointer>
#include <QResizeEvent>
#include <QPushButton>
#include <QScreen>
#include <QScrollArea>
#include <QScrollBar>
#include <QScrollPrepareEvent>
#include <QScroller>
#include <QScrollerProperties>
#include <QSplitter>
#include <QStackedWidget>
#include <QStyle>
#include <QTimer>
#include <QToolButton>
#include <QVBoxLayout>
#include <QWindow>

#include <algorithm>
#include <cmath>
#include <memory>

#include "translation.h"
#include "ui/view/iconcodes.h"
#include "ui/view/widgetutils.h"

#include "webtouchtargets.h"

#include "log.h"

using namespace mu::appshell;

static const char SCROLL_AREA_NAME[] = "webDialogFitScrollArea";
static const char WANTED_SIZE[] = "webDialogFitWantedSize";
static const char WATCHED[] = "webDialogFitWatched";
static const char JUST_SHOWN[] = "webDialogFitJustShown";
static const char FINGER[] = "webDialogFitFinger";
static const char NARROW[] = "webDialogFitNarrow";
static const char PAGE_OPEN[] = "webDialogFitPageOpen";
static const char ORIENTATION[] = "webDialogFitOrientation";
static const char ROW_SPLIT[] = "webDialogFitRowSplit";
static const char PAGE_BAR_NAME[] = "webPageBar";
static const int EDGE = 2;
//! narrower than this (logical px, both tablets upright), a list of pages and its page take turns, as in Preferences
//! (lote C of docs/TABLET.md, PreferencesDialog.qml)
static const int NARROW_WIDTH = 600;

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
        WebDialogFit::grabFinger(area);
    }

    return area;
}

static const char STATE_AT[] = "webFingerStateAt";

static QElapsedTimer& fingerClock()
{
    static QElapsedTimer clock;
    if (!clock.isValid()) {
        clock.start();
    }
    return clock;
}

//! Every finger's scroller of the dialogs (grabFinger)
static QList<QPointer<QScroller> >& fingerScrollers()
{
    static QList<QPointer<QScroller> > scrollers;
    return scrollers;
}

QT_BEGIN_NAMESPACE
extern Q_WIDGETS_EXPORT QWidget* qt_button_down;
QT_END_NAMESPACE

//! Lote G, for the page's probes only (parityDumpTargets(3) on, 4 off): every mouse press, move and release that
//! reaches a widget dialog, as Qt's flick gestures see it (which widget it goes to, which widget is under it, Qt's
//! widget with the button down, the scrollers' states), and every finger's scroller's change of state
static bool s_fingerTrace = false;

static QString widgetName(const QWidget* w)
{
    if (!w) {
        return QStringLiteral("-");
    }
    QString name = QString::fromLatin1(w->metaObject()->className());
    if (!w->objectName().isEmpty()) {
        name += QLatin1Char('#') + w->objectName();
    }
    if (const QWidget* p = w->parentWidget()) {
        name += QLatin1Char('<') + QString::fromLatin1(p->metaObject()->className());
        if (!p->objectName().isEmpty()) {
            name += QLatin1Char('#') + p->objectName();
        }
    }
    return name;
}

static const char* scrollerStateName(QScroller::State state);

static QString scrollerStates(const QWidget* dialog)
{
    QStringList states;
    for (const QPointer<QScroller>& scroller : std::as_const(fingerScrollers())) {
        auto* target = scroller ? qobject_cast<QWidget*>(scroller->target()) : nullptr;
        if (!target || !target->isVisible() || (dialog && target->window() != dialog)) {
            continue;
        }
        const QWidget* area = target->parentWidget();
        states << (area ? area->objectName().isEmpty() ? QString::fromLatin1(area->metaObject()->className()) : area->objectName()
                   : QStringLiteral("?")) + QLatin1Char('=') + QString::fromLatin1(scrollerStateName(scroller->state()));
    }
    return states.join(QLatin1Char(' '));
}

namespace {
class FingerTracer : public QGestureRecognizer
{
public:
    Result recognize(QGesture*, QObject* watched, QEvent* event) override
    {
        const QEvent::Type type = event->type();
        if (type != QEvent::MouseButtonPress && type != QEvent::MouseButtonRelease && type != QEvent::MouseMove) {
            return Ignore;
        }
        const auto* me = static_cast<const QMouseEvent*>(event);
        chain(qobject_cast<QDialog*>(watched), type, me);
        if (!s_fingerTrace) {
            return Ignore;
        }
        if (type == QEvent::MouseMove) {
            ++m_moves;
            if (m_moves > 2 && m_moves % 8 != 0) {
                return Ignore;
            }
        } else {
            m_moves = 0;
        }
        auto* dialog = qobject_cast<QWidget*>(watched);
        //! the widget the event goes to: the one at the event's origin (its position is in that widget's coordinates)
        const QPointF origin = me->globalPosition() - me->position();
        QString receiver;
        if (dialog && type != QEvent::MouseMove) {
            QList<QWidget*> all = dialog->findChildren<QWidget*>();
            all.prepend(dialog);
            for (QWidget* w : std::as_const(all)) {
                if (!w->isVisible() || !w->rect().contains(me->position().toPoint())) {
                    continue;
                }
                const QPointF at = QPointF(w->mapToGlobal(QPoint(0, 0)));
                if (std::abs(at.x() - origin.x()) < 0.75 && std::abs(at.y() - origin.y()) < 0.75) {
                    receiver += widgetName(w) + QLatin1Char(' ');
                }
            }
        }
        const char* name = type == QEvent::MouseButtonPress ? "press" : type == QEvent::MouseButtonRelease ? "release" : "move";
        LOGI() << "finger trace: " << name << " spontaneous " << event->spontaneous() << " source " << int(me->source())
               << " button " << int(me->button()) << " buttons " << int(me->buttons())
               << " at " << me->globalPosition().x() << "," << me->globalPosition().y()
               << " local " << me->position().x() << "," << me->position().y()
               << " to [" << receiver.toStdString() << "] under " << widgetName(QApplication::widgetAt(me->globalPosition().toPoint())).toStdString()
               << " down " << widgetName(qt_button_down).toStdString() << " grabber " << widgetName(QWidget::mouseGrabber()).toStdString()
               << " popup " << widgetName(QApplication::activePopupWidget()).toStdString()
               << " scrollers " << scrollerStates(dialog).toStdString();
        return Ignore;
    }

private:
    //! Lote G: a finger moving a list inside a dialog whose own content scrolls up and down (a page taller than the
    //! room) moves the dialog's content once the list is at its end that way, and back. The list takes the finger
    //! (InnerScrollerFirst), and a list taller than what is shown of the dialog (on the Android tablet on its side,
    //! Style's list beside a tall page) would otherwise keep its last rows (or its first) out of sight.
    //! Each event comes here twice (at the page's native window and at the widget): the second is skipped.
    void chain(QDialog* dialog, QEvent::Type type, const QMouseEvent* me)
    {
        if (!dialog) {
            return;
        }
        const quint64 stamp = me->timestamp();
        if (stamp == m_stamp && type == m_type && me->globalPosition() == m_last) {
            return;
        }
        m_stamp = stamp;
        m_type = type;

        if (type == QEvent::MouseButtonPress) {
            //! Qt's press delay sends the same press again later (QFlickGesture's PressDelayHandler): not a new finger
            if (stamp == m_pressStamp) {
                return;
            }
            m_pressStamp = stamp;
            m_inner = nullptr;
            m_outer = nullptr;
            m_last = me->globalPosition();
            m_rest = 0;
            if (me->button() != Qt::LeftButton || me->buttons() != Qt::LeftButton) {
                return;
            }
            QScrollArea* outer = scrollAreaOf(dialog);
            if (!outer || outer->verticalScrollBar()->maximum() <= 0) {
                return;
            }
            for (QWidget* w = QApplication::widgetAt(me->globalPosition().toPoint()); w && w != outer; w = w->parentWidget()) {
                auto* area = qobject_cast<QAbstractScrollArea*>(w->parentWidget());
                if (area && area != outer && area->viewport() == w && area->property(FINGER).toBool()
                    && QScroller::hasScroller(w) && outer->isAncestorOf(area)) {
                    m_inner = area;
                    m_outer = outer;
                    break;
                }
            }
            return;
        }

        if (type == QEvent::MouseButtonRelease) {
            m_inner = nullptr;
            m_outer = nullptr;
            return;
        }

        //! a move
        const QPointF now = me->globalPosition();
        const qreal dy = now.y() - m_last.y();
        m_last = now;
        if (!m_inner || !m_outer || !(me->buttons() & Qt::LeftButton) || dy == 0
            || QScroller::scroller(m_inner->viewport())->state() != QScroller::Dragging) {
            return;
        }
        QScrollBar* inner = m_inner->verticalScrollBar();
        QScrollBar* outer = m_outer->verticalScrollBar();
        const bool pushesDown = dy < 0 && inner->value() >= inner->maximum() && outer->value() < outer->maximum();
        const bool pushesUp = dy > 0 && inner->value() <= inner->minimum() && outer->value() > outer->minimum();
        if (!pushesDown && !pushesUp) {
            m_rest = 0;
            return;
        }
        m_rest -= dy;
        const int step = int(m_rest);
        if (step != 0) {
            m_rest -= step;
            outer->setValue(outer->value() + step);
            if (!m_chainLogged) {
                m_chainLogged = true;
                LOGI() << "a list at its end moves the dialog's content on: " << m_inner->metaObject()->className() << " "
                       << m_inner->objectName().toStdString();
            }
        }
    }

    int m_moves = 0;
    quint64 m_stamp = 0;
    quint64 m_pressStamp = 0;
    QEvent::Type m_type = QEvent::None;
    QPointF m_last;
    qreal m_rest = 0;
    QPointer<QAbstractScrollArea> m_inner;
    QPointer<QAbstractScrollArea> m_outer;
    bool m_chainLogged = false;
};
}

static void traceFingersOn(QWidget* dialog)
{
    static Qt::GestureType type = Qt::GestureType(0);
    if (!type) {
        type = QGestureRecognizer::registerRecognizer(new FingerTracer());
    }
    if (!dialog->property("webFingerTraced").toBool()) {
        dialog->setProperty("webFingerTraced", true);
        dialog->grabGesture(type);
    }
}

//! Lote G: the native windows a Qt Quick part of a page makes (QWidget::createWindowContainer inside a scroll area:
//! the container and every widget above it, QWindowContainerPrivate::updateUsesNativeWidgets) are made when the dialog
//! is laid out, not when the page is first shown. Made then, under a finger, they broke that finger's stroke: a slow
//! slide on Style's list, whose held-back press picked a page with a Qt Quick part, lost the list (Qt's widget with
//! the button down was reset) and ended as a pick of that page. Only where Qt would make them anyway (inside a scroll
//! area), on a touch screen.
static void makeContainersNative(QDialog* dialog)
{
    int made = 0;
    for (QWidget* w : dialog->findChildren<QWidget*>()) {
        if (!w->inherits("QWindowContainer") || w->internalWinId() || w->testAttribute(Qt::WA_DontCreateNativeAncestors)) {
            continue;
        }
        bool inArea = false;
        for (QWidget* p = w->parentWidget(); p && !inArea; p = p->parentWidget()) {
            inArea = qobject_cast<QAbstractScrollArea*>(p) != nullptr;
        }
        if (inArea) {
            w->winId();
            ++made;
        }
    }
    if (made) {
        LOGI() << "a dialog's Qt Quick parts made native windows when laid out: " << dialog->metaObject()->className() << ", " << made;
    }
}

static bool s_stopperOff = false;

void WebDialogFit::traceFingers(int what)
{
    if (what == 3 || what == 4) {
        s_fingerTrace = what == 3;
        LOGI() << "finger trace " << (s_fingerTrace ? "on" : "off");
    } else if (what == 5) {
        s_stopperOff = true;
        LOGI() << "finger trace: stale scrollers no longer stopped";
    } else if (what == 6) {
        //! the dialogs' own scroll areas no longer moved by a finger (only their lists)
        for (QWidget* w : QApplication::topLevelWidgets()) {
            auto* dialog = qobject_cast<QDialog*>(w);
            QScrollArea* area = dialog && dialog->isVisible() ? scrollAreaOf(dialog) : nullptr;
            if (area && QScroller::hasScroller(area->viewport())) {
                QScroller* scroller = QScroller::scroller(area->viewport());
                fingerScrollers().removeAll(QPointer<QScroller>(scroller));
                QScroller::ungrabGesture(area->viewport());
                LOGI() << "finger trace: the scroll area of " << dialog->metaObject()->className() << " no longer moved by a finger";
            }
        }
    }
}

namespace {
//! Lote G: a finger on a list (or another finger's area) inside a dialog's own scroll area moves the list, not the
//! dialog. Style makes its Qt Quick parts with QWidget::createWindowContainer, which, inside a scroll area, makes the
//! container and every widget above it native windows (QWindowContainerPrivate::updateUsesNativeWidgets): from the
//! first such page shown on (Measure numbers), a press on the list reaches the page's native window first (the
//! splitter's), and Qt's gestures see it there with the widgets above that window only (QGestureManager, a
//! QWidgetWindow's event goes to its widget): the dialog's scroller, not the list's. Where the dialog's content
//! scrolls (a page taller or wider than the room), that scroller took the press, held it back (its press delay) and
//! so ate it: the list never got it, a slide moved the dialog or nothing, and later the tap came back as a pick of the
//! row under the finger. Measured with the finger trace (parityDumpTargets(3)): the press went to the QSplitter and
//! the dialog's scroller became "pressed"; with the dialog's scroller off, the list moved again.
//! So a scroller doesn't start (its QScrollPrepareEvent is refused) where the finger is on an inner finger's area that
//! can move up and down (or sideways, when the outer one can't move up and down): the inner one takes the finger, as
//! nested lists do on a phone. Elsewhere (the page's labels and margins) the dialog's content moves as before.
class InnerScrollerFirst : public QObject
{
public:
    using QObject::QObject;

    bool eventFilter(QObject* watched, QEvent* event) override
    {
        if (event->type() != QEvent::ScrollPrepare || !(QGuiApplication::mouseButtons() & Qt::LeftButton)) {
            return false;
        }
        auto* viewport = qobject_cast<QWidget*>(watched);
        auto* outer = viewport ? qobject_cast<QAbstractScrollArea*>(viewport->parentWidget()) : nullptr;
        if (!outer) {
            return false;
        }
        auto* prepare = static_cast<QScrollPrepareEvent*>(event);
        for (QWidget* w = viewport->childAt(prepare->startPos().toPoint()); w && w != viewport; w = w->parentWidget()) {
            auto* inner = qobject_cast<QAbstractScrollArea*>(w->parentWidget());
            if (!inner || inner->viewport() != w || !inner->property(FINGER).toBool()) {
                continue;
            }
            const bool upAndDown = inner->verticalScrollBar()->maximum() > 0;
            const bool sideways = inner->horizontalScrollBar()->maximum() > 0;
            if (upAndDown || (sideways && outer->verticalScrollBar()->maximum() == 0)) {
                if (!m_logged) {
                    m_logged = true;
                    LOGI() << "a finger on an inner list moves the list, not the dialog: " << inner->metaObject()->className()
                           << " " << inner->objectName().toStdString();
                }
                prepare->ignore();
                return true;
            }
            break;
        }
        return false;
    }

private:
    bool m_logged = false;
};
}

void WebDialogFit::grabFinger(QAbstractScrollArea* area)
{
    if (!area || area->property(FINGER).toBool()) {
        return;
    }
    area->setProperty(FINGER, true);

    static InnerScrollerFirst* innerFirst = nullptr;
    if (!innerFirst) {
        innerFirst = new InnerScrollerFirst(qApp);
    }
    area->viewport()->installEventFilter(innerFirst);

    {
        //! a finger moves the content, as in the QML dialogs of items 4a and 4b (a Flickable): a press is held back
        //! for a moment (QScrollerProperties::MousePressEventDelay), so a tap still reaches the button under it, a
        //! drag scrolls, and a slider is dragged as before (QAbstractScrollArea doesn't start scrolling on one). In
        //! a list, a drag doesn't select what it started on (Qt's item views give the selection back once it scrolls).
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
        QObject::connect(scroller, &QScroller::stateChanged, area, [area, scroller, watch, last, position](QScroller::State state) {
            //! lote G: when it took this state (StaleScrollerStopper)
            scroller->setProperty(STATE_AT, fingerClock().elapsed());
            if (s_fingerTrace) {
                LOGI() << "finger trace: scroller " << widgetName(area).toStdString() << " -> " << scrollerStateName(state)
                       << " at " << fingerClock().elapsed();
            }
            if (state == QScroller::Scrolling) {
                *last = position();
                watch->start();
            } else {
                watch->stop();
            }
        });
        fingerScrollers().append(QPointer<QScroller>(scroller));
    }
}

static const char* scrollerStateName(QScroller::State state)
{
    switch (state) {
    case QScroller::Inactive: return "inactive";
    case QScroller::Pressed: return "pressed";
    case QScroller::Dragging: return "dragging";
    case QScroller::Scrolling: return "scrolling";
    }
    return "?";
}

namespace {
//! Lote G: a finger's scroller still "pressed" or "dragging" after its finger lifted is stopped: when the release has
//! gone through (right after it), and at the next press, before Qt's flick gestures get that press. A tap on Style's
//! list left the list's scroller "pressed", every time, in Chrome's emulation (the release was eaten at the page's
//! native window by the dialog's own scroller: see InnerScrollerFirst, which keeps that from happening; this stays as
//! a safety net). Qt ignores a press in that state (QScroller::handleInput has
//! nothing for it), so the next slide kept the old press's place and range: it first moved the list back by the
//! distance from that place, then by the slide. On the Android tablet on its side, after a tap on "Ottavas", every slide
//! of the check started where the finger had tapped and ended there, and the list stood still. At a press, a state
//! younger than 150 ms is left alone (the same touch, as a touch and as a mouse press). A scroller left dragging would
//! be worse: Qt's active scrollers "always have priority" (QFlickGestureRecognizer::recognize), so no other scroller
//! under it would start. An application filter: a filter on each dialog's window got none of these events.
class StaleScrollerStopper : public QObject
{
public:
    using QObject::QObject;

    bool eventFilter(QObject* watched, QEvent* event) override
    {
        const QEvent::Type type = event->type();
        if (s_fingerTrace && (type == QEvent::TouchBegin || type == QEvent::TouchEnd || type == QEvent::TouchCancel
                              || type == QEvent::MouseButtonPress || type == QEvent::MouseButtonRelease)) {
            LOGI() << "finger trace: delivered " << int(type) << " to " << widgetName(qobject_cast<QWidget*>(watched)).toStdString()
                   << (watched->isWidgetType() ? "" : watched->metaObject()->className()) << " at " << fingerClock().elapsed();
        }
        //! a touch's beginning only: Qt's own press delay (QFlickGesture's PressDelayHandler) sends the held-back mouse
        //! press again a moment later, in the same touch, and a stop then (build loteG3, which watched mouse presses
        //! too) ended the scroller in the middle of a slow slide and let the row under the finger be picked
        if (type == QEvent::TouchBegin) {
            if (!m_seen) {
                m_seen = true;
                LOGI() << "finger scrollers: stale states are stopped at a press and after a release";
            }
            stopStale(QScroller::Dragging, 150, "a new press");
            stopStale(QScroller::Pressed, 150, "a new press");
        } else if ((type == QEvent::TouchEnd || type == QEvent::MouseButtonRelease) && !m_releasePending) {
            //! once the release has gone through every receiver
            m_releasePending = true;
            QTimer::singleShot(0, this, [this]() {
                m_releasePending = false;
                stopStale(QScroller::Pressed, 0, "a release");
            });
        }
        return false;
    }

private:
    void stopStale(QScroller::State stale, qint64 minAge, const char* when)
    {
        if (s_stopperOff) {
            return;
        }
        const qint64 now = fingerClock().elapsed();
        QList<QPointer<QScroller> >& scrollers = fingerScrollers();
        scrollers.removeAll(QPointer<QScroller>());
        for (const QPointer<QScroller>& scroller : std::as_const(scrollers)) {
            if (scroller->state() != stale) {
                continue;
            }
            const QVariant at = scroller->property(STATE_AT);
            if (!at.isValid() || now - at.toLongLong() < minAge) {
                continue;
            }
            const QObject* area = scroller->target() ? scroller->target()->parent() : nullptr;
            ++m_stopped;
            //! one line for the first few, then one in fifty (a tap leaves one each time)
            if (m_stopped <= 5 || m_stopped % 50 == 0 || s_fingerTrace) {
                LOGI() << "a finger's scroller still " << scrollerStateName(stale) << " after " << when << ", stopped ("
                       << m_stopped << " so far): " << (area ? area->metaObject()->className() : "") << " "
                       << (area ? area->objectName().toStdString() : std::string());
            }
            scroller->stop();
        }
    }

    bool m_seen = false;
    bool m_releasePending = false;
    int m_stopped = 0;
};
}

static void stopStaleScrollers()
{
    static StaleScrollerStopper* stopper = nullptr;
    if (!stopper) {
        stopper = new StaleScrollerStopper(qApp);
        qApp->installEventFilter(stopper);
    }
}

// ---------------------------------------------------------------------------------------------------------------
// Lote D of docs/TABLET.md: a dialog made smaller than it wanted, on a touch screen, laid out for the size it got

namespace {
//! A list of pages beside its page: Style (pageList, pageStack), the Master palette (treeWidget, stack)
struct PageList {
    QSplitter* splitter = nullptr;
    QAbstractItemView* list = nullptr;
    QStackedWidget* stack = nullptr;

    explicit operator bool() const { return splitter && list && stack; }
};
}

static PageList pageListOf(const QDialog* dialog)
{
    for (QSplitter* splitter : dialog->findChildren<QSplitter*>()) {
        if (splitter->count() != 2) {
            continue;
        }
        auto* list = qobject_cast<QAbstractItemView*>(splitter->widget(0));
        auto* stack = qobject_cast<QStackedWidget*>(splitter->widget(1));
        if (list && stack) {
            return { splitter, list, stack };
        }
    }
    return {};
}

//! The row or column of the dialog's layouts that holds the widget, and where in it
static QBoxLayout* boxHolding(const QDialog* dialog, const QWidget* widget, int* index)
{
    for (QBoxLayout* box : dialog->findChildren<QBoxLayout*>()) {
        const int at = box->indexOf(widget);
        if (at >= 0) {
            *index = at;
            return box;
        }
    }
    return nullptr;
}

//! The layout under `root` (itself, or one nested in it, not in another widget) with the layout or the widget as one of
//! its items, and where
static QLayout* layoutHolding(QLayout* root, const QObject* target, int* index)
{
    if (!root) {
        return nullptr;
    }
    for (int i = 0; i < root->count(); ++i) {
        QLayoutItem* item = root->itemAt(i);
        if (item->layout() == target || (item->widget() && item->widget() == target)) {
            *index = i;
            return root;
        }
    }
    for (int i = 0; i < root->count(); ++i) {
        if (QLayout* found = layoutHolding(root->itemAt(i)->layout(), target, index)) {
            return found;
        }
    }
    return nullptr;
}

//! The dialog's own button box: not one of a dialog it holds as a child (Staff/Part properties makes other dialogs
//! with it as their parent, and the first box found was theirs: lote I)
static QDialogButtonBox* buttonBoxOf(const QDialog* dialog)
{
    for (QDialogButtonBox* box : dialog->findChildren<QDialogButtonBox*>()) {
        if (box->window() == dialog) {
            return box;
        }
    }
    return nullptr;
}

//! The dialog's own layout by its name (.ui names such as "gridLayout_2" repeat in the dialogs it holds as children)
static QLayout* layoutOf(const QDialog* dialog, const char* name)
{
    for (QLayout* layout : dialog->findChildren<QLayout*>(QString::fromLatin1(name))) {
        if (layout->parentWidget() && layout->parentWidget()->window() == dialog) {
            return layout;
        }
    }
    return nullptr;
}

static QWidget* pageBarOf(const QDialog* dialog)
{
    return dialog->findChild<QWidget*>(QString::fromLatin1(PAGE_BAR_NAME));
}

static QJsonArray globalRect(const QWidget* widget)
{
    const QPoint at = widget->mapToGlobal(QPoint(0, 0));
    return QJsonArray { at.x(), at.y(), widget->width(), widget->height() };
}

static void logLayout(QDialog* dialog)
{
    QScrollArea* area = scrollAreaOf(dialog);
    if (!area || !dialog->isVisible()) {
        return;
    }

    QJsonObject entry;
    entry["dialog"] = QString::fromLatin1(dialog->metaObject()->className());
    entry["name"] = dialog->objectName();
    entry["narrow"] = dialog->property(NARROW).toBool();
    entry["rect"] = globalRect(dialog);
    entry["sideways"] = area->horizontalScrollBar()->maximum();
    entry["upAndDown"] = area->verticalScrollBar()->maximum();
    //! lote G: where a finger's scrollers are (a scroller left dragging kept every other one from starting)
    if (QScroller::hasScroller(area->viewport())) {
        entry["scroller"] = QString::fromLatin1(scrollerStateName(QScroller::scroller(area->viewport())->state()));
    }
    entry["activeScrollers"] = int(QScroller::activeScrollers().size());
    entry["fingerScrollers"] = int(fingerScrollers().size());

    if (const PageList p = pageListOf(dialog)) {
        QJsonObject list;
        list["shown"] = p.list->isVisible();
        list["rect"] = globalRect(p.list->viewport());
        const QAbstractItemModel* model = p.list->model();
        const QModelIndex root = p.list->rootIndex();
        const int rows = model ? model->rowCount(root) : 0;
        list["rows"] = rows;
        if (rows > 1) {
            const QRect first = p.list->visualRect(model->index(0, 0, root));
            const QRect second = p.list->visualRect(model->index(1, 0, root));
            const QPoint at = p.list->viewport()->mapToGlobal(first.topLeft());
            list["first"] = QJsonArray { at.x(), at.y(), first.width(), first.height() };
            list["pitch"] = second.top() - first.top();
            list["last"] = model->index(rows - 1, 0, root).data().toString();
        }
        list["current"] = p.list->currentIndex().data().toString();
        list["currentRow"] = p.list->currentIndex().row();
        list["scroll"] = p.list->verticalScrollBar()->value();
        list["scrollMax"] = p.list->verticalScrollBar()->maximum();
        list["sideways"] = p.list->horizontalScrollBar()->maximum();
        if (QScroller::hasScroller(p.list->viewport())) {
            list["scroller"] = QString::fromLatin1(scrollerStateName(QScroller::scroller(p.list->viewport())->state()));
        }
        entry["list"] = list;

        QJsonObject page;
        page["shown"] = p.stack->isVisible();
        page["rect"] = globalRect(p.stack);
        page["min"] = QJsonArray { p.stack->minimumWidth(), p.stack->minimumHeight() };
        int inner = 0;
        if (QWidget* current = p.stack->currentWidget()) {
            for (const QAbstractScrollArea* scroll : current->findChildren<QAbstractScrollArea*>()) {
                if (scroll->isVisible() && !qobject_cast<const QAbstractItemView*>(scroll)) {
                    inner = std::max(inner, scroll->horizontalScrollBar()->maximum());
                }
            }
        }
        page["innerSideways"] = inner;
        entry["page"] = page;

        if (QWidget* bar = pageBarOf(dialog)) {
            QJsonObject header;
            header["shown"] = bar->isVisible();
            if (auto* back = bar->findChild<QToolButton*>()) {
                header["back"] = globalRect(back);
                header["backName"] = back->accessibleName();
            }
            if (auto* title = bar->findChild<QLabel*>()) {
                header["title"] = title->text();
            }
            entry["bar"] = header;
        }
    }

    QJsonArray splitters;
    for (const QSplitter* splitter : dialog->findChildren<QSplitter*>()) {
        QJsonObject one;
        one["parent"] = splitter->parentWidget() ? QString::fromLatin1(splitter->parentWidget()->metaObject()->className()) : QString();
        one["vertical"] = splitter->orientation() == Qt::Vertical;
        one["shown"] = splitter->isVisible();
        splitters.append(one);
    }
    entry["splitters"] = splitters;

    QJsonArray buttons;
    for (const QPushButton* button : dialog->findChildren<QPushButton*>()) {
        const bool inBox = qobject_cast<const QDialogButtonBox*>(button->parentWidget());
        const QString name = button->objectName();
        if (button->isVisible()
            && (inBox || name.startsWith(QLatin1String("reset")) || name == QLatin1String("buttonApplyToAllParts"))) {
            QJsonObject one;
            one["text"] = button->text();
            one["rect"] = globalRect(button);
            buttons.append(one);
        }
    }
    entry["buttons"] = buttons;

    if (dialog->objectName() == QLatin1String("PageSettings")) {
        if (auto* size = dialog->findChild<QWidget*>(QStringLiteral("groupBox"))) {
            entry["sizeGroup"] = globalRect(size);
        }
        if (auto* margins = dialog->findChild<QWidget*>(QStringLiteral("groupBox_3"))) {
            entry["marginsGroup"] = globalRect(margins);
        }
    }

    LOGI() << "widget dialog layout: " << QJsonDocument(entry).toJson(QJsonDocument::Compact).toStdString();
}

static void logLayoutSoon(QDialog* dialog)
{
    QPointer<QDialog> guard(dialog);
    QTimer::singleShot(300, dialog, [guard]() {
        if (guard) {
            logLayout(guard);
        }
    });
}

void WebDialogFit::logLayouts()
{
    for (QWidget* widget : QApplication::topLevelWidgets()) {
        if (auto* dialog = qobject_cast<QDialog*>(widget); dialog && dialog->isVisible()) {
            logLayout(dialog);
        }
    }
}

//! The list of pages, or the page chosen in it alone under the bar with the back arrow (the narrow layout)
static void showPageOrList(QDialog* dialog, bool page)
{
    const PageList p = pageListOf(dialog);
    QWidget* bar = pageBarOf(dialog);
    if (!p || !bar) {
        return;
    }

    dialog->setProperty(PAGE_OPEN, page);
    if (auto* title = bar->findChild<QLabel*>()) {
        title->setText(p.list->currentIndex().data().toString());
    }

    //! the one shown first, so that the splitter is never left with nothing
    if (page) {
        p.stack->show();
        p.list->hide();
        bar->show();
        if (auto* back = bar->findChild<QToolButton*>()) {
            back->setFocus();
        }
    } else {
        p.list->show();
        p.stack->hide();
        bar->hide();
        p.list->scrollTo(p.list->currentIndex());
        p.list->setFocus();
    }
    LOGI() << "a dialog's list of pages, narrow: " << (page ? "the page" : "the list");
    logLayoutSoon(dialog);
}

//! The bar over the page in the narrow layout: the app's back arrow (IconCode ARROW_LEFT, the one Preferences has
//! there and the Style dialog's own button that hides its list) and the page's name
static void makePageBar(QDialog* dialog, const PageList& p)
{
    int index = -1;
    QBoxLayout* box = boxHolding(dialog, p.splitter, &index);
    if (!box) {
        return;
    }

    auto* bar = new QWidget();
    bar->setObjectName(QString::fromLatin1(PAGE_BAR_NAME));
    auto* column = new QVBoxLayout(bar);
    column->setContentsMargins(0, 4, 0, 0);
    column->setSpacing(4);
    auto* row = new QHBoxLayout();
    row->setContentsMargins(0, 0, 0, 0);
    row->setSpacing(8);

    auto* back = new QToolButton(bar);
    back->setObjectName(QStringLiteral("webPageBack"));
    back->setAutoRaise(true);
    muse::ui::WidgetUtils::setWidgetIcon(back, muse::ui::IconCode::Code::ARROW_LEFT);
    const int size = std::max(30, WebTouchTargets::touchTarget());
    back->setFixedSize(size, size);
    const QString backText = muse::qtrc("global", "Back");
    back->setToolTip(backText);
    back->setAccessibleName(backText);

    auto* title = new QLabel(bar);
    title->setObjectName(QStringLiteral("webPageTitle"));
    QFont font = title->font();
    font.setBold(true);
    if (font.pointSizeF() > 0) {
        font.setPointSizeF(font.pointSizeF() * 1.15);
    } else if (font.pixelSize() > 0) {
        font.setPixelSize(qRound(font.pixelSize() * 1.15));
    }
    title->setFont(font);

    auto* line = new QFrame(bar);
    line->setFrameShape(QFrame::HLine);
    line->setFrameShadow(QFrame::Sunken);

    row->addWidget(back);
    row->addWidget(title, 1);
    column->addLayout(row);
    column->addWidget(line);
    box->insertWidget(index, bar);
    bar->hide();

    QPointer<QDialog> guard(dialog);
    QObject::connect(back, &QToolButton::clicked, dialog, [guard]() {
        if (guard) {
            showPageOrList(guard, false);
        }
    });

    //! a tap on a page opens it, in the narrow layout; a branch (the Master palette's "Symbols") only opens and
    //! closes, as it does, and its children are pages
    auto open = [guard](const QModelIndex& index) {
        if (!guard || !guard->property(NARROW).toBool() || guard->property(PAGE_OPEN).toBool()) {
            return;
        }
        if (index.model() && index.model()->hasChildren(index)) {
            return;
        }
        showPageOrList(guard, true);
    };
    QObject::connect(p.list, &QAbstractItemView::clicked, dialog, open);
    QObject::connect(p.list, &QAbstractItemView::activated, dialog, open);

    QObject::connect(p.stack, &QStackedWidget::currentChanged, dialog, [guard]() {
        if (guard) {
            logLayoutSoon(guard);
        }
    });
}

namespace {
//! Lote G: a list of pages whose rows stay as wide as the list (WebTouchTargets' row delegate, "webFitRows"): laid out
//! again when its width changes, which a list view does by itself only when its height changes (QListView::resizeEvent,
//! in its default flow, top to bottom)
class FitRowsWatcher : public QObject
{
public:
    explicit FitRowsWatcher(QListView* list)
        : QObject(list), m_list(list)
    {
        list->viewport()->installEventFilter(this);
    }

    bool eventFilter(QObject*, QEvent* event) override
    {
        if (event->type() != QEvent::Resize || m_pending) {
            return false;
        }
        const auto* resize = static_cast<const QResizeEvent*>(event);
        if (resize->size().width() == resize->oldSize().width()) {
            return false;
        }
        m_pending = true;
        QTimer::singleShot(0, this, [this]() {
            m_pending = false;
            static_cast<QAbstractItemView*>(m_list)->doItemsLayout();
        });
        return false;
    }

private:
    QListView* m_list = nullptr;
    bool m_pending = false;
};
}

//! The list of pages never moves sideways: its rows as wide as it, a longer name cut with an ellipsis (lote G). On the
//! Android tablet on its side a wide page (Ottavas) squeezed the list to 104 logical px with rows of 207, and the list
//! got a scroll of its own sideways
static void fitRowsToList(QAbstractItemView* view)
{
    auto* list = qobject_cast<QListView*>(view);
    if (!list || list->property("webFitRows").toBool()) {
        return;
    }
    list->setProperty("webFitRows", true);
    list->setTextElideMode(Qt::ElideRight);
    list->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    new FitRowsWatcher(list);
    static_cast<QAbstractItemView*>(list)->doItemsLayout();
}

//! The page asks only for its own minimum, not for its preferred size (Style: EditStyle::adjustPagesStackSize) nor
//! for the largest of every page's minimum (QStackedLayout): where it is narrower, its own scroll areas scroll
static void fitStackToPage(QStackedWidget* stack)
{
    auto apply = [stack]() {
        QWidget* page = stack->currentWidget();
        if (!page) {
            return;
        }
        QSize least = page->minimumSizeHint().expandedTo(page->minimumSize());
        //! a width of 0 would give the stack back its layout's minimum
        least = least.expandedTo(QSize(1, 1));
        stack->setMinimumSize(least);
    };
    apply();
    //! after the dialog's own (connected first)
    QObject::connect(stack, &QStackedWidget::currentChanged, stack, apply);
}

//! How wide side-by-side panes need to be: their minimums, and the handles between them
static int sideBySideWidth(const QSplitter* splitter)
{
    int width = 0;
    int shown = 0;
    for (int i = 0; i < splitter->count(); ++i) {
        const QWidget* pane = splitter->widget(i);
        if (pane->isHidden()) {
            continue;
        }
        width += pane->minimumWidth() > 0 ? pane->minimumWidth() : std::max(0, pane->minimumSizeHint().width());
        ++shown;
    }
    return width + std::max(0, shown - 1) * splitter->handleWidth();
}

//! Other side-by-side panes (the Master palette's key and time signature editors: the palette, and "Create …"): one
//! above the other in the narrow layout, and on its side where they don't fit beside the list of pages
static void arrangeSplitters(QDialog* dialog, const PageList& p, bool narrow, int roomWidth)
{
    for (QSplitter* splitter : dialog->findChildren<QSplitter*>()) {
        if (splitter == p.splitter) {
            continue;
        }
        if (!splitter->property(ORIENTATION).isValid()) {
            splitter->setProperty(ORIENTATION, int(splitter->orientation()));
        }
        if (Qt::Orientation(splitter->property(ORIENTATION).toInt()) != Qt::Horizontal) {
            continue;
        }
        bool vertical = narrow;
        if (!narrow) {
            const int beside = (p && !p.list->isHidden()) ? p.list->width() : 0;
            vertical = sideBySideWidth(splitter) + beside + 48 > roomWidth;
        }
        const Qt::Orientation orientation = vertical ? Qt::Vertical : Qt::Horizontal;
        if (splitter->orientation() != orientation) {
            splitter->setOrientation(orientation);
        }
    }

    //! the Master palette's "Create time signature": "Text: … / …" under "Value: … / …" in the narrow layout, where
    //! the two side by side were a few px wider than the page (timedialog.ui's horizontalLayout_3)
    for (QWidget* widget : dialog->findChildren<QWidget*>()) {
        if (qstrcmp(widget->metaObject()->className(), "mu::palette::TimeDialog") != 0) {
            continue;
        }
        if (auto* fields = widget->findChild<QBoxLayout*>(QStringLiteral("horizontalLayout_3"))) {
            const QBoxLayout::Direction direction = narrow ? QBoxLayout::TopToBottom : QBoxLayout::LeftToRight;
            if (fields->direction() != direction) {
                fields->setDirection(direction);
            }
        }
    }
}

//! A row's items before `index` and from it on put in two rows of their own inside it, so that the row can show them
//! side by side as before (LeftToRight) or one above the other (TopToBottom). The first part ends in a stretch where it
//! has no spacer of its own, so that its items keep their places at the left.
static void splitRow(QBoxLayout* row, int index)
{
    auto* left = new QHBoxLayout();
    auto* right = new QHBoxLayout();
    left->setContentsMargins(0, 0, 0, 0);
    right->setContentsMargins(0, 0, 0, 0);
    left->setSpacing(row->spacing());
    right->setSpacing(row->spacing());
    QList<QLayoutItem*> items;
    while (row->count() > 0) {
        items.append(row->takeAt(0));
    }
    bool spacer = false;
    for (int i = 0; i < items.size(); ++i) {
        QBoxLayout* part = i < index ? left : right;
        //! a layout taken out has no parent (QBoxLayout::takeAt): added as a layout, it gets one again, and a change
        //! inside it still lays the dialog out again
        if (QLayout* layout = items.at(i)->layout()) {
            part->addLayout(layout);
        } else {
            part->addItem(items.at(i));
        }
        spacer = spacer || (i < index && items.at(i)->spacerItem());
    }
    if (!spacer) {
        left->addStretch();
    }
    row->addLayout(left);
    row->addLayout(right);
    row->setProperty(ROW_SPLIT, true);
}

//! The buttons beside the dialog's OK and Cancel (Reset, Apply to all parts, the previous and next arrows) on a row of
//! their own above them, in the narrow layout: the row gets two rows in it, side by side as before, or one above the other
static void arrangeButtonRow(QDialog* dialog, bool narrow)
{
    QDialogButtonBox* buttons = buttonBoxOf(dialog);
    if (!buttons) {
        return;
    }
    int index = -1;
    QBoxLayout* row = boxHolding(dialog, buttons, &index);
    if (!row) {
        return;
    }

    if (!row->property(ROW_SPLIT).toBool()) {
        if (row->direction() != QBoxLayout::LeftToRight || index <= 0) {
            return;
        }
        bool besides = false;
        for (int i = 0; i < index; ++i) {
            //! a widget, or a row of them (Staff/Part properties' previous and next arrows, lote I)
            besides = besides || row->itemAt(i)->widget() || row->itemAt(i)->layout();
        }
        if (!besides) {
            return;
        }
        splitRow(row, index);
    }

    const QBoxLayout::Direction direction = narrow ? QBoxLayout::TopToBottom : QBoxLayout::LeftToRight;
    if (row->direction() != direction) {
        row->setDirection(direction);
    }

    if (narrow) {
        //! OK, Cancel and a third button of the box (Style's "Apply to all parts") share the width where three of the
        //! app's 132 don't fit, down to their text's width (the app's buttons are at least 132 wide)
        for (QAbstractButton* button : buttons->buttons()) {
            QString text = button->text();
            text.remove(QLatin1Char('&'));
            const int least = button->fontMetrics().horizontalAdvance(text) + 24;
            button->setMinimumWidth(std::max(least, WebTouchTargets::touchTarget()));
        }
    }
}

//! Page settings: the margins under the page size, scaling and unit in the narrow layout (beside them as before
//! where it is wider)
static void arrangePageSettings(QDialog* dialog, bool narrow)
{
    QWidget* size = dialog->findChild<QWidget*>(QStringLiteral("groupBox"));
    QWidget* margins = dialog->findChild<QWidget*>(QStringLiteral("groupBox_3"));
    if (!size || !margins || !size->parentWidget()) {
        return;
    }
    auto* grid = qobject_cast<QGridLayout*>(size->parentWidget()->layout());
    if (!grid) {
        return;
    }

    int sizeAt = -1;
    int marginsAt = -1;
    for (int i = 0; i < grid->count(); ++i) {
        const QLayout* column = grid->itemAt(i)->layout();
        if (!column) {
            continue;
        }
        if (column->indexOf(size) >= 0) {
            sizeAt = i;
        }
        if (column->indexOf(margins) >= 0) {
            marginsAt = i;
        }
    }
    if (sizeAt < 0 || marginsAt < 0) {
        return;
    }

    int row = 0;
    int col = 0;
    int rowSpan = 0;
    int colSpan = 0;
    grid->getItemPosition(marginsAt, &row, &col, &rowSpan, &colSpan);
    if ((col == 0) == narrow) {
        return;
    }

    //! the later one first, so that the other keeps its index
    QLayoutItem* later = grid->takeAt(std::max(sizeAt, marginsAt));
    QLayoutItem* earlier = grid->takeAt(std::min(sizeAt, marginsAt));
    QLayoutItem* sizeItem = sizeAt > marginsAt ? later : earlier;
    QLayoutItem* marginsItem = sizeAt > marginsAt ? earlier : later;
    if (narrow) {
        grid->addItem(sizeItem, 0, 0, 1, 1);
        grid->addItem(marginsItem, 1, 0, 1, 1);
    } else {
        grid->addItem(sizeItem, 0, 0, 2, 1);
        grid->addItem(marginsItem, 0, 1, 1, 1);
    }
    grid->invalidate();
}

// ---------------------------------------------------------------------------------------------------------------
// Lote I of docs/TABLET.md: Staff/Part properties and Measure properties, their columns side by side where they fit
// the dialog's width, one above the other where they don't

namespace {
//! A grid's cells as the dialog made them (its .ui), so that they can be laid out again in blocks of columns
class GridCells : public QObject
{
public:
    struct Cell {
        QLayoutItem* item = nullptr;
        int row = 0;
        int col = 0;
        int rowSpan = 1;
        int colSpan = 1;
    };

    explicit GridCells(QGridLayout* grid)
        : QObject(grid)
    {
        for (int i = 0; i < grid->count(); ++i) {
            Cell cell;
            cell.item = grid->itemAt(i);
            grid->getItemPosition(i, &cell.row, &cell.col, &cell.rowSpan, &cell.colSpan);
            rows = std::max(rows, cell.row + cell.rowSpan);
            cols = std::max(cols, cell.col + cell.colSpan);
            cells.append(cell);
        }
    }

    QList<Cell> cells;
    int rows = 0;
    int cols = 0;
    int perRow = 0;
};
}

static const char GRID_CELLS[] = "webGridCells";

static GridCells* gridCellsOf(const QGridLayout* grid)
{
    return static_cast<GridCells*>(grid->property(GRID_CELLS).value<QObject*>());
}

//! The grid's columns in blocks of `blockCols` (a label, its field, and the spacer after them), `perRow` blocks side by
//! side and the next ones under them, each block keeping its rows; with every block side by side, the grid as it was
static void layOutBlocks(QGridLayout* grid, int blockCols, int perRow)
{
    GridCells* cells = gridCellsOf(grid);
    if (!cells) {
        cells = new GridCells(grid);
        grid->setProperty(GRID_CELLS, QVariant::fromValue(static_cast<QObject*>(cells)));
        cells->perRow = (cells->cols + blockCols - 1) / blockCols;
    }
    if (cells->perRow == perRow) {
        return;
    }
    cells->perRow = perRow;

    while (grid->count() > 0) {
        grid->takeAt(0);
    }
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        const int block = cell.col / blockCols;
        const int row = cell.row + (block / perRow) * cells->rows;
        const int col = cell.col % blockCols + (block % perRow) * blockCols;
        if (QLayout* layout = cell.item->layout()) {
            grid->addLayout(layout, row, col, cell.rowSpan, cell.colSpan);
        } else {
            grid->addItem(cell.item, row, col, cell.rowSpan, cell.colSpan);
        }
    }
    grid->invalidate();
}

//! How much width the layouts and widgets around a layout take, up to the dialog's content: their margins (a group box's
//! frame and title among them). The columns here are each as wide as the content (the group boxes span the dialog).
static int widthAround(const QLayout* layout, const QWidget* content)
{
    int around = 0;
    const QObject* at = layout->parent();
    while (at && at != content) {
        if (auto* l = qobject_cast<const QLayout*>(at)) {
            around += l->contentsMargins().left() + l->contentsMargins().right();
            at = l->parent();
            continue;
        }
        auto* widget = qobject_cast<const QWidget*>(at);
        if (!widget) {
            break;
        }
        around += widget->contentsMargins().left() + widget->contentsMargins().right();
        QWidget* parent = widget->parentWidget();
        int index = -1;
        at = parent ? layoutHolding(parent->layout(), widget, &index) : nullptr;
    }
    return around;
}

//! A row whose two parts (the items before the named widget, and from it on) go one above the other where the row is
//! wider than the room; a label beginning each part gets the width of the wider one, so that the fields under each
//! other line up (Staff/Part properties' "Amateur:" and "Professional:")
static bool arrangeRowParts(QBoxLayout* row, const char* firstOfSecond, int room, const QWidget* content)
{
    if (!row->property(ROW_SPLIT).toBool()) {
        int index = -1;
        for (int i = 0; i < row->count(); ++i) {
            if (row->itemAt(i)->widget() && row->itemAt(i)->widget()->objectName() == QLatin1String(firstOfSecond)) {
                index = i;
                break;
            }
        }
        if (index <= 0) {
            return false;
        }
        splitRow(row, index);
    }

    //! measured as the dialog made it: side by side, the labels at their own widths
    QList<QLabel*> labels;
    for (int i = 0; i < row->count(); ++i) {
        QLayout* part = row->itemAt(i)->layout();
        QLayoutItem* first = part && part->count() > 0 ? part->itemAt(0) : nullptr;
        if (auto* label = first ? qobject_cast<QLabel*>(first->widget()) : nullptr) {
            labels.append(label);
        }
    }
    for (QLabel* label : std::as_const(labels)) {
        if (!label->property("webLeastWidth").isValid()) {
            label->setProperty("webLeastWidth", label->minimumWidth());
        }
        label->setMinimumWidth(label->property("webLeastWidth").toInt());
    }
    for (int i = 0; i < row->count(); ++i) {
        if (QLayout* part = row->itemAt(i)->layout()) {
            part->invalidate();
        }
    }
    if (row->direction() != QBoxLayout::LeftToRight) {
        row->setDirection(QBoxLayout::LeftToRight);
    }
    row->invalidate();
    const bool above = row->minimumSize().width() + widthAround(row, content) > room;
    if (above) {
        row->setDirection(QBoxLayout::TopToBottom);
        if (labels.size() == 2) {
            int width = 0;
            for (QLabel* label : std::as_const(labels)) {
                width = std::max(width, label->sizeHint().width());
            }
            for (QLabel* label : std::as_const(labels)) {
                label->setMinimumWidth(width);
            }
        }
    }
    return above;
}

//! Staff/Part properties (editstaff.ui) and Measure properties (measureproperties.ui): the blocks of their grids side
//! by side as far as they fit the room, then under each other, and their long rows in two where they don't fit
static void arrangeColumns(QDialog* dialog, int room)
{
    struct Grid {
        const char* name;
        int blockCols;
    };
    struct Row {
        const char* name;
        const char* firstOfSecond;
    };
    QList<Grid> grids;
    QList<Row> rows;
    const char* className = dialog->metaObject()->className();
    if (qstrcmp(className, "mu::notation::EditStaff") == 0) {
        //! Staff properties: "Style group … Scale", "Show clef … Merge matching rests", "Invisible staff lines … Advanced
        //! style properties", each a label, its field and a spacer
        grids = { { "gridLayout_2", 3 } };
        rows = {
            { "hLayout_PitchRanges", "label_8" },               //! Amateur … | Professional …
            { "transp_Main", "iList" },                          //! Transposition: 0 Octave(s) + | the interval, Up, Down
            { "transp_PreferSharpFlat_Layout", "preferSharpFlat" },
            { "horizontalLayout_4", "noReflectTranspositionInLinkedTab" },
        };
    } else if (qstrcmp(className, "mu::notation::MeasurePropertiesDialog") == 0) {
        //! Other: "Exclude from measure count … Add to measure number", "Break multimeasure rest … Play count"
        grids = { { "gridLayout1", 3 } };
    } else {
        return;
    }

    QScrollArea* area = scrollAreaOf(dialog);
    const QWidget* content = area ? area->widget() : nullptr;
    if (!content) {
        return;
    }

    QStringList done;
    for (const Grid& g : std::as_const(grids)) {
        auto* grid = qobject_cast<QGridLayout*>(layoutOf(dialog, g.name));
        if (!grid) {
            continue;
        }
        const GridCells* cells = gridCellsOf(grid);
        const int cols = cells ? cells->cols : grid->columnCount();
        const int blocks = std::max(1, (cols + g.blockCols - 1) / g.blockCols);
        int perRow = blocks;
        for (; perRow > 1; --perRow) {
            layOutBlocks(grid, g.blockCols, perRow);
            if (grid->minimumSize().width() + widthAround(grid, content) <= room) {
                break;
            }
        }
        layOutBlocks(grid, g.blockCols, perRow);
        done << QString::fromLatin1(g.name) + QLatin1Char(' ') + QString::number(perRow) + QLatin1Char('/') + QString::number(blocks);
    }
    for (const Row& r : std::as_const(rows)) {
        auto* row = qobject_cast<QBoxLayout*>(layoutOf(dialog, r.name));
        if (row) {
            done << QString::fromLatin1(r.name) + (arrangeRowParts(row, r.firstOfSecond, room, content) ? QStringLiteral(" above")
                                                   : QStringLiteral(" beside"));
        }
    }
    LOGI() << "a dialog's columns laid out for " << room << " px: " << className << ", " << done.join(QStringLiteral(", ")).toStdString();
}

//! The row with the dialog's OK and Cancel below its scroll area, always in sight, as the QML dialogs have them on a
//! touch screen (lotes B and C: New score, Preferences, Export)
static void pinButtonRow(QDialog* dialog)
{
    QScrollArea* area = scrollAreaOf(dialog);
    QDialogButtonBox* buttons = buttonBoxOf(dialog);
    QLayout* outer = dialog->layout();
    if (!area || !buttons || !outer || !area->widget() || !area->widget()->layout()) {
        return;
    }
    QLayout* top = area->widget()->layout();
    int index = -1;
    QBoxLayout* row = boxHolding(dialog, buttons, &index);
    if (row && row->direction() != QBoxLayout::LeftToRight && row->direction() != QBoxLayout::RightToLeft) {
        //! a column with the box in it: the box alone
        row = nullptr;
    }

    //! What goes below: the row with the box, wherever it is in the content's layouts (Style's last row, Page
    //! settings' last grid row, Measure properties' row of arrows and buttons inside a column, lote I); or, where the
    //! box is a cell of a grid (Staff/Part properties), every cell of its grid row, in a row of their own; or the box alone
    QLayoutItem* item = nullptr;
    int at = -1;
    if (QLayout* parent = row ? layoutHolding(top, row, &at) : nullptr) {
        item = parent->takeAt(at);
    } else if (QLayout* holding = layoutHolding(top, buttons, &at)) {
        auto* grid = qobject_cast<QGridLayout*>(holding);
        int gridRow = 0;
        int col = 0;
        int rowSpan = 0;
        int colSpan = 0;
        if (grid) {
            grid->getItemPosition(at, &gridRow, &col, &rowSpan, &colSpan);
        }
        if (grid && rowSpan == 1) {
            QList<std::pair<int, QLayoutItem*> > cells;
            for (int i = grid->count() - 1; i >= 0; --i) {
                int r = 0;
                int c = 0;
                int rs = 0;
                int cs = 0;
                grid->getItemPosition(i, &r, &c, &rs, &cs);
                if (r == gridRow && rs == 1) {
                    //! from the last, so that the indices still to take stay as they are
                    cells.append({ c, grid->takeAt(i) });
                }
            }
            std::sort(cells.begin(), cells.end(), [](const auto& a, const auto& b) { return a.first < b.first; });
            auto* cellsRow = new QHBoxLayout();
            cellsRow->setContentsMargins(0, 0, 0, 0);
            cellsRow->setSpacing(grid->horizontalSpacing() >= 0 ? grid->horizontalSpacing() : 6);
            for (const auto& cell : std::as_const(cells)) {
                if (QLayout* layout = cell.second->layout()) {
                    cellsRow->addLayout(layout);
                } else if (QWidget* widget = cell.second->widget()) {
                    cellsRow->addWidget(widget);
                    delete cell.second;
                } else {
                    cellsRow->addItem(cell.second);
                }
            }
            //! the box at the right, as in the grid's last column
            cellsRow->setStretchFactor(buttons, 1);
            item = cellsRow;
        } else {
            item = holding->takeAt(at);
        }
    }
    if (!item) {
        return;
    }

    auto* holder = new QWidget(dialog);
    holder->setObjectName(QStringLiteral("webDialogFitButtons"));
    auto* column = new QVBoxLayout(holder);
    const QMargins margins = top->contentsMargins();
    column->setContentsMargins(margins.left(), std::max(6, top->spacing()), margins.right(), margins.bottom());
    column->setSpacing(std::max(6, top->spacing()));
    outer->addWidget(holder);
    //! shown before it gets the widgets, as the scroll area's content is
    holder->show();

    if (QLayout* layout = item->layout()) {
        if (layout->parent()) {
            layout->setParent(nullptr);
        }
        column->addLayout(layout);
    } else if (QWidget* widget = item->widget()) {
        column->addWidget(widget);
        delete item;
    }
}

static void arrange(QDialog* dialog, int roomWidth, bool justShown)
{
    const bool first = !dialog->property(NARROW).isValid();
    const bool wasNarrow = dialog->property(NARROW).toBool();
    const bool narrow = roomWidth < NARROW_WIDTH;
    dialog->setProperty(NARROW, narrow);

    if (first) {
        pinButtonRow(dialog);
    }

    const PageList p = pageListOf(dialog);
    if (p) {
        if (first) {
            fitStackToPage(p.stack);
            makePageBar(dialog, p);
            fitRowsToList(p.list);
        }
        //! the rows end in an arrow where a tap opens a page (WebTouchTargets' row delegate)
        p.list->setProperty("webDrillDown", narrow);
        p.list->viewport()->update();

        //! the Style dialog's own button that hides and shows its list: the back arrow does that here
        QWidget* toggle = dialog->findChild<QWidget*>(QStringLiteral("buttonTogglePagelist"));
        if (narrow) {
            if (toggle) {
                toggle->hide();
            }
            if (first || justShown || !wasNarrow) {
                //! opened on a page asked for (Style's currentPageCode, set by whoever opens it there): that page
                const bool asked = (first || justShown) && !dialog->property("currentPageCode").toString().isEmpty();
                showPageOrList(dialog, asked);
            }
        } else {
            if (toggle) {
                toggle->show();
            }
            if (QWidget* bar = pageBarOf(dialog)) {
                bar->hide();
            }
            p.list->show();
            p.stack->show();
            dialog->setProperty(PAGE_OPEN, false);
        }
    }

    arrangeSplitters(dialog, p, narrow, roomWidth);
    if (QScrollArea* area = scrollAreaOf(dialog)) {
        //! the content's width: the dialog's, less a scroll bar up and down (it has one, or may get one once laid out)
        const int bar = area->style()->pixelMetric(QStyle::PM_ScrollBarExtent, nullptr, area);
        arrangeColumns(dialog, dialog->width() - 2 * area->frameWidth() - bar);
    }
    arrangeButtonRow(dialog, narrow);
    if (dialog->objectName() == QLatin1String("PageSettings")) {
        arrangePageSettings(dialog, narrow);
    }

    if (first || narrow != wasNarrow) {
        LOGI() << "a dialog laid out for a touch screen: " << dialog->metaObject()->className() << ", narrow: " << narrow;
    }
    logLayoutSoon(dialog);
}

//! The dialog moved back inside the page where it goes past an edge
static void keepInside(QDialog* dialog, const QRect& available)
{
    const QRect frameRect = dialog->frameGeometry();
    const int x = std::clamp(frameRect.x(), available.left(), std::max(available.left(), available.right() + 1 - frameRect.width()));
    const int y = std::clamp(frameRect.y(), available.top(), std::max(available.top(), available.bottom() + 1 - frameRect.height()));
    if (x != frameRect.x() || y != frameRect.y()) {
        dialog->move(x, y);
    }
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

    //! lote D: on a touch screen, its lists move with a finger (nothing on a desktop screen)
    WebTouchTargets::touchLists(dialog);
    if (isTouchScreen()) {
        stopStaleScrollers();
        traceFingersOn(dialog);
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

    const bool justShown = dialog->property(JUST_SHOWN).toBool();
    dialog->setProperty(JUST_SHOWN, false);
    if (area && isTouchScreen()) {
        arrange(dialog, room.width(), justShown);
        makeContainersNative(dialog);

        //! lote I: a dialog whose content still scrolls up and down once laid out for its width (Measure properties
        //! upright, its columns under each other) as high as the page, as far as its content needs: before, its
        //! buttons were half cut at the bottom with a third of the page empty under it. Once its content is laid out.
        QPointer<QDialog> guard(dialog);
        auto grow = [guard, room, available]() {
            QScrollArea* scroll = guard && guard->isVisible() ? scrollAreaOf(guard) : nullptr;
            const int more = scroll ? scroll->verticalScrollBar()->maximum() : 0;
            if (more <= 0 || guard->height() >= room.height()) {
                return;
            }
            const int height = std::min(room.height(), guard->height() + more);
            guard->resize(guard->width(), height);
            keepInside(guard, available);
            LOGI() << "a dialog whose content scrolls up and down made higher: " << guard->metaObject()->className() << " "
                   << height << " of " << room.height();
        };
        QTimer::singleShot(60, dialog, grow);
        QTimer::singleShot(400, dialog, grow);
    }

    keepInside(dialog, available);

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
    dialog->setProperty(JUST_SHOWN, true);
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
