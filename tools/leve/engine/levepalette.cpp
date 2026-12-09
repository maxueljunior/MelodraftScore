/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10g: the palettes (see levepalette.h). MuseScore's palettecreator.cpp and EngravingItemPreviewPainter are
 * compiled here as they are, with levepalette.h's classes in place of the palette module's: the guard of the module's
 * palettecreator.h is defined before, so its own header (which needs Qt) adds nothing. In the engine's part "edit"
 * (split-engine.mjs).
 */
#include "levepalette.h"

#include <sstream>

#include "draw/fontmetrics.h"
#include "draw/painter.h"
#include "draw/types/font.h"
#include "engraving/dom/bracket.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/textbase.h"
#include "engraving/rendering/single/singlerenderer.h"
#include "translation.h"
#include "log.h"

#define MU_PALETTE_PALETTECREATOR_H
#include "palette/internal/palettecreator.cpp"
#include "notationscene/utilities/engravingitempreviewpainter.cpp"

using namespace mu::palette;
using namespace mu::engraving;

namespace {
//! Palette::appendActionIcon's UiActionsRegister: the icon and the name of each action, by its code
struct PaletteAction {
    char16_t icon = 0;
    muse::String name;
};
std::map<std::string, PaletteAction> s_actions;
PaletteTreePtr s_tree;
PaletteTreePtr s_masterTree;

//! palettecell.cpp's needsStaff
bool needsStaff(const ElementPtr& e)
{
    if (!e) {
        return false;
    }
    switch (e->type()) {
    case ElementType::CHORD:
    case ElementType::BAR_LINE:
    case ElementType::CLEF:
    case ElementType::KEYSIG:
    case ElementType::TIMESIG:
    case ElementType::REST:
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return true;
    default:
        return false;
    }
}

void readActions(const std::string& actions)
{
    s_actions.clear();
    std::istringstream in(actions);
    std::string line;
    while (std::getline(in, line)) {
        const size_t first = line.find('\t');
        const size_t second = first == std::string::npos ? std::string::npos : line.find('\t', first + 1);
        if (second == std::string::npos) {
            continue;
        }
        PaletteAction action;
        action.icon = static_cast<char16_t>(std::strtoul(line.substr(first + 1, second - first - 1).c_str(), nullptr, 16));
        action.name = muse::String::fromUtf8(line.substr(second + 1).c_str());
        s_actions[line.substr(0, first)] = action;
    }
}
}

PaletteCell::PaletteCell(ElementPtr e, const muse::String& name_, double mag_, const QPointF& offset, const muse::String& tag_)
    : element(e), name(name_), mag(mag_), xoffset(offset.x()), yoffset(offset.y()), tag(tag_)
{
    drawStaff = needsStaff(element);
}

void PaletteCell::setElementTranslated(bool translate)
{
    if (translate && element) {
        untranslatedElement = element;
        element.reset(untranslatedElement->clone());
        //! retranslate
        if (element->isTextBase()) {
            TextBase* target = toTextBase(element.get());
            const TextBase* orig = toTextBase(untranslatedElement.get());
            target->setXmlText(muse::mtrc("palette", orig->xmlText()));
        }
    } else {
        untranslatedElement.reset();
    }
}

const char* PaletteCell::translationContext() const
{
    // Keep in sync with PaletteCreator and all element types
    const ElementType type = element ? element->type() : ElementType::INVALID;
    switch (type) {
    case ElementType::ACTION_ICON:
        return "action";
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::CHORDLINE:
    case ElementType::GLISSANDO:
    case ElementType::HARMONY:
    case ElementType::JUMP:
    case ElementType::KEYSIG:
    case ElementType::MARKER:
        return "engraving";
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return "engraving/bagpipeembellishment";
    case ElementType::CLEF:
        return "engraving/cleftype";
    case ElementType::DYNAMIC:
        return "engraving/dynamictype";
    case ElementType::HAIRPIN:
        return "engraving/hairpintype";
    case ElementType::LAYOUT_BREAK:
        return "engraving/layoutbreaktype";
    case ElementType::NOTEHEAD:
        return "engraving/noteheadgroup";
    case ElementType::OTTAVA:
        return "engraving/ottavatype";
    case ElementType::SPACER:
        return "engraving/spacertype";
    case ElementType::ACCIDENTAL:
    case ElementType::ARTICULATION:
    case ElementType::BAR_LINE:
    case ElementType::BREATH:
    case ElementType::FERMATA:
    case ElementType::MEASURE_REPEAT:
    case ElementType::ORNAMENT:
    case ElementType::SYMBOL:
        return "engraving/sym";
    case ElementType::PLAYTECH_ANNOTATION:
        return "engraving/playtechtype";
    case ElementType::TIMESIG:
        return "engraving/timesig";
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
        return "engraving/tremolotype";
    case ElementType::TRILL:
        return "engraving/trilltype";
    case ElementType::TRIPLET_FEEL:
        return "engraving/tripletfeel";
    case ElementType::VIBRATO:
        return "engraving/vibratotype";
    default:
        break;
    }
    return "palette";
}

muse::String PaletteCell::translatedName() const
{
    const muse::String trName = muse::mtrc(translationContext(), name);
    if (element && element->isTextBase() && name.contains(u"%1")) {
        return trName.arg(toTextBase(element.get())->plainText());
    }
    return trName;
}

