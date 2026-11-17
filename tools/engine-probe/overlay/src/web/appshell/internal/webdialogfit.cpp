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

#include <QAbstractButton>
#include <QAbstractItemView>
#include <QAbstractSpinBox>
#include <QApplication>
#include <QBoxLayout>
#include <QCheckBox>
#include <QComboBox>
#include <QDialog>
#include <QDialogButtonBox>
#include <QElapsedTimer>
#include <QEvent>
#include <QFrame>
#include <QGesture>
#include <QGestureRecognizer>
#include <QGridLayout>
#include <QGroupBox>
#include <QHash>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLabel>
#include <QLayout>
#include <QLineEdit>
#include <QListView>
#include <QMouseEvent>
#include <QPlainTextEdit>
#include <QPointer>
#include <QRadioButton>
#include <QRegularExpression>
#include <QResizeEvent>
#include <QPushButton>
#include <QScreen>
#include <QSet>
#include <QTextDocument>
#include <QTextEdit>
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
static const char LIST_ALONE[] = "webDialogFitListAlone";
static const char ORIENTATION[] = "webDialogFitOrientation";
static const char ROW_SPLIT[] = "webDialogFitRowSplit";
static const char PAGE_BAR_NAME[] = "webPageBar";
static const int EDGE = 2;
//! narrower than this (logical px, both tablets upright), a list of pages and its page take turns, as in Preferences
//! (lote C of docs/TABLET.md, PreferencesDialog.qml)
static const int NARROW_WIDTH = 600;
//! narrower than this, the Style dialog's list and page take turns (lote J): beside its list a page has less than the
//! about 400 px the Android tablet upright gives it
static const int STYLE_ALONE_WIDTH = 720;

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
    entry["alone"] = dialog->property(LIST_ALONE).toBool();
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
        if (!guard || !guard->property(LIST_ALONE).toBool() || guard->property(PAGE_OPEN).toBool()) {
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

static void fitStylePage(QDialog* dialog);

//! The page asks only for its own minimum, not for its preferred size (Style: EditStyle::adjustPagesStackSize) nor
//! for the largest of every page's minimum (QStackedLayout): where it is narrower, its own scroll areas scroll. A Style
//! page is first laid out for the room it gets (lote J).
static void applyStackMinimum(QStackedWidget* stack)
{
    QWidget* page = stack->currentWidget();
    if (!page) {
        return;
    }
    if (auto* dialog = qobject_cast<QDialog*>(stack->window())) {
        fitStylePage(dialog);
    }
    QSize least = page->minimumSizeHint().expandedTo(page->minimumSize());
    //! a width of 0 would give the stack back its layout's minimum
    least = least.expandedTo(QSize(1, 1));
    stack->setMinimumSize(least);
}

static void fitStackToPage(QStackedWidget* stack)
{
    applyStackMinimum(stack);
    //! after the dialog's own (connected first)
    QObject::connect(stack, &QStackedWidget::currentChanged, stack, [stack]() { applyStackMinimum(stack); });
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

    //! Lote J (the Style dialog's pages): the columns where a block of label/field columns begins, how many blocks are
    //! side by side now, and whether the labels are above their fields
    QList<int> starts;
    int placedPerRow = 0;
    bool labelsAbove = false;
    //! every cell one under the other (a grid of group boxes side by side: Tuplets)
    bool column = false;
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

// ---------------------------------------------------------------------------------------------------------------
// Lote J of docs/TABLET.md: the Style dialog's pages laid out for the width they get on a touch screen, where they are
// wider than it. In this order, each step only where what it changes is still too wide: rows of group boxes (or of
// columns of fields) one above the other, a grid's blocks of label/field columns under each other, and a grid of group
// boxes in one column; long texts (labels, check boxes, radio buttons) in up to four lines; a grid's labels above their
// fields, and a row's closing label under it; and, last, wide combo boxes, text fields and fixed gaps narrower (and a
// fifth line). The form of the tag (editstyle.ui) is not rewritten: these are its own widgets and
// layouts, moved; and each change is undone when the page gets more room (the tablet turned).

namespace {
enum class FitStep {
    Structure,
    Texts,
    LabelsAbove,
    Fields,
};

//! The page being laid out, whether a change since the sizes were last measured again, and how many lines a text may
//! take in this step
struct StyleFit {
    QWidget* page = nullptr;
    bool dirty = false;
    int maxLines = 4;
};
StyleFit s_styleFit;

//! A row's items as editstyle.ui made it, before a label at its end went under the rest (Dynamics & hairpins: "Voices
//! 1 & 3 above staff, …" beside the position)
class RowItems : public QObject
{
public:
    explicit RowItems(QObject* parent)
        : QObject(parent) {}

    QList<QLayoutItem*> items;
    QLayout* first = nullptr;
    QLayout* second = nullptr;
};

struct SpacerSize {
    QSize size;
    QSizePolicy::Policy horizontal = QSizePolicy::Minimum;
    QSizePolicy::Policy vertical = QSizePolicy::Minimum;
    const QObject* page = nullptr;
};
//! The spacers made narrower, with their sizes as editstyle.ui made them
QHash<QSpacerItem*, SpacerSize> s_spacers;
}

static const char ROW_ITEMS[] = "webRowItems";
static const char ORIGINAL_MIN_HEIGHT[] = "webOriginalMinHeight";

static const char FIT_ROOM[] = "webStyleFitRoom";
static const char ORIGINAL_TEXT[] = "webOriginalText";
static const char BROKEN_TEXT[] = "webBrokenText";
static const char ORIGINAL_DIRECTION[] = "webOriginalDirection";
static const char ORIGINAL_MIN_WIDTH[] = "webOriginalMinWidth";
static const char ORIGINAL_ADJUST[] = "webOriginalAdjust";
static const char ORIGINAL_CONTENTS[] = "webOriginalContentsLength";
//! a text in more lines than this is left to the next step (its label above its field)
static const int MAX_LINES = 4;
//! a text field or a combo box is not made narrower than this (logical px)
static const int LEAST_FIELD = 64;

//! Every layout and widget of the page measured again: a layout keeps its sizes (QBoxLayout, QGridLayout) and a widget
//! item its widget's (QWidgetItemV2) until told, which a change deep in the page does only for its own parent
static void refreshSizes(QWidget* root)
{
    for (QLayout* layout : root->findChildren<QLayout*>()) {
        layout->invalidate();
    }
    for (QWidget* widget : root->findChildren<QWidget*>()) {
        widget->updateGeometry();
    }
    root->updateGeometry();
}

static void changed()
{
    s_styleFit.dirty = true;
}

static void measureReady()
{
    if (s_styleFit.dirty && s_styleFit.page) {
        refreshSizes(s_styleFit.page);
        s_styleFit.dirty = false;
    }
}

//! A grid of the page with its cells as editstyle.ui made them, and where its blocks of columns begin: a column with
//! labels (two or more) after a column with neither labels nor fields (a spacer, the reset buttons), where the first
//! column has labels too (System: "Bracket thickness: … ↺ ⟷ | Brace thickness: … ↺ ⟷")
static GridCells* styleCellsOf(QGridLayout* grid)
{
    if (GridCells* cells = gridCellsOf(grid)) {
        return cells;
    }
    auto* cells = new GridCells(grid);
    grid->setProperty(GRID_CELLS, QVariant::fromValue(static_cast<QObject*>(cells)));

    QList<int> labels(cells->cols, 0);
    QList<int> fields(cells->cols, 0);
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        if (cell.colSpan != 1) {
            continue;
        }
        if (QWidget* widget = cell.item->widget()) {
            if (qobject_cast<QLabel*>(widget)) {
                ++labels[cell.col];
            } else if (!qobject_cast<QToolButton*>(widget)) {
                ++fields[cell.col];
            }
        } else if (cell.item->layout()) {
            ++fields[cell.col];
        }
    }
    cells->starts = { 0 };
    if (cells->cols > 0 && labels.at(0) >= 2) {
        for (int c = 1; c < cells->cols; ++c) {
            if (labels.at(c) >= 2 && labels.at(c - 1) == 0 && fields.at(c - 1) == 0) {
                cells->starts.append(c);
            }
        }
    }
    cells->placedPerRow = int(cells->starts.size());
    return cells;
}

//! The grid's blocks, `perRow` side by side and the next ones under them. A row with a cell across blocks (Ottavas' lines)
//! stays a row of its own between the blocks' rows above and below it. With `labelsAbove`, a row beginning with a label
//! becomes two: the label across the grid, then the rest of the row.
static void placeStyleCells(QGridLayout* grid, GridCells* cells, int perRow, bool labelsAbove)
{
    const QList<int>& starts = cells->starts;
    const int blocks = int(starts.size());
    perRow = std::clamp(perRow, 1, blocks);
    if (cells->placedPerRow == perRow && cells->labelsAbove == labelsAbove && !cells->column) {
        return;
    }

    auto blockOf = [&starts](int col) {
        int block = 0;
        for (int i = 0; i < starts.size(); ++i) {
            if (col >= starts.at(i)) {
                block = i;
            }
        }
        return block;
    };
    auto blockEnd = [&starts, cells](int block) { return block + 1 < starts.size() ? starts.at(block + 1) : cells->cols; };

    QList<int> slotWidth(perRow, 0);
    for (int b = 0; b < blocks; ++b) {
        slotWidth[b % perRow] = std::max(slotWidth.at(b % perRow), blockEnd(b) - starts.at(b));
    }
    QList<int> slotAt(perRow, 0);
    for (int k = 1; k < perRow; ++k) {
        slotAt[k] = slotAt.at(k - 1) + slotWidth.at(k - 1);
    }
    const int width = std::max(1, slotAt.last() + slotWidth.last());
    const int groups = (blocks + perRow - 1) / perRow;

    QSet<int> acrossRows;
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        if (blockOf(cell.col) != blockOf(cell.col + cell.colSpan - 1)) {
            for (int r = cell.row; r < cell.row + cell.rowSpan; ++r) {
                acrossRows.insert(r);
            }
        }
    }
    //! the new row of each row, for each group of blocks side by side
    QList<QList<int> > rowOf(groups, QList<int>(cells->rows, 0));
    int next = 0;
    for (int r = 0; r < cells->rows;) {
        if (acrossRows.contains(r)) {
            for (int g = 0; g < groups; ++g) {
                rowOf[g][r] = next;
            }
            ++next;
            ++r;
            continue;
        }
        int end = r;
        while (end < cells->rows && !acrossRows.contains(end)) {
            ++end;
        }
        for (int g = 0; g < groups; ++g) {
            for (int rr = r; rr < end; ++rr) {
                rowOf[g][rr] = next++;
            }
        }
        r = end;
    }

    struct Placed {
        QLayoutItem* item = nullptr;
        int row = 0;
        int col = 0;
        int rowSpan = 1;
        int colSpan = 1;
        bool label = false;
    };
    QList<Placed> placed;
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        const int block = blockOf(cell.col);
        const bool across = block != blockOf(cell.col + cell.colSpan - 1);
        Placed p;
        p.item = cell.item;
        p.col = cell.col - starts.at(block) + slotAt.at(block % perRow);
        p.row = rowOf.at(across ? 0 : block / perRow).at(cell.row);
        p.rowSpan = cell.rowSpan;
        p.colSpan = std::max(1, std::min(cell.colSpan, width - p.col));
        QWidget* widget = cell.item->widget();
        p.label = cell.colSpan == 1 && cell.rowSpan == 1
                  && (qobject_cast<QLabel*>(widget) || qobject_cast<QCheckBox*>(widget) || qobject_cast<QRadioButton*>(widget));
        placed.append(p);
    }

    if (labelsAbove) {
        //! a row's fields: neither a label, a check box, a radio button nor a reset button (Rests: "Fixed, based on
        //! time signature of:" and its field)
        auto isField = [](const Placed& p) {
            if (p.item->spacerItem() || p.label) {
                return false;
            }
            QWidget* widget = p.item->widget();
            return !widget || !qobject_cast<QToolButton*>(widget);
        };
        QHash<int, int> inRow;
        QSet<int> withField;
        QHash<int, int> nextCol;
        for (const Placed& p : std::as_const(placed)) {
            if (p.item->spacerItem()) {
                continue;
            }
            ++inRow[p.row];
            if (isField(p)) {
                withField.insert(p.row);
            }
            if (p.col > 0) {
                nextCol[p.row] = nextCol.contains(p.row) ? std::min(nextCol.value(p.row), p.col) : p.col;
            }
        }
        QSet<int> split;
        for (const Placed& p : std::as_const(placed)) {
            const bool isLabel = qobject_cast<QLabel*>(p.item->widget());
            if (p.label && p.col == 0 && (isLabel ? inRow.value(p.row) > 1 : withField.contains(p.row))) {
                split.insert(p.row);
            }
        }
        //! a label, a check box or a radio button with no field beside it as wide as the row lets it (to its reset
        //! button, or the whole row), so that the first column is no wider than the labels' fields need
        for (Placed& p : placed) {
            if (p.label && p.col == 0 && !split.contains(p.row)) {
                p.colSpan = std::max(1, nextCol.value(p.row, width));
            }
        }
        QList<int> splitRows(split.begin(), split.end());
        std::sort(splitRows.begin(), splitRows.end());
        for (Placed& p : placed) {
            const int before = int(std::lower_bound(splitRows.begin(), splitRows.end(), p.row) - splitRows.begin());
            if (!split.contains(p.row)) {
                p.row += before;
            } else if (p.label && p.col == 0) {
                p.row += before;
                p.colSpan = width;
            } else {
                p.row += before + 1;
            }
        }
    }

    while (grid->count() > 0) {
        grid->takeAt(0);
    }
    for (const Placed& p : std::as_const(placed)) {
        if (QLayout* layout = p.item->layout()) {
            grid->addLayout(layout, p.row, p.col, p.rowSpan, p.colSpan);
        } else {
            grid->addItem(p.item, p.row, p.col, p.rowSpan, p.colSpan);
        }
    }
    grid->invalidate();
    cells->placedPerRow = perRow;
    cells->labelsAbove = labelsAbove;
    cells->column = false;
    changed();
}

