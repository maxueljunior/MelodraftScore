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
#include "webtouchtargets.h"

#include <QAbstractButton>
#include <QAbstractItemView>
#include <QAbstractScrollArea>
#include <QAbstractSpinBox>
#include <QApplication>
#include <QCheckBox>
#include <QComboBox>
#include <QDialog>
#include <QFocusEvent>
#include <QFrame>
#include <QGroupBox>
#include <QGuiApplication>
#include <QHBoxLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLineEdit>
#include <QListView>
#include <QMouseEvent>
#include <QPainter>
#include <QPushButton>
#include <QQuickItem>
#include <QQuickView>
#include <QQuickWindow>
#include <QRadioButton>
#include <QScrollArea>
#include <QSlider>
#include <QStyle>
#include <QStyleOption>
#include <QStyledItemDelegate>
#include <QTabBar>
#include <QTimer>
#include <QToolButton>
#include <QWindow>

#include <algorithm>
#include <cmath>

#ifdef Q_OS_WASM
#include <emscripten.h>
#endif

#include "webdialogfit.h"

#include "log.h"

using namespace mu::appshell;

static const char STEPPER_NAME[] = "webTouchStepper";
static const char TOUCH_SIZED[] = "webTouchSized";
static const char TOUCH_LIST[] = "webTouchList";
static const int STEPPER_GAP = 4;

//! The rows of a list or tree in a widget dialog at least a finger's target high (lote D of docs/TABLET.md: about 36
//! CSS px in Style's list of pages, 30 in the Master palette's), and, where a tap on a row opens its page alone (the
//! narrow layout of WebDialogFit: the view's "webDrillDown"), an arrow at the row's end, as Preferences' rows have
//! there (lote C)
class WebTouchRowDelegate : public QStyledItemDelegate
{
public:
    using QStyledItemDelegate::QStyledItemDelegate;

    QSize sizeHint(const QStyleOptionViewItem& option, const QModelIndex& index) const override
    {
        QSize size = QStyledItemDelegate::sizeHint(option, index);
        size.setHeight(std::max(size.height(), WebTouchTargets::touchTarget()));

        //! lote G: a list of pages (WebDialogFit's "webFitRows") has its rows as wide as the list, never wider: the
        //! text of a longer name is cut with an ellipsis (the view's textElideMode), and the list doesn't move sideways
        //! (in a list view the rows are as wide as the view, or as the widest row, with its spacing on both sides)
        const auto* list = qobject_cast<const QListView*>(option.widget);
        if (list && list->property("webFitRows").toBool()) {
            const int room = list->viewport()->width() - 2 * list->spacing();
            if (room > 0) {
                size.setWidth(std::min(size.width(), room));
            }
        }
        return size;
    }

    void paint(QPainter* painter, const QStyleOptionViewItem& option, const QModelIndex& index) const override
    {
        QStyledItemDelegate::paint(painter, option, index);

        const QWidget* view = option.widget;
        if (!view || !view->property("webDrillDown").toBool() || (index.model() && index.model()->hasChildren(index))) {
            return;
        }
        QStyleOption arrow;
        arrow.initFrom(view);
        const int side = std::min(option.rect.height() / 2, 12);
        arrow.rect = QRect(option.rect.right() - side - 8, option.rect.center().y() - side / 2, side, side);
        if (option.state & QStyle::State_Selected) {
            arrow.palette.setColor(QPalette::ButtonText, option.palette.color(QPalette::HighlightedText));
        }
        view->style()->drawPrimitive(QStyle::PE_IndicatorArrowRight, &arrow, painter, view);
    }
};

