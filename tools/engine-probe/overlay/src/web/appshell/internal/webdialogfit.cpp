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
#include <QEvent>
#include <QFrame>
#include <QGridLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLabel>
#include <QLayout>
#include <QPointer>
#include <QPushButton>
#include <QScreen>
#include <QScrollArea>
#include <QScrollBar>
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

void WebDialogFit::grabFinger(QAbstractScrollArea* area)
{
    if (!area || area->property(FINGER).toBool()) {
        return;
    }
    area->setProperty(FINGER, true);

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
        QObject::connect(scroller, &QScroller::stateChanged, area, [watch, last, position](QScroller::State state) {
            if (state == QScroller::Scrolling) {
                *last = position();
                watch->start();
            } else {
                watch->stop();
            }
        });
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

//! The buttons beside the dialog's OK and Cancel (Reset, Apply to all parts) on a row of their own above them, in
//! the narrow layout: the row gets two rows in it, side by side as before, or one above the other
static void arrangeButtonRow(QDialog* dialog, bool narrow)
{
    auto* buttons = dialog->findChild<QDialogButtonBox*>();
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
            besides = besides || row->itemAt(i)->widget();
        }
        if (!besides) {
            return;
        }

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
            (i < index ? left : right)->addItem(items.at(i));
            spacer = spacer || (i < index && items.at(i)->spacerItem());
        }
        if (!spacer) {
            left->addStretch();
        }
        row->addLayout(left);
        row->addLayout(right);
        row->setProperty(ROW_SPLIT, true);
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

//! The row with the dialog's OK and Cancel below its scroll area, always in sight, as the QML dialogs have them on a
//! touch screen (lotes B and C: New score, Preferences, Export)
static void pinButtonRow(QDialog* dialog)
{
    QScrollArea* area = scrollAreaOf(dialog);
    auto* buttons = dialog->findChild<QDialogButtonBox*>();
    QLayout* outer = dialog->layout();
    if (!area || !buttons || !outer || !area->widget() || !area->widget()->layout()) {
        return;
    }
    QLayout* top = area->widget()->layout();
    int index = -1;
    QBoxLayout* row = boxHolding(dialog, buttons, &index);

    //! the row as an item of the content's own layout (Style's last row, Page settings' last grid row), or the button
    //! box alone
    int at = -1;
    for (int i = 0; i < top->count(); ++i) {
        QLayoutItem* item = top->itemAt(i);
        if ((row && item->layout() == row) || item->widget() == buttons) {
            at = i;
            break;
        }
    }
    if (at < 0) {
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

    QLayoutItem* item = top->takeAt(at);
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
    arrangeButtonRow(dialog, narrow);
    if (dialog->objectName() == QLatin1String("PageSettings")) {
        arrangePageSettings(dialog, narrow);
    }

    if (first || narrow != wasNarrow) {
        LOGI() << "a dialog laid out for a touch screen: " << dialog->metaObject()->className() << ", narrow: " << narrow;
    }
    logLayoutSoon(dialog);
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