//! Labels above their fields: in a grid whose blocks are one under the other, with two labels or more beginning its rows
//! (not a table's one heading: Tablature's "Common")
static bool canPutLabelsAbove(const GridCells* cells)
{
    if (cells->placedPerRow != 1 || cells->column) {
        return false;
    }
    int labels = 0;
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        if (cell.colSpan == 1 && cell.rowSpan == 1 && cells->starts.contains(cell.col) && qobject_cast<QLabel*>(cell.item->widget())) {
            ++labels;
        }
    }
    return labels >= 2;
}

static bool isBlock(QLayoutItem* item);

//! A grid of group boxes side by side (Tuplets: "Properties" | "Brackets"), where every cell is a block
static bool isGridOfBlocks(const GridCells* cells)
{
    QHash<int, int> inRow;
    for (const GridCells::Cell& cell : std::as_const(cells->cells)) {
        if (cell.item->spacerItem() || cell.item->isEmpty()) {
            continue;
        }
        if (!isBlock(cell.item)) {
            return false;
        }
        ++inRow[cell.row];
    }
    for (const int n : std::as_const(inRow)) {
        if (n >= 2) {
            return true;
        }
    }
    return false;
}

//! Every cell of the grid one under the other, in the order of its rows and then its columns
static void placeAsColumn(QGridLayout* grid, GridCells* cells)
{
    if (cells->column) {
        return;
    }
    QList<GridCells::Cell> order = cells->cells;
    std::stable_sort(order.begin(), order.end(), [](const GridCells::Cell& a, const GridCells::Cell& b) {
        return a.row != b.row ? a.row < b.row : a.col < b.col;
    });
    while (grid->count() > 0) {
        grid->takeAt(0);
    }
    int row = 0;
    for (const GridCells::Cell& cell : std::as_const(order)) {
        if (QLayout* layout = cell.item->layout()) {
            grid->addLayout(layout, row++, 0);
        } else {
            grid->addItem(cell.item, row++, 0);
        }
    }
    grid->invalidate();
    cells->column = true;
    changed();
}