//! A list, a tree or a plain scroll area inside a widget dialog: moved by a finger (Style's pages and their lists, the
//! Master palette's list); not a text field, nor a palette (its cells are dragged out of it)
static void touchList(QAbstractScrollArea* area)
{
    if (area->property(TOUCH_LIST).toBool()) {
        return;
    }
    auto* view = qobject_cast<QAbstractItemView*>(area);
    const bool plain = area->metaObject() == &QScrollArea::staticMetaObject;
    if (!view && !plain) {
        return;
    }
    if (!qobject_cast<QDialog*>(area->window())) {
        return;
    }
    area->setProperty(TOUCH_LIST, true);

    WebDialogFit::grabFinger(area);
    if (view) {
        //! a finger moves it by pixels, not by rows
        view->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
        view->setHorizontalScrollMode(QAbstractItemView::ScrollPerPixel);
        //! only in place of Qt's own delegate (QListWidget's and QTreeWidget's), not of a dialog's own
        QAbstractItemDelegate* own = view->itemDelegate();
        if (own && own->metaObject() == &QStyledItemDelegate::staticMetaObject) {
            view->setItemDelegate(new WebTouchRowDelegate(view));
        }
    }
}

void WebTouchTargets::touchLists(QWidget* window)
{
    if (!isTouchScreen()) {
        return;
    }
    //! also those polished before they were in the dialog (a page made without a parent, as the Master palette's
    //! key signature editor is, and added to the dialog's stack after)
    for (QAbstractScrollArea* area : window->findChildren<QAbstractScrollArea*>()) {
        touchList(area);
    }
}

bool WebTouchTargets::isTouchScreen()
{
    const QByteArray scale = qgetenv("QT_SCALE_FACTOR");
    return (!scale.isEmpty() && scale.toDouble() != 1.0) || qEnvironmentVariableIntValue("NOTAVIA_TOUCH_BAR") == 1;
}

int WebTouchTargets::touchTarget()
{
    if (!isTouchScreen()) {
        return 0;
    }
    const QByteArray scaleText = qgetenv("QT_SCALE_FACTOR");
    const double scale = scaleText.isEmpty() ? 1.0 : scaleText.toDouble();
    //! 44 CSS px, the criterion of item 4a, in the app's logical px (30 at the touch scale 1.5)
    return int(std::ceil(44.0 / (scale > 0 ? scale : 1.0)));
}

//! One of the two buttons beside a number field being edited by a finger: the app's own button and arrow (the
//! theme's ProxyStyle: the push button's panel, and the arrow the number fields' own arrows have)
class WebStepperButton : public QAbstractButton
{
public:
    WebStepperButton(QStyle::PrimitiveElement arrow, QWidget* parent)
        : QAbstractButton(parent), m_arrow(arrow)
    {
        //! the focus stays in the number field: a press here doesn't take it (and the stepper isn't closed)
        setFocusPolicy(Qt::NoFocus);
        //! held, it steps on, as the field's own arrows do
        setAutoRepeat(true);
        setAutoRepeatDelay(500);
        setAutoRepeatInterval(100);
        const int size = WebTouchTargets::touchTarget();
        setFixedSize(size, size);
    }

protected:
    void paintEvent(QPaintEvent*) override
    {
        QPainter painter(this);
        QStyleOptionButton option;
        option.initFrom(this);
        option.rect = rect();
        option.state |= isDown() ? QStyle::State_Sunken : QStyle::State_Raised;
        style()->drawPrimitive(QStyle::PE_PanelButtonCommand, &option, &painter, this);
        style()->drawPrimitive(m_arrow, &option, &painter, this);
    }

private:
    QStyle::PrimitiveElement m_arrow;
};

WebTouchTargets::WebTouchTargets(QObject* parent)
    : QObject(parent)
{
}

static bool isCheckOrRadio(const QObject* object)
{
    return qobject_cast<const QCheckBox*>(object) || qobject_cast<const QRadioButton*>(object);
}

static bool isTouchSized(const QObject* object)
{
    if (isCheckOrRadio(object) || qobject_cast<const QAbstractSpinBox*>(object)) {
        return true;
    }
    if (qobject_cast<const QPushButton*>(object)) {
        return true;
    }
    if (qobject_cast<const QToolButton*>(object)) {
        return !qobject_cast<const QTabBar*>(static_cast<const QWidget*>(object)->parentWidget());
    }
    return false;
}