PaletteCellPtr Palette::appendElement(ElementPtr element, const muse::String& name, qreal mag, const QPointF& offset, const muse::String& tag)
{
    if (element) {
        // layout may be important for comparing cells, e.g. filtering "More" popup content
        rendering::single::SingleRenderer().layoutItem(element.get());
    }

    PaletteCellPtr cell = std::make_shared<PaletteCell>(element, name, mag, offset, tag);

    //! cellHandlerByPaletteType
    if (m_type == Type::Bracket && cell->element && cell->element->isBracket()) {
        Bracket* bracket = toBracket(cell->element.get());
        if (bracket->bracketType() == BracketType::BRACE) {
            bracket->setStaffSpan(0, 1);
            cell->mag = 1.2;
        }
    }

    m_cells.emplace_back(cell);
    return cell;
}

PaletteCellPtr Palette::appendActionIcon(ActionIconType type, const char* code, double mag)
{
    const auto found = s_actions.find(code);
    const PaletteAction action = found != s_actions.end() ? found->second : PaletteAction();
    auto icon = std::make_shared<ActionIcon>(gpaletteScore->dummy());
    icon->setActionType(type);
    icon->setAction(code, action.icon);

    PaletteCellPtr cell = appendElement(icon, action.name, mag);
    cell->action = code;
    return cell;
}

const PaletteTree& leve::paletteTree(const std::string* actions)
{
    if (actions) {
        readActions(*actions);
    }
    if (!s_tree || actions) {
        //! (in the app's language, the texts the page gave: also when "palette-apply" done again builds it first)
        const bool was = leve::statusScope(true);
        s_tree = PaletteCreator().newDefaultPaletteTree();
        s_masterTree.reset();
        leve::statusScope(was);
    }
    return *s_tree;
}

const PaletteTree& leve::masterPaletteTree()
{
    paletteTree();
    if (!s_masterTree) {
        const bool was = leve::statusScope(true);
        s_masterTree = PaletteCreator().newMasterPaletteTree();
        leve::statusScope(was);
    }
    return *s_masterTree;
}

const PaletteCell* leve::paletteCell(size_t palette, size_t cell, bool master)
{
    const PaletteTree& tree = master ? masterPaletteTree() : paletteTree();
    if (palette >= tree.palettes.size() || cell >= tree.palettes[palette]->cells().size()) {
        return nullptr;
    }
    return tree.palettes[palette]->cells()[cell].get();
}

//! PaletteCellIconEngine::paintCell, with PaletteConfiguration's paletteSpatium (1.764 mm at 96 DPI) and the palette's
//! scaling 1 (Preferences' default). An ActionIcon is drawn in the icons' font as the desktop's (UiConfiguration::
//! iconsFontFamily, "MusescoreIcon": here the engraving's configuration has none, as the score shows no icons), and its
//! text where QPainter::drawText puts it in its box (the page draws a text at a point).
void leve::paintPaletteCell(muse::draw::Painter& painter, const PaletteCell& cell, double paletteMag, const muse::RectF& rect,
                            const Color& color)
{
    EngravingItem* element = cell.element.get();
    if (!element) {
        return;
    }
    static constexpr double DPI_DISPLAY = 96.0;
    static constexpr double DPMM_DISPLAY = DPI_DISPLAY / 25.4;
    static constexpr double PALETTE_SPATIUM = 1.764 * DPMM_DISPLAY;

    mu::notation::EngravingItemPreviewPainter::PaintParams params;
    params.painter = &painter;
    params.color = color;
    params.mag = paletteMag * cell.mag;
    params.xoffset = cell.xoffset;
    params.yoffset = cell.yoffset;
    params.rect = rect;
    params.spatium = PALETTE_SPATIUM * params.mag;
    params.numStaffLines = cell.drawStaff ? 5 : 0;

    if (!element->isActionIcon()) {
        mu::notation::EngravingItemPreviewPainter::paintPreview(std::make_shared<rendering::single::SingleRenderer>(), element, params);
        return;
    }

    //! paintPreview of the ActionIcon (no staff): TLayout::layoutActionIcon and TDraw::draw(ActionIcon)
    const ActionIcon* icon = toActionIcon(element);
    muse::draw::Font font(u"MusescoreIcon", muse::draw::Font::Type::Icon);
    font.setPointSizeF(UI_ICONS_DEFAULT_FONT_SIZE);
    const muse::draw::FontMetrics metrics(font);
    const muse::String text = muse::String(muse::Char(icon->icon()));
    const RectF bbox = metrics.boundingRect(muse::Char(icon->icon()));
    painter.save();
    painter.setPen(params.color);
    painter.translate(rect.center());
    painter.translate(params.xoffset * params.spatium, params.yoffset * params.spatium);
    const double sizeRatio = params.spatium / gpaletteScore->style().spatium();
    painter.scale(sizeRatio, sizeRatio);
    painter.translate(-bbox.center());
    painter.setFont(font);
    //! drawText(bbox, AlignCenter): the advance centred, and the line (ascent and descent) centred
    const double x = bbox.center().x() - metrics.horizontalAdvance(text) / 2;
    const double y = bbox.top() + (bbox.height() - (metrics.ascent() + metrics.descent())) / 2 + metrics.ascent();
    painter.drawText(PointF(x, y), text);
    painter.restore();
}