//! In a row still too wide, a label at its end (after it only spacers and reset buttons) under the rest of the row
static bool putEndLabelUnder(QBoxLayout* box)
{
    if (box->property(ROW_ITEMS).isValid()) {
        return false;
    }
    int at = -1;
    int widest = 0;
    for (int i = 1; i < box->count(); ++i) {
        QLayoutItem* item = box->itemAt(i);
        if (item->spacerItem() || item->isEmpty()) {
            continue;
        }
        auto* label = qobject_cast<QLabel*>(item->widget());
        if (label && !label->text().isEmpty() && label->sizeHint().width() > widest) {
            at = i;
            widest = label->sizeHint().width();
        } else if (!qobject_cast<QToolButton*>(item->widget())) {
            //! a field after it: the label is that field's
            at = -1;
            widest = 0;
        }
    }
    if (at <= 0) {
        return false;
    }

    auto* saved = new RowItems(box);
    while (box->count() > 0) {
        saved->items.append(box->takeAt(0));
    }
    auto* first = new QHBoxLayout();
    auto* second = new QHBoxLayout();
    for (QBoxLayout* part : { static_cast<QBoxLayout*>(first), static_cast<QBoxLayout*>(second) }) {
        part->setContentsMargins(0, 0, 0, 0);
        part->setSpacing(box->spacing());
    }
    for (int i = 0; i < saved->items.size(); ++i) {
        QBoxLayout* part = i == at ? second : first;
        if (QLayout* layout = saved->items.at(i)->layout()) {
            part->addLayout(layout);
        } else {
            part->addItem(saved->items.at(i));
        }
    }
    box->addLayout(first);
    box->addLayout(second);
    saved->first = first;
    saved->second = second;
    box->setProperty(ROW_ITEMS, QVariant::fromValue(static_cast<QObject*>(saved)));
    if (!box->property(ORIGINAL_DIRECTION).isValid()) {
        box->setProperty(ORIGINAL_DIRECTION, int(box->direction()));
    }
    box->setDirection(QBoxLayout::TopToBottom);
    changed();
    return true;
}