static QRect indicatorRect(const QAbstractButton* button)
{
    QStyleOptionButton option;
    option.initFrom(button);
    option.text = button->text();
    option.icon = button->icon();
    option.iconSize = button->iconSize();
    const bool radio = qobject_cast<const QRadioButton*>(button);
    return button->style()->subElementRect(radio ? QStyle::SE_RadioButtonIndicator : QStyle::SE_CheckBoxIndicator, &option, button);
}

static QRect clickRect(const QAbstractButton* button)
{
    QStyleOptionButton option;
    option.initFrom(button);
    option.text = button->text();
    option.icon = button->icon();
    option.iconSize = button->iconSize();
    const bool radio = qobject_cast<const QRadioButton*>(button);
    return button->style()->subElementRect(radio ? QStyle::SE_RadioButtonClickRect : QStyle::SE_CheckBoxClickRect, &option, button);
}

//! A finger's press, move or release anywhere on a check box or radio button is one on its box: QCheckBox and
//! QRadioButton take a press only on their box and their text's own rectangle (hitButton), a strip 20 logical px
//! high in a widget made higher here
bool WebTouchTargets::remapPress(QWidget* button, QEvent* event)
{
    QMouseEvent* mouse = static_cast<QMouseEvent*>(event);
    const QPoint position = mouse->position().toPoint();
    if (!button->rect().contains(position)) {
        return false;
    }

    const QRect indicator = indicatorRect(static_cast<QAbstractButton*>(button));
    if (indicator.isEmpty() || indicator.contains(position)) {
        return false;
    }

    const QPointF target = indicator.center();
    QMouseEvent copy(mouse->type(), target, mouse->scenePosition() + (target - mouse->position()),
                     mouse->globalPosition() + (target - mouse->position()), mouse->button(), mouse->buttons(),
                     mouse->modifiers(), mouse->pointingDevice());
    copy.setTimestamp(mouse->timestamp());

    m_remapping = true;
    QCoreApplication::sendEvent(button, &copy);
    m_remapping = false;

    event->setAccepted(copy.isAccepted());
    return true;
}

//! Where the stepper goes: the widget that holds the number field and scrolls with it (the content of a scroll
//! area, as a dialog larger than the page has since item 7a2), or else its window
static QWidget* stepperHost(QWidget* field)
{
    QWidget* host = field->parentWidget();
    while (host && !host->isWindow()) {
        QWidget* parent = host->parentWidget();
        auto* area = parent ? qobject_cast<QAbstractScrollArea*>(parent->parentWidget()) : nullptr;
        if (area && area->viewport() == parent && !qobject_cast<QAbstractItemView*>(area)) {
            return host;
        }
        host = parent;
    }
    return host;
}

void WebTouchTargets::showStepper(QAbstractSpinBox* spinBox)
{
    if (spinBox->buttonSymbols() == QAbstractSpinBox::NoButtons || spinBox->isReadOnly()) {
        return;
    }

    QWidget* host = stepperHost(spinBox);
    if (!host) {
        return;
    }

    if (!m_stepper) {
        auto* stepper = new QFrame(host);
        stepper->setObjectName(QString::fromLatin1(STEPPER_NAME));
        stepper->setFocusPolicy(Qt::NoFocus);
        stepper->setAutoFillBackground(true);
        stepper->setFrameShape(QFrame::NoFrame);
        auto* layout = new QHBoxLayout(stepper);
        layout->setContentsMargins(2, 2, 2, 2);
        layout->setSpacing(2);

        auto* down = new WebStepperButton(QStyle::PE_IndicatorSpinDown, stepper);
        down->setObjectName(QString::fromLatin1("webTouchStepperDown"));
        auto* up = new WebStepperButton(QStyle::PE_IndicatorSpinUp, stepper);
        up->setObjectName(QString::fromLatin1("webTouchStepperUp"));
        layout->addWidget(down);
        layout->addWidget(up);

        QObject::connect(down, &QAbstractButton::clicked, this, [this]() {
            if (m_spinBox) {
                m_spinBox->stepDown();
            }
        });
        QObject::connect(up, &QAbstractButton::clicked, this, [this]() {
            if (m_spinBox) {
                m_spinBox->stepUp();
            }
        });
        m_stepper = stepper;
    } else if (m_stepper->parentWidget() != host) {
        m_stepper->setParent(host);
    }

    if (m_spinBox == spinBox && m_stepper->isVisible()) {
        placeStepper();
        return;
    }

    m_spinBox = spinBox;
    m_stepper->adjustSize();
    placeStepper();
    m_stepper->show();
    m_stepper->raise();
    LOGI() << "a number field edited by a finger: the stepper beside it";
}