//! The spacers of a row or grid still too wide that keep a width of their own (a table's gaps: Tablature) made 0 wide
static void narrowSpacers(QLayout* layout)
{
    for (int i = 0; i < layout->count(); ++i) {
        QSpacerItem* spacer = layout->itemAt(i)->spacerItem();
        if (!spacer || spacer->minimumSize().width() <= 0 || s_spacers.contains(spacer)) {
            continue;
        }
        const QSizePolicy policy = spacer->sizePolicy();
        s_spacers.insert(spacer, { spacer->sizeHint(), policy.horizontalPolicy(), policy.verticalPolicy(), s_styleFit.page });
        spacer->changeSize(0, spacer->sizeHint().height(), QSizePolicy::Minimum, policy.verticalPolicy());
        changed();
    }
    layout->invalidate();
}

static QString withoutMnemonics(QString text)
{
    text.replace(QLatin1String("&&"), QString(QChar(0x1)));
    text.remove(QLatin1Char('&'));
    text.replace(QChar(0x1), QLatin1Char('&'));
    return text;
}

static int widestLine(const QString& text, const QFontMetrics& fm, bool mnemonics)
{
    int widest = 0;
    for (const QString& line : text.split(QLatin1Char('\n'))) {
        widest = std::max(widest, fm.horizontalAdvance(mnemonics ? withoutMnemonics(line) : line));
    }
    return widest;
}

//! The text in lines no wider than `limit`, broken between words; empty where a word is wider, or where it would take
//! more than MAX_LINES
static QString wrapped(const QString& text, const QFontMetrics& fm, int limit, bool mnemonics)
{
    auto width = [&fm, mnemonics](const QString& s) { return fm.horizontalAdvance(mnemonics ? withoutMnemonics(s) : s); };
    const QStringList words = text.split(QRegularExpression(QStringLiteral("\\s+")), Qt::SkipEmptyParts);
    QStringList lines;
    QString line;
    for (const QString& word : words) {
        if (width(word) > limit) {
            return {};
        }
        const QString longer = line.isEmpty() ? word : line + QLatin1Char(' ') + word;
        if (!line.isEmpty() && width(longer) > limit) {
            lines.append(line);
            line = word;
        } else {
            line = longer;
        }
    }
    if (!line.isEmpty()) {
        lines.append(line);
    }
    if (lines.isEmpty() || lines.size() > s_styleFit.maxLines) {
        return {};
    }
    return lines.join(QLatin1Char('\n'));
}

//! A check box's, a radio button's or a label's text in lines that fit `room`, from its own text (the one before this
//! broke it, or one the dialog set since); back in one line where it fits
static void fitText(QWidget* widget, int room)
{
    auto* button = qobject_cast<QAbstractButton*>(widget);
    auto* label = qobject_cast<QLabel*>(widget);
    if (label && (label->wordWrap() || label->textFormat() == Qt::RichText || Qt::mightBeRichText(label->text()))) {
        return;
    }
    const QString now = button ? button->text() : (label ? label->text() : QString());
    if (now.isEmpty()) {
        return;
    }
    const QString original = widget->property(ORIGINAL_TEXT).isValid() && widget->property(BROKEN_TEXT).toString() == now
                             ? widget->property(ORIGINAL_TEXT).toString() : now;
    const bool mnemonics = button || (label && label->buddy());
    const QFontMetrics fm = widget->fontMetrics();
    const int limit = room - (widget->sizeHint().width() - widestLine(now, fm, mnemonics));

    QString text = original;
    if (widestLine(original, fm, mnemonics) > limit) {
        const QString lines = wrapped(original, fm, limit, mnemonics);
        if (!lines.isEmpty()) {
            text = lines;
        }
    }
    if (text == now) {
        return;
    }
    widget->setProperty(ORIGINAL_TEXT, original);
    widget->setProperty(BROKEN_TEXT, text);
    if (button) {
        button->setText(text);
        //! as high as its lines: the app's style gives a check box one line's height (30 logical px on a touch
        //! screen, WebTouchTargets), and a third line was cut
        if (!widget->property(ORIGINAL_MIN_HEIGHT).isValid()) {
            widget->setProperty(ORIGINAL_MIN_HEIGHT, widget->minimumHeight());
        }
        const int lines = int(text.count(QLatin1Char('\n'))) + 1;
        widget->setMinimumHeight(std::max(widget->property(ORIGINAL_MIN_HEIGHT).toInt(), lines * fm.lineSpacing() + 6));
    } else {
        label->setText(text);
    }
    changed();
}

//! A combo box narrower (its current choice cut with an ellipsis; its list still as wide as its choices)
static void fitCombo(QComboBox* combo, int room)
{
    if (combo->minimumSizeHint().width() <= room || combo->minimumWidth() > 0) {
        return;
    }
    const int chars = std::max(4, (std::max(LEAST_FIELD, room) - 40) / std::max(1, combo->fontMetrics().averageCharWidth()));
    if (combo->property(ORIGINAL_ADJUST).isValid() && chars >= combo->minimumContentsLength()) {
        return;
    }
    if (!combo->property(ORIGINAL_ADJUST).isValid()) {
        combo->setProperty(ORIGINAL_ADJUST, int(combo->sizeAdjustPolicy()));
        combo->setProperty(ORIGINAL_CONTENTS, combo->minimumContentsLength());
    }
    combo->setMinimumContentsLength(chars);
    combo->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    changed();
}

//! A text field the form made at least so wide (Header & footer: 200 each, three side by side) narrower
static void fitField(QWidget* field, int room)
{
    const int least = field->minimumWidth();
    if (least <= room || least <= LEAST_FIELD) {
        return;
    }
    if (!field->property(ORIGINAL_MIN_WIDTH).isValid()) {
        field->setProperty(ORIGINAL_MIN_WIDTH, least);
    }
    field->setMinimumWidth(std::max(LEAST_FIELD, room));
    changed();
}

//! A row of these goes one above the other where too wide: group boxes, plain containers, columns and grids
static bool isBlock(QLayoutItem* item)
{
    if (item->isEmpty()) {
        return false;
    }
    if (QLayout* layout = item->layout()) {
        if (qobject_cast<QGridLayout*>(layout)) {
            return true;
        }
        auto* box = qobject_cast<QBoxLayout*>(layout);
        return box && (box->direction() == QBoxLayout::TopToBottom || box->direction() == QBoxLayout::BottomToTop) && box->count() > 1;
    }
    QWidget* widget = item->widget();
    return widget && (qobject_cast<QGroupBox*>(widget) || (widget->layout() && widget->metaObject() == &QWidget::staticMetaObject));
}

static void fitLayout(QLayout* layout, int room, FitStep step);

static void fitWidget(QWidget* widget, int room, FitStep step)
{
    if (widget->isHidden() || widget->isWindow()) {
        return;
    }
    if (auto* area = qobject_cast<QScrollArea*>(widget)) {
        QWidget* content = area->widget();
        if (content && content->layout() && area->widgetResizable()) {
            const int bar = area->style()->pixelMetric(QStyle::PM_ScrollBarExtent, nullptr, area);
            const QMargins m = content->contentsMargins();
            fitLayout(content->layout(), room - 2 * area->frameWidth() - bar - m.left() - m.right(), step);
        }
        return;
    }
    if (qobject_cast<QTextEdit*>(widget) || qobject_cast<QPlainTextEdit*>(widget) || qobject_cast<QLineEdit*>(widget)) {
        if (step == FitStep::Fields) {
            fitField(widget, room);
        }
        return;
    }
    if (qobject_cast<QAbstractScrollArea*>(widget)) {
        return;
    }
    if (auto* combo = qobject_cast<QComboBox*>(widget)) {
        if (step == FitStep::Fields) {
            fitCombo(combo, room);
        }
        return;
    }
    if (qobject_cast<QCheckBox*>(widget) || qobject_cast<QRadioButton*>(widget) || qobject_cast<QLabel*>(widget)) {
        if (step == FitStep::Texts) {
            fitText(widget, room);
        }
        return;
    }
    //! panes side by side in the page (Text styles: the list of styles and the style's fields): each one gets the room
    //! the others leave it, as wide as they are now
    if (auto* splitter = qobject_cast<QSplitter*>(widget)) {
        const bool across = splitter->orientation() == Qt::Horizontal;
        QList<QWidget*> panes;
        int taken = 0;
        for (int i = 0; i < splitter->count(); ++i) {
            QWidget* pane = splitter->widget(i);
            if (pane->isHidden()) {
                continue;
            }
            if (!panes.isEmpty()) {
                taken += splitter->handleWidth();
            }
            panes.append(pane);
            taken += std::max({ pane->width(), pane->minimumWidth(), pane->minimumSizeHint().width() });
        }
        for (QWidget* pane : std::as_const(panes)) {
            const int own = std::max({ pane->width(), pane->minimumWidth(), pane->minimumSizeHint().width() });
            fitWidget(pane, across ? room - (taken - own) : room, step);
        }
        return;
    }
    if (QLayout* layout = widget->layout()) {
        const QMargins m = widget->contentsMargins();
        fitLayout(layout, room - m.left() - m.right(), step);
    }
}