void WebTouchTargets::hideStepper()
{
    if (m_stepper) {
        m_stepper->hide();
    }
    m_spinBox = nullptr;
}

//! Beside the field, at its right where there is room in what is shown of the host, or at its left, or else under or
//! over it: it may cover what is there while the field is being edited
void WebTouchTargets::placeStepper()
{
    if (!m_stepper || !m_spinBox) {
        return;
    }

    QWidget* host = m_stepper->parentWidget();
    QRect shown = host->visibleRegion().boundingRect();
    if (shown.isEmpty()) {
        shown = host->rect();
    }

    const QRect field(m_spinBox->mapTo(host, QPoint(0, 0)), m_spinBox->size());
    const QSize size = m_stepper->size();
    const int middle = field.center().y() - size.height() / 2;

    QPoint place;
    if (field.right() + 1 + STEPPER_GAP + size.width() <= shown.right() + 1) {
        place = QPoint(field.right() + 1 + STEPPER_GAP, middle);
    } else if (field.left() - STEPPER_GAP - size.width() >= shown.left()) {
        place = QPoint(field.left() - STEPPER_GAP - size.width(), middle);
    } else if (field.bottom() + 1 + STEPPER_GAP + size.height() <= shown.bottom() + 1) {
        place = QPoint(field.right() + 1 - size.width(), field.bottom() + 1 + STEPPER_GAP);
    } else {
        place = QPoint(field.right() + 1 - size.width(), field.top() - STEPPER_GAP - size.height());
    }

    place.setX(std::clamp(place.x(), shown.left(), std::max(shown.left(), shown.right() + 1 - size.width())));
    place.setY(std::clamp(place.y(), shown.top(), std::max(shown.top(), shown.bottom() + 1 - size.height())));
    m_stepper->move(place);
}

//! The number field a press or the focus is on: the field itself, or the line edit inside it
static QAbstractSpinBox* spinBoxOf(QObject* object)
{
    if (auto* spinBox = qobject_cast<QAbstractSpinBox*>(object)) {
        return spinBox;
    }
    if (qobject_cast<QLineEdit*>(object)) {
        return qobject_cast<QAbstractSpinBox*>(static_cast<QWidget*>(object)->parentWidget());
    }
    return nullptr;
}