static void fitItem(QLayoutItem* item, int room, FitStep step)
{
    if (item->isEmpty()) {
        return;
    }
    if (QLayout* layout = item->layout()) {
        fitLayout(layout, room, step);
    } else if (QWidget* widget = item->widget()) {
        fitWidget(widget, room, step);
    }
}

//! Each cell gets the room the other columns leave it
static void fitGridCells(QGridLayout* grid, int inner, FitStep step)
{
    measureReady();
    const int cols = grid->columnCount();
    QList<int> colLeast(cols, 0);
    for (int i = 0; i < grid->count(); ++i) {
        int r = 0;
        int c = 0;
        int rs = 0;
        int cs = 0;
        grid->getItemPosition(i, &r, &c, &rs, &cs);
        if (cs == 1 && c < cols && !grid->itemAt(i)->isEmpty()) {
            colLeast[c] = std::max(colLeast.at(c), grid->itemAt(i)->minimumSize().width());
        }
    }
    const int spacing = std::max(0, grid->horizontalSpacing());
    QList<std::pair<QLayoutItem*, int> > rooms;
    for (int i = 0; i < grid->count(); ++i) {
        int r = 0;
        int c = 0;
        int rs = 0;
        int cs = 0;
        grid->getItemPosition(i, &r, &c, &rs, &cs);
        int others = 0;
        for (int k = 0; k < cols; ++k) {
            if ((k < c || k >= c + cs) && colLeast.at(k) > 0) {
                others += colLeast.at(k) + spacing;
            }
        }
        rooms.append({ grid->itemAt(i), inner - others });
    }
    for (const auto& item : std::as_const(rooms)) {
        fitItem(item.first, item.second, step);
    }
}

static void fitLayout(QLayout* layout, int room, FitStep step)
{
    measureReady();
    const QMargins m = layout->contentsMargins();
    const int inner = room - m.left() - m.right();

    if (auto* grid = qobject_cast<QGridLayout*>(layout)) {
        GridCells* cells = styleCellsOf(grid);
        if (step == FitStep::Structure && cells->starts.size() > 1) {
            int perRow = int(cells->starts.size());
            for (; perRow > 1; --perRow) {
                placeStyleCells(grid, cells, perRow, false);
                measureReady();
                if (grid->minimumSize().width() <= room) {
                    break;
                }
            }
            placeStyleCells(grid, cells, perRow, false);
        }
        if (step == FitStep::Structure && cells->starts.size() == 1 && grid->minimumSize().width() > room && isGridOfBlocks(cells)) {
            placeAsColumn(grid, cells);
            measureReady();
        }
        if (step == FitStep::LabelsAbove && !cells->labelsAbove && grid->minimumSize().width() > room && canPutLabelsAbove(cells)) {
            placeStyleCells(grid, cells, cells->placedPerRow, true);
        }
        if (step == FitStep::Fields && grid->minimumSize().width() > room) {
            narrowSpacers(grid);
        }
        fitGridCells(grid, inner, step);
        return;
    }

    auto* box = qobject_cast<QBoxLayout*>(layout);
    if (!box) {
        return;
    }
    bool across = box->direction() == QBoxLayout::LeftToRight || box->direction() == QBoxLayout::RightToLeft;
    if (step == FitStep::Structure && across && box->minimumSize().width() > room) {
        int blocks = 0;
        for (int i = 0; i < box->count(); ++i) {
            blocks += isBlock(box->itemAt(i)) ? 1 : 0;
        }
        if (blocks >= 2) {
            if (!box->property(ORIGINAL_DIRECTION).isValid()) {
                box->setProperty(ORIGINAL_DIRECTION, int(box->direction()));
            }
            box->setDirection(QBoxLayout::TopToBottom);
            changed();
            measureReady();
            across = false;
        }
    }
    if (step == FitStep::LabelsAbove && across && box->minimumSize().width() > room && putEndLabelUnder(box)) {
        measureReady();
        across = false;
    }
    if (step == FitStep::Fields && across && box->minimumSize().width() > room) {
        narrowSpacers(box);
        measureReady();
    }

    QList<int> least;
    int total = 0;
    int shown = 0;
    for (int i = 0; i < box->count(); ++i) {
        QLayoutItem* item = box->itemAt(i);
        const int w = item->isEmpty() ? 0 : item->minimumSize().width();
        least.append(w);
        total += w;
        shown += item->isEmpty() ? 0 : 1;
    }
    const int spacing = std::max(0, box->spacing());
    QList<std::pair<QLayoutItem*, int> > rooms;
    for (int i = 0; i < box->count(); ++i) {
        const int itemRoom = across ? inner - (total - least.at(i)) - spacing * std::max(0, shown - 1) : inner;
        rooms.append({ box->itemAt(i), itemRoom });
    }
    for (const auto& item : std::as_const(rooms)) {
        fitItem(item.first, item.second, step);
    }
}