bool WebTouchTargets::eventFilter(QObject* watched, QEvent* event)
{
    switch (event->type()) {
    case QEvent::Polish:
        //! a check box or radio button, a button (OK, Cancel, Reset, a tool button: 28 logical px high, 42 CSS px)
        //! and a number field (26 high, 39 CSS px) at least a finger's target high, before its window is laid out;
        //! not the scroll arrows of a tab bar, which it places itself
        if (isTouchSized(watched) && !watched->property(TOUCH_SIZED).toBool()) {
            QWidget* button = static_cast<QWidget*>(watched);
            const int size = touchTarget();
            button->setProperty(TOUCH_SIZED, true);
            if (button->maximumHeight() < size) {
                button->setMaximumHeight(size);
            }
            if (button->minimumHeight() < size) {
                button->setMinimumHeight(size);
            }
        }
        //! lote D: a list, a tree or a scroll area of a widget dialog moved by a finger, its rows a finger high
        if (auto* area = qobject_cast<QAbstractScrollArea*>(watched)) {
            touchList(area);
        }
        break;

    case QEvent::MouseButtonPress:
        //! a finger on a number field: once it has the focus, the stepper beside it (also for the field that had the
        //! focus already, as the first one of a dialog does; a dialog's first focus alone shows nothing)
        if (QAbstractSpinBox* spinBox = spinBoxOf(watched)) {
            QPointer<QAbstractSpinBox> field(spinBox);
            QTimer::singleShot(0, this, [this, field]() {
                if (field && field->hasFocus()) {
                    showStepper(field);
                }
            });
            break;
        }
        if (!m_remapping && isCheckOrRadio(watched)) {
            return remapPress(static_cast<QWidget*>(watched), event);
        }
        break;

    case QEvent::MouseButtonRelease:
    case QEvent::MouseButtonDblClick:
    case QEvent::MouseMove:
        if (!m_remapping && isCheckOrRadio(watched)) {
            return remapPress(static_cast<QWidget*>(watched), event);
        }
        break;

    case QEvent::FocusIn:
        //! reached by the keyboard's Tab: the field is being edited too
        if (auto* spinBox = qobject_cast<QAbstractSpinBox*>(watched)) {
            const Qt::FocusReason reason = static_cast<QFocusEvent*>(event)->reason();
            if (reason == Qt::TabFocusReason || reason == Qt::BacktabFocusReason) {
                showStepper(spinBox);
            }
        }
        break;

    case QEvent::FocusOut:
    case QEvent::Hide:
        if (watched == m_spinBox) {
            hideStepper();
        }
        break;

    case QEvent::Move:
    case QEvent::Resize:
        if (watched == m_spinBox) {
            placeStepper();
        }
        break;

    default:
        break;
    }

    return false;
}

// ---------------------------------------------------------------------------------------------------------------
// The page's checks: every target of the shown windows

static QJsonArray rectJson(const QRectF& r)
{
    auto round1 = [](qreal v) { return std::round(v * 10.0) / 10.0; };
    return QJsonArray { round1(r.x()), round1(r.y()), round1(r.width()), round1(r.height()) };
}

static QString qmlTypeName(const QObject* object)
{
    const QString name = QString::fromLatin1(object->metaObject()->className());
    int at = name.indexOf(QLatin1String("_QMLTYPE_"));
    if (at < 0) {
        at = name.indexOf(QLatin1String("_QML_"));
    }
    return at > 0 ? name.left(at) : QString();
}

//! The QML type an item belongs to: its own, or the nearest of its parents' (a MouseArea inside a CheckBox)
static QString nearestQmlType(const QQuickItem* item)
{
    for (const QQuickItem* it = item; it; it = it->parentItem()) {
        const QString name = qmlTypeName(it);
        if (!name.isEmpty()) {
            return name;
        }
    }
    return QString();
}

static QString textOf(const QObject* object)
{
    for (const char* name : { "text", "displayText", "title" }) {
        const QVariant value = object->property(name);
        if (value.typeId() == QMetaType::QString && !value.toString().isEmpty()) {
            return value.toString();
        }
    }
    return QString();
}

static QString labelOf(const QQuickItem* item)
{
    int level = 0;
    for (const QQuickItem* it = item; it && level < 4; it = it->parentItem(), ++level) {
        const QString text = textOf(it);
        if (!text.isEmpty()) {
            return text;
        }
    }
    return QString();
}

//! Whether the item, or the control it belongs to (a MouseArea inside a CheckBox), is checked; undefined if none is
static QJsonValue checkedOf(const QQuickItem* item)
{
    int level = 0;
    for (const QQuickItem* it = item; it && level < 4; it = it->parentItem(), ++level) {
        const QVariant value = it->property("checked");
        if (value.typeId() == QMetaType::Bool) {
            return value.toBool();
        }
    }
    return QJsonValue(QJsonValue::Undefined);
}