//! Every change of fitLayout undone: the page as editstyle.ui made it
static void restorePage(QWidget* page)
{
    //! the rows split first: their two parts are deleted, so the layouts are listed again after
    for (QBoxLayout* box : page->findChildren<QBoxLayout*>()) {
        auto* saved = static_cast<RowItems*>(box->property(ROW_ITEMS).value<QObject*>());
        if (!saved) {
            continue;
        }
        while (box->count() > 0) {
            box->takeAt(0);
        }
        for (QLayout* part : { saved->first, saved->second }) {
            while (part->count() > 0) {
                part->takeAt(0);
            }
            delete part;
        }
        for (QLayoutItem* item : std::as_const(saved->items)) {
            if (QLayout* layout = item->layout()) {
                box->addLayout(layout);
            } else {
                box->addItem(item);
            }
        }
        box->setProperty(ROW_ITEMS, QVariant());
        delete saved;
    }
    for (QLayout* layout : page->findChildren<QLayout*>()) {
        for (int i = 0; i < layout->count(); ++i) {
            QSpacerItem* spacer = layout->itemAt(i)->spacerItem();
            if (spacer && s_spacers.contains(spacer)) {
                const SpacerSize size = s_spacers.take(spacer);
                spacer->changeSize(size.size.width(), size.size.height(), size.horizontal, size.vertical);
                layout->invalidate();
            }
        }
    }

    for (QWidget* widget : page->findChildren<QWidget*>()) {
        if (widget->property(ORIGINAL_MIN_HEIGHT).isValid()) {
            widget->setMinimumHeight(widget->property(ORIGINAL_MIN_HEIGHT).toInt());
            widget->setProperty(ORIGINAL_MIN_HEIGHT, QVariant());
        }
        if (widget->property(ORIGINAL_TEXT).isValid()) {
            const QString broken = widget->property(BROKEN_TEXT).toString();
            const QString original = widget->property(ORIGINAL_TEXT).toString();
            if (auto* button = qobject_cast<QAbstractButton*>(widget); button && button->text() == broken) {
                button->setText(original);
            } else if (auto* label = qobject_cast<QLabel*>(widget); label && label->text() == broken) {
                label->setText(original);
            }
            widget->setProperty(ORIGINAL_TEXT, QVariant());
            widget->setProperty(BROKEN_TEXT, QVariant());
        }
        if (widget->property(ORIGINAL_MIN_WIDTH).isValid()) {
            widget->setMinimumWidth(widget->property(ORIGINAL_MIN_WIDTH).toInt());
            widget->setProperty(ORIGINAL_MIN_WIDTH, QVariant());
        }
        if (auto* combo = qobject_cast<QComboBox*>(widget); combo && combo->property(ORIGINAL_ADJUST).isValid()) {
            combo->setMinimumContentsLength(combo->property(ORIGINAL_CONTENTS).toInt());
            combo->setSizeAdjustPolicy(QComboBox::SizeAdjustPolicy(combo->property(ORIGINAL_ADJUST).toInt()));
            combo->setProperty(ORIGINAL_ADJUST, QVariant());
            combo->setProperty(ORIGINAL_CONTENTS, QVariant());
        }
    }
    for (QLayout* layout : page->findChildren<QLayout*>()) {
        if (layout->property(ORIGINAL_DIRECTION).isValid()) {
            if (auto* box = qobject_cast<QBoxLayout*>(layout)) {
                box->setDirection(QBoxLayout::Direction(layout->property(ORIGINAL_DIRECTION).toInt()));
            }
            layout->setProperty(ORIGINAL_DIRECTION, QVariant());
        }
        if (auto* grid = qobject_cast<QGridLayout*>(layout)) {
            if (GridCells* cells = gridCellsOf(grid); cells && !cells->starts.isEmpty()) {
                placeStyleCells(grid, cells, int(cells->starts.size()), false);
            }
        }
    }
}

//! The width the Style dialog's page gets: the dialog's content, less the margins around the list and the page, and,
//! where the list is beside the page (not narrow), the list
static int stylePageRoom(QDialog* dialog, const PageList& p)
{
    QScrollArea* area = scrollAreaOf(dialog);
    QWidget* content = area ? area->widget() : nullptr;
    if (!content || !content->layout()) {
        return 0;
    }
    const int bar = area->style()->pixelMetric(QStyle::PM_ScrollBarExtent, nullptr, area);
    int room = dialog->width() - 2 * area->frameWidth() - bar;
    int index = -1;
    if (QLayout* holding = layoutHolding(content->layout(), p.splitter, &index)) {
        room -= holding->contentsMargins().left() + holding->contentsMargins().right() + widthAround(holding, content);
    }
    if (!dialog->property(LIST_ALONE).toBool()) {
        room -= std::clamp(p.list->sizeHint().width(), std::max(1, p.list->minimumWidth()), 256) + p.splitter->handleWidth();
    }
    const QMargins stack = p.stack->contentsMargins();
    return room - stack.left() - stack.right();
}