//! How far a finger is taken by the item, from its middle up, down, left and right (its contains(), which counts a
//! mask and a MouseArea's margins), in scene px
static QRectF hitExtent(const QQuickItem* item)
{
    const QPointF middle = item->mapToScene(QPointF(item->width() / 2, item->height() / 2));
    auto takes = [item](const QPointF& scene) { return item->contains(item->mapFromScene(scene)); };
    if (!takes(middle)) {
        return QRectF();
    }
    const qreal step = 0.5;
    const qreal far = 400;
    qreal up = 0;
    qreal down = 0;
    qreal left = 0;
    qreal right = 0;
    while (up < far && takes(middle - QPointF(0, up + step))) {
        up += step;
    }
    while (down < far && takes(middle + QPointF(0, down + step))) {
        down += step;
    }
    while (left < far && takes(middle - QPointF(left + step, 0))) {
        left += step;
    }
    while (right < far && takes(middle + QPointF(right + step, 0))) {
        right += step;
    }
    return QRectF(middle.x() - left, middle.y() - up, left + right + step, up + down + step);
}

static bool isContainerClass(const QString& className)
{
    static const QStringList containers {
        QStringLiteral("QQuickFlickable"), QStringLiteral("QQuickListView"), QStringLiteral("QQuickGridView"),
        QStringLiteral("QQuickPathView"), QStringLiteral("QQuickTableView"), QStringLiteral("QQuickOverlay"),
        QStringLiteral("QQuickPopupItem"), QStringLiteral("QQuickRootItem"), QStringLiteral("QQuickScrollView"),
    };
    for (const QString& container : containers) {
        if (className.startsWith(container)) {
            return true;
        }
    }
    return false;
}

static void walkQuick(const QQuickItem* item, const QRectF& clip, const QPointF& origin, bool labels, QJsonArray& out)
{
    if (!item->isVisible() || item->opacity() <= 0) {
        return;
    }

    const QRectF scene = item->mapRectToScene(QRectF(0, 0, item->width(), item->height()));
    QRectF childClip = clip;
    if (item->clip()) {
        childClip = clip.intersected(scene);
        if (childClip.isEmpty()) {
            return;
        }
    }

    const QString className = QString::fromLatin1(item->metaObject()->className());
    const bool interactive = item->isEnabled()
                             && ((item->acceptedMouseButtons() & Qt::LeftButton) || item->acceptTouchEvents())
                             && !isContainerClass(className)
                             && !(item->width() > 400 && item->height() > 200);
    if (interactive && scene.intersects(clip)) {
        const QRectF hit = hitExtent(item);
        if (!hit.isEmpty()) {
            QJsonObject entry;
            entry["kind"] = QStringLiteral("quick");
            entry["class"] = className;
            entry["type"] = nearestQmlType(item);
            entry["name"] = item->objectName();
            entry["label"] = labelOf(item);
            const QJsonValue checked = checkedOf(item);
            if (!checked.isUndefined()) {
                entry["checked"] = checked;
            }
            entry["rect"] = rectJson(scene.translated(origin));
            entry["hit"] = rectJson(hit.translated(origin));
            entry["shown"] = rectJson(hit.intersected(clip).translated(origin));
            out.append(entry);
        }
    } else if (labels && className.startsWith(QLatin1String("QQuickText")) && !className.startsWith(QLatin1String("QQuickTextInput"))
               && !className.startsWith(QLatin1String("QQuickTextEdit"))) {
        const QString text = textOf(item);
        const QRectF shown = scene.intersected(clip);
        if (!text.isEmpty() && !shown.isEmpty()) {
            QJsonObject entry;
            entry["kind"] = QStringLiteral("text");
            entry["type"] = nearestQmlType(item);
            entry["label"] = text;
            entry["rect"] = rectJson(scene.translated(origin));
            entry["shown"] = rectJson(shown.translated(origin));
            out.append(entry);
        }
    }

    for (const QQuickItem* child : item->childItems()) {
        walkQuick(child, childClip, origin, labels, out);
    }
}