//! What is still wider than half the room (the log reads it, to tell why a page still moves sideways)
static QString widePartsOf(QWidget* page, int room)
{
    QStringList parts;
    for (QWidget* widget : page->findChildren<QWidget*>()) {
        if (parts.size() >= 8 || widget->isHidden() || widget->isWindow()) {
            continue;
        }
        if (auto* area = qobject_cast<QScrollArea*>(widget); area && area->widget()) {
            parts << QStringLiteral("%1 content %2").arg(area->objectName()).arg(area->widget()->minimumSizeHint().width());
            continue;
        }
        QWidget* parent = widget->parentWidget();
        if (widget->layout() || widget->metaObject() == &QWidget::staticMetaObject
            || (parent && (qobject_cast<QAbstractSpinBox*>(parent) || qobject_cast<QComboBox*>(parent) || qobject_cast<QAbstractScrollArea*>(parent)))) {
            continue;
        }
        const int width = std::max(widget->minimumSizeHint().width(), widget->minimumWidth());
        if (width > room / 2) {
            parts << QStringLiteral("%1 %2 %3").arg(QString::fromLatin1(widget->metaObject()->className()), widget->objectName()).arg(width);
        }
    }
    return parts.join(QStringLiteral("; "));
}

//! The Style dialog's page laid out for its room (on a touch screen, in a dialog larger than the page); again only when
//! the room changes
static void fitStylePage(QDialog* dialog)
{
    if (qstrcmp(dialog->metaObject()->className(), "mu::notation::EditStyle") != 0 || !scrollAreaOf(dialog)) {
        return;
    }
    const PageList p = pageListOf(dialog);
    QWidget* page = p ? p.stack->currentWidget() : nullptr;
    if (!page || !page->layout()) {
        return;
    }
    const int room = stylePageRoom(dialog, p);
    if (room <= 0 || page->property(FIT_ROOM).toInt() == room) {
        return;
    }

    s_styleFit.page = page;
    if (!page->property("webSpacersWatched").toBool()) {
        //! a spacer's address may be used again once its page is gone
        page->setProperty("webSpacersWatched", true);
        QObject::connect(page, &QObject::destroyed, [page]() {
            for (auto it = s_spacers.begin(); it != s_spacers.end();) {
                it = it.value().page == page ? s_spacers.erase(it) : std::next(it);
            }
        });
    }
    restorePage(page);
    refreshSizes(page);
    s_styleFit.dirty = false;
    const int before = page->minimumSizeHint().width();

    //! texts twice: the first time each one's room is measured with the others' texts in one line; the last time a text
    //! may take a fifth line, where nothing else is left to move
    const std::pair<FitStep, int> steps[] = {
        { FitStep::Structure, MAX_LINES }, { FitStep::Texts, MAX_LINES }, { FitStep::Texts, MAX_LINES },
        { FitStep::LabelsAbove, MAX_LINES }, { FitStep::Texts, MAX_LINES }, { FitStep::Texts, MAX_LINES },
        { FitStep::Fields, MAX_LINES }, { FitStep::Texts, MAX_LINES }, { FitStep::Texts, MAX_LINES + 1 },
    };
    for (const auto& [step, lines] : steps) {
        s_styleFit.maxLines = lines;
        fitLayout(page->layout(), room, step);
    }
    s_styleFit.maxLines = MAX_LINES;
    refreshSizes(page);
    s_styleFit.dirty = false;
    s_styleFit.page = nullptr;
    page->setProperty(FIT_ROOM, room);

    const int after = page->minimumSizeHint().width();
    LOGI() << "a style page laid out for " << room << " px: " << page->objectName().toStdString() << ", its least width "
           << before << " -> " << after << ", wide parts: " << widePartsOf(page, room).toStdString();
}

static void arrange(QDialog* dialog, int roomWidth, bool justShown)
{
    const bool first = !dialog->property(NARROW).isValid();
    const bool wasNarrow = dialog->property(NARROW).toBool();
    const bool narrow = roomWidth < NARROW_WIDTH;
    dialog->setProperty(NARROW, narrow);
    //! lote J: the Style dialog's list and page take turns also where its page beside the list would be as narrow as
    //! upright (the Android tablet on its side: 383 logical px), and a tall page hid the end of the list (lote G)
    const bool wasAlone = dialog->property(LIST_ALONE).toBool();
    const bool alone = narrow || (qstrcmp(dialog->metaObject()->className(), "mu::notation::EditStyle") == 0 && roomWidth < STYLE_ALONE_WIDTH);
    dialog->setProperty(LIST_ALONE, alone);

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
        p.list->setProperty("webDrillDown", alone);
        p.list->viewport()->update();

        //! the Style dialog's own button that hides and shows its list: the back arrow does that here
        QWidget* toggle = dialog->findChild<QWidget*>(QStringLiteral("buttonTogglePagelist"));
        if (alone) {
            if (toggle) {
                toggle->hide();
            }
            if (first || justShown || !wasAlone) {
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
    //! lote J: the Style dialog's page laid out for the room it gets now (a tablet turned, the list beside it or not)
    if (p) {
        applyStackMinimum(p.stack);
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