static void addWidget(const QString& kind, const QWidget* widget, const QRect& local, const QString& label, QJsonArray& out,
                      const QRect& hitLocal = QRect())
{
    const QRect shown = widget->visibleRegion().boundingRect();
    if (shown.isEmpty()) {
        return;
    }
    const QPoint global = widget->mapToGlobal(QPoint(0, 0));
    const QRect hit = hitLocal.isNull() ? local : hitLocal;
    QJsonObject entry;
    entry["kind"] = kind;
    entry["class"] = QString::fromLatin1(widget->metaObject()->className());
    entry["name"] = widget->objectName();
    entry["label"] = label;
    if (auto* button = qobject_cast<const QAbstractButton*>(widget); button && button->isCheckable()) {
        entry["checked"] = button->isChecked();
    }
    entry["rect"] = rectJson(QRectF(local.translated(global)));
    entry["hit"] = rectJson(QRectF(hit.translated(global)));
    entry["shown"] = rectJson(QRectF(hit.intersected(shown).translated(global)));
    out.append(entry);
}

static void walkWidgets(const QWidget* window, bool touch, QJsonArray& out)
{
    const QList<QWidget*> widgets = window->findChildren<QWidget*>();
    for (const QWidget* widget : widgets) {
        if (!widget->isVisible()) {
            continue;
        }
        if (auto* button = qobject_cast<const QAbstractButton*>(widget); button && isCheckOrRadio(widget)) {
            const QString kind = qobject_cast<const QRadioButton*>(widget) ? QStringLiteral("radio") : QStringLiteral("checkbox");
            //! on a touch screen the whole button takes a finger (remapPress)
            addWidget(kind, widget, indicatorRect(button), button->text(), out, touch ? widget->rect() : clickRect(button));
        } else if (auto* spinBox = qobject_cast<const QAbstractSpinBox*>(widget)) {
            QStyleOptionSpinBox option;
            option.initFrom(spinBox);
            option.rect = spinBox->rect();
            option.buttonSymbols = spinBox->buttonSymbols();
            option.frame = spinBox->hasFrame();
            option.subControls = QStyle::SC_SpinBoxFrame | QStyle::SC_SpinBoxEditField | QStyle::SC_SpinBoxUp | QStyle::SC_SpinBoxDown;
            const QRect up = spinBox->style()->subControlRect(QStyle::CC_SpinBox, &option, QStyle::SC_SpinBoxUp, spinBox);
            const QRect down = spinBox->style()->subControlRect(QStyle::CC_SpinBox, &option, QStyle::SC_SpinBoxDown, spinBox);
            addWidget(QStringLiteral("spinbox"), widget, widget->rect(), spinBox->text(), out);
            if (!up.isEmpty()) {
                addWidget(QStringLiteral("spin-up"), widget, up, spinBox->text(), out);
            }
            if (!down.isEmpty()) {
                addWidget(QStringLiteral("spin-down"), widget, down, spinBox->text(), out);
            }
        } else if (auto* groupBox = qobject_cast<const QGroupBox*>(widget); groupBox && groupBox->isCheckable()) {
            QStyleOptionGroupBox option;
            option.initFrom(groupBox);
            option.rect = groupBox->rect();
            option.text = groupBox->title();
            option.textAlignment = groupBox->alignment();
            option.subControls = QStyle::SC_GroupBoxFrame | QStyle::SC_GroupBoxCheckBox | QStyle::SC_GroupBoxLabel;
            const QRect box = groupBox->style()->subControlRect(QStyle::CC_GroupBox, &option, QStyle::SC_GroupBoxCheckBox, groupBox);
            const QRect label = groupBox->style()->subControlRect(QStyle::CC_GroupBox, &option, QStyle::SC_GroupBoxLabel, groupBox);
            addWidget(QStringLiteral("groupbox-check"), widget, box, groupBox->title(), out, box.united(label));
        } else if (auto* tabs = qobject_cast<const QTabBar*>(widget)) {
            for (int i = 0; i < tabs->count(); ++i) {
                addWidget(QStringLiteral("tab"), widget, tabs->tabRect(i), tabs->tabText(i), out);
            }
        } else if (auto* view = qobject_cast<const QAbstractItemView*>(widget)) {
            if (view->model() && view->model()->rowCount(view->rootIndex()) > 0) {
                const QModelIndex first = view->model()->index(0, 0, view->rootIndex());
                const QRect row = view->visualRect(first);
                if (!row.isEmpty()) {
                    //! the first row, in the view's viewport
                    const QRect inView(view->viewport()->mapTo(view, row.topLeft()), row.size());
                    addWidget(QStringLiteral("list-row"), widget, inView, first.data().toString(), out);
                }
            }
        } else if (qobject_cast<const QAbstractButton*>(widget)) {
            addWidget(QStringLiteral("button"), widget, widget->rect(), static_cast<const QAbstractButton*>(widget)->text(), out);
        } else if (qobject_cast<const QComboBox*>(widget)) {
            addWidget(QStringLiteral("combo"), widget, widget->rect(), static_cast<const QComboBox*>(widget)->currentText(), out);
        } else if (qobject_cast<const QSlider*>(widget)) {
            addWidget(QStringLiteral("slider"), widget, widget->rect(), QString(), out);
        } else if (auto* edit = qobject_cast<const QLineEdit*>(widget); edit && !qobject_cast<const QAbstractSpinBox*>(widget->parentWidget())
                                                                             && !qobject_cast<const QComboBox*>(widget->parentWidget())) {
            addWidget(QStringLiteral("field"), widget, widget->rect(), edit->text(), out);
        }
    }
}

void WebTouchTargets::dump(bool labels)
{
    const bool touch = isTouchScreen();
    QJsonArray windows;

    for (QWindow* window : QGuiApplication::topLevelWindows()) {
        if (!window->isVisible()) {
            continue;
        }
        QJsonObject entry;
        entry["title"] = window->title();
        entry["class"] = QString::fromLatin1(window->metaObject()->className());
        entry["name"] = window->objectName();
        entry["geometry"] = rectJson(QRectF(window->geometry()));
        QJsonArray items;

        if (auto* quick = qobject_cast<QQuickWindow*>(window)) {
            //! the main window (not a QQuickView: the dialogs and popups are) only when the texts are asked for
            const bool main = !qobject_cast<QQuickView*>(window);
            entry["main"] = main;
            if (!main || labels) {
                const QRectF clip(0, 0, window->width(), window->height());
                walkQuick(quick->contentItem(), clip, QPointF(window->geometry().topLeft()), labels, items);
            }
        } else {
            for (QWidget* widget : QApplication::topLevelWidgets()) {
                if (widget->windowHandle() == window && widget->isVisible()) {
                    entry["widget"] = QString::fromLatin1(widget->metaObject()->className());
                    walkWidgets(widget, touch, items);
                }
            }
        }

        entry["items"] = items;
        windows.append(entry);
    }

    QJsonObject result;
    result["touch"] = touch;
    result["target"] = touchTarget();
    result["windows"] = windows;
    LOGI() << "parity targets: " << QJsonDocument(result).toJson(QJsonDocument::Compact).toStdString();
}

#ifdef Q_OS_WASM
//! parity overlay (item 7a4): the page's checks ask for the targets of the shown windows (keys/targets-check.mjs)
//! lote D of docs/TABLET.md: with 2, where the parts of the widget dialogs laid out for a touch screen are instead
//! (WebDialogFit::logLayouts, keys/widget-dialogs-check.mjs)
extern "C" EMSCRIPTEN_KEEPALIVE void parityDumpTargets(int labels)
{
    if (labels == 2) {
        WebDialogFit::logLayouts();
        return;
    }
    //! lote G: 3 and 4, the finger trace on and off, 5 and 6 two probes (WebDialogFit::traceFingers)
    if (labels >= 3 && labels <= 6) {
        WebDialogFit::traceFingers(labels);
        return;
    }
    WebTouchTargets::dump(labels != 0);
}
#endif
