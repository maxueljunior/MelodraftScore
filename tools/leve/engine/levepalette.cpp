/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Item L10g: the palettes (see levepalette.h). MuseScore's palettecreator.cpp and EngravingItemPreviewPainter are
 * compiled here as they are, with levepalette.h's classes in place of the palette module's: the guard of the module's
 * palettecreator.h is defined before, so its own header (which needs Qt) adds nothing. In the engine's part "edit"
 * (split-engine.mjs).
 */
#include "levepalette.h"

#include <fstream>
#include <set>
#include <sstream>

#include "draw/fontmetrics.h"
#include "draw/painter.h"
#include "draw/types/font.h"
#include "engraving/dom/articulation.h"
#include "engraving/dom/bracket.h"
#include "engraving/dom/durationtype.h"
#include "engraving/dom/factory.h"
#include "engraving/dom/groups.h"
#include "engraving/dom/image.h"
#include "engraving/dom/imageStore.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/mcursor.h"
#include "engraving/dom/note.h"
#include "engraving/dom/page.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafftype.h"
#include "engraving/dom/system.h"
#include "engraving/dom/timesig.h"
#include "engraving/dom/symbol.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/tremolosinglechord.h"
#include "engraving/dom/tremolotwochord.h"
#include "engraving/rendering/single/singlerenderer.h"
#include "engraving/rw/compat/tremolocompat.h"
#include "engraving/rw/rwregister.h"
#include "engraving/rw/xmlreader.h"
#include "engraving/rw/xmlwriter.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/types/constants.h"
#include "engraving/types/symnames.h"
#include "draw/types/brush.h"
#include "draw/types/pen.h"
#include "io/buffer.h"
#include "serialization/zipreader.h"
#include "serialization/zipwriter.h"
#include "translation.h"
#include "log.h"

#include "leveedit.h"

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
//! The element the last "Add" made (PaletteProvider's addCustomItemRequested), which "Create key signature" and "Create
//! time signature" of a palette's "More" put in that palette (PaletteElementEditor::onElementAdded)
ElementPtr s_added;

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

// --- Item L10g5: the palettes read and written (palettetree.cpp, palette.cpp and palettecell.cpp)

namespace {
//! Palette::Type's names, as QMetaEnum gives them for the XML's <type>
const char* const TYPE_NAMES[] = {
    "Unknown", "Clef", "KeySig", "TimeSig", "Bracket", "Accidental", "Articulation", "Ornament", "Breath", "GraceNote",
    "NoteHead", "Line", "BarLine", "Arpeggio", "Tremolo", "Text", "Tempo", "Dynamic", "Fingering", "Repeat",
    "FretboardDiagram", "Accordion", "BagpipeEmbellishment", "Layout", "Beam", "Guitar", "Keyboard", "Pitch", "Harp",
    "StringTunings", "Playback", "Handbells", "Custom"
};
constexpr int TYPE_COUNT = static_cast<int>(sizeof(TYPE_NAMES) / sizeof(TYPE_NAMES[0]));

//! Palette::cellHandlerByPaletteType: a brace of a palette of brackets spans two staves, at 1.2
void handleCell(Palette::Type type, const PaletteCellPtr& cell)
{
    if (type != Palette::Type::Bracket || !cell || !cell->element || !cell->element->isBracket()) {
        return;
    }
    Bracket* bracket = toBracket(cell->element.get());
    if (bracket->bracketType() == BracketType::BRACE) {
        bracket->setStaffSpan(0, 1);
        cell->mag = 1.2;
    }
}

//! A file of the engine's file system, whole
bool readWhole(const std::string& path, muse::ByteArray& data)
{
    std::ifstream in(path, std::ios::binary);
    if (!in) {
        return false;
    }
    const std::string bytes((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    data = muse::ByteArray(reinterpret_cast<const uint8_t*>(bytes.data()), bytes.size());
    return true;
}

//! PaletteWorkspaceSetup::readPalette: the tree of the workspace's XML (its <PaletteBox>, with the version it was
//! written in), or null
PaletteTreePtr readTree(const muse::ByteArray& data)
{
    XmlReader reader(data);
    while (!reader.atEnd()) {
        reader.readNextStartElement();
        if (reader.name() == "PaletteBox") {
            int mscVersion = 460;
            if (reader.hasAttribute("version")) {
                const muse::StringList sl = reader.attribute("version").split(u'.');
                mscVersion = sl.size() == 2 ? sl[0].toInt() * 100 + sl[1].toInt() : 0;
            }
            gpaletteScore->setMscVersion(mscVersion);
            PaletteTreePtr tree = std::make_shared<PaletteTree>();
            tree->read(reader);
            //! (the palette score reads the scores' version again: the desktop leaves it, here it goes back)
            gpaletteScore->setMscVersion(Constants::MSC_VERSION);
            return tree;
        }
    }
    return nullptr;
}

//! The default tree's palette of the type `type`, else the master tree's (PaletteProvider::doResetPalette's
//! convertIndex, by the palette's type), else null
PalettePtr defaultPaletteOfType(Palette::Type type)
{
    const auto ofType = [type](const PaletteTreePtr& tree) -> PalettePtr {
        for (const PalettePtr& palette : tree->palettes) {
            if (palette->type() == type) {
                return palette;
            }
        }
        return nullptr;
    };
    PalettePtr found = ofType(PaletteCreator().newDefaultPaletteTree());
    return found ? found : ofType(PaletteCreator().newMasterPaletteTree());
}

//! PaletteCell::toMimeData and fromMimeData: a copy of the cell, written and read again as its XML (what a cell moved
//! from the "More" popup into a palette is: UserPaletteController::insert), or null
PaletteCellPtr copyCell(const PaletteCell& cell)
{
    muse::io::Buffer buf;
    buf.open(muse::io::IODevice::WriteOnly);
    XmlWriter writer(&buf);
    cell.write(writer);
    writer.flush();
    XmlReader reader(buf.data());
    reader.readNextStartElement();
    PaletteCellPtr copy = std::make_shared<PaletteCell>();
    return copy->read(reader) ? copy : nullptr;
}

//! PaletteProvider::poolPaletteIndex: the master tree's palette of the type of `palette` (convertIndex), else of its
//! content's type (Palette::contentType), else -1
int poolPaletteOf(const Palette& palette)
{
    const PaletteTree& master = leve::masterPaletteTree();
    for (const Palette::Type type : { palette.type(), palette.contentType() }) {
        for (size_t i = 0; i < master.palettes.size(); ++i) {
            if (master.palettes[i]->type() == type) {
                return int(i);
            }
        }
    }
    return -1;
}

//! PaletteTreeModel::insertRows of a palette: "Untitled palette", custom, of 48 by 48
PalettePtr untitledPalette()
{
    PalettePtr palette = std::make_shared<Palette>(0, Palette::Type::Custom);
    palette->setName("Untitled palette");
    palette->setGridSize(48, 48);
    return palette;
}
}

bool PaletteCell::read(XmlReader& e)
{
    bool add = true;
    name = e.attribute("name");
    custom = e.hasAttribute("custom") ? e.intAttribute("custom") : false;
    visible = e.hasAttribute("visible") ? e.intAttribute("visible") : true;
    const bool translateElement = e.hasAttribute("trElement") ? e.intAttribute("trElement") : false;

    while (e.readNextStartElement()) {
        const muse::AsciiStringView s(e.name());
        if (s == "staff") {
            drawStaff = e.readInt();
        } else if (s == "xoffset") {
            xoffset = e.readDouble();
        } else if (s == "yoffset") {
            yoffset = e.readDouble();
        } else if (s == "mag") {
            mag = e.readDouble();
        } else if (s == "tag") {
            tag = e.readText();
        } else if (s == "custom") {
            custom = e.readBool();
        } else if (s == "visible") {
            visible = e.readBool();
        } else if (s == "Tremolo") {
            compat::TremoloCompat tc;
            tc.parent = gpaletteScore->dummy()->chord();
            rw::RWRegister::reader(gpaletteScore->mscVersion())->readTremoloCompat(&tc, e);
            if (tc.single) {
                element.reset(tc.single);
            } else if (tc.two) {
                element.reset(tc.two);
            }
            if (element) {
                element->styleChanged();
            }
        } else {
            element.reset(Factory::createItemByName(s, gpaletteScore->dummy()));
            if (!element) {
                e.unknown();
            } else {
                rw::RWRegister::reader(gpaletteScore->mscVersion())->readItem(element.get(), e);
            }
        }
    }

    setElementTranslated(translateElement);

    if (element) {
        //! (PaletteCompat::migrateOldPaletteCellIfNeeded is not compiled here: the palettes of before 4.7 keep their
        //! old cells)
        element->styleChanged();
        if (element->isActionIcon()) {
            //! (the action's icon, as UiActionsRegister has it: the actions the palettes name, Palette::appendActionIcon)
            //! (with no actions given yet, as in an engine started again before the panel asks, the cell is kept: the
            //! cells keep their places in the tree)
            ActionIcon* icon = toActionIcon(element.get());
            action = icon->actionCode();
            const auto found = s_actions.find(icon->actionCode());
            if (found != s_actions.end()) {
                icon->setAction(icon->actionCode(), found->second.icon);
            } else if (!s_actions.empty()) {
                add = false;
            }
        }
    }
    return add && element;
}

void PaletteCell::write(XmlWriter& xml) const
{
    if (!element) {
        xml.tag("Cell");
        return;
    }
    XmlWriter::Attributes cellAttrs;
    if (!name.isEmpty()) {
        cellAttrs.push_back({ "name", name });
    }
    if (custom) {
        cellAttrs.push_back({ "custom", "1" });
    }
    if (!visible) {
        cellAttrs.push_back({ "visible", "0" });
    }
    if (untranslatedElement) {
        cellAttrs.push_back({ "trElement", "1" });
    }
    xml.startElement("Cell", cellAttrs);
    if (drawStaff) {
        xml.tag("staff", drawStaff);
    }
    if (xoffset) {
        xml.tag("xoffset", xoffset);
    }
    if (yoffset) {
        xml.tag("yoffset", yoffset);
    }
    if (!tag.isEmpty()) {
        xml.tag("tag", tag);
    }
    if (!muse::RealIsEqual(mag, 1.0)) {
        xml.tag("mag", mag);
    }
    const EngravingItem* written = untranslatedElement ? untranslatedElement.get() : element.get();
    rw::RWRegister::writer(written->iocContext())->writeItem(written, xml);
    xml.endElement();
}

Palette::Type Palette::contentType() const
{
    Type t = type();
    if (t == Type::Unknown || t == Type::Custom) {
        t = guessType();
    }
    if (t == Type::Unknown || t == Type::Custom) {
        return Type::Clef;
    }
    return t;
}

Palette::Type Palette::guessType() const
{
    const EngravingItem* e = nullptr;
    for (const PaletteCellPtr& cell : m_cells) {
        if (cell->element) {
            e = cell->element.get();
            break;
        }
    }
    if (!e) {
        return Type::Custom;
    }
    switch (e->type()) {
    case ElementType::CLEF:
        return Type::Clef;
    case ElementType::KEYSIG:
        return Type::KeySig;
    case ElementType::TIMESIG:
        return Type::TimeSig;
    case ElementType::BRACKET:
    case ElementType::BRACKET_ITEM:
        return Type::Bracket;
    case ElementType::ACCIDENTAL:
        return Type::Accidental;
    case ElementType::ARTICULATION:
    case ElementType::BEND:
        return toArticulation(e)->isOrnament() ? Type::Ornament : Type::Articulation;
    case ElementType::FERMATA:
        return Type::Articulation;
    case ElementType::BREATH:
        return Type::Breath;
    case ElementType::NOTEHEAD:
        return Type::NoteHead;
    case ElementType::BAR_LINE:
        return Type::BarLine;
    case ElementType::ARPEGGIO:
    case ElementType::CHORD_BRACKET:
    case ElementType::GLISSANDO:
        return Type::Arpeggio;
    case ElementType::TREMOLO_SINGLECHORD:
    case ElementType::TREMOLO_TWOCHORD:
        return Type::Tremolo;
    case ElementType::TEMPO_TEXT:
        return Type::Tempo;
    case ElementType::DYNAMIC:
        return Type::Dynamic;
    case ElementType::FINGERING:
        return Type::Fingering;
    case ElementType::MARKER:
    case ElementType::JUMP:
    case ElementType::MEASURE_REPEAT:
        return Type::Repeat;
    case ElementType::FRET_DIAGRAM:
        return Type::FretboardDiagram;
    case ElementType::BAGPIPE_EMBELLISHMENT:
        return Type::BagpipeEmbellishment;
    case ElementType::LAYOUT_BREAK:
    case ElementType::SPACER:
        return Type::Layout;
    case ElementType::SYMBOL:
        return Type::Accordion;
    case ElementType::HARP_DIAGRAM:
        return Type::Harp;
    case ElementType::STRING_TUNINGS:
        return Type::StringTunings;
    case ElementType::ACTION_ICON: {
        const std::string code = toActionIcon(e)->actionCode();
        const auto has = [&code](const char* part) { return code.find(part) != std::string::npos; };
        if (has("beam")) {
            return Type::Beam;
        }
        if (has("grace") || has("acciaccatura") || has("appoggiatura")) {
            return Type::GraceNote;
        }
        if (has("frame") || has("box") || has("measure")) {
            return Type::Layout;
        }
        return Type::Custom;
    }
    default:
        if (e->isSpanner()) {
            return Type::Line;
        }
        if (e->isTextBase()) {
            return Type::Text;
        }
    }
    return Type::Custom;
}

int Palette::indexOfCell(const PaletteCell& cell, bool matchName) const
{
    const EngravingItem* el = cell.element.get();
    if (!el) {
        return -1;
    }
    for (size_t i = 0; i < m_cells.size(); ++i) {
        const PaletteCell& localCell = *m_cells[i];
        if (matchName && localCell.name != cell.name) {
            continue;
        }
        const EngravingItem* exElement = localCell.element.get();
        //! (isEquivalent: the type, the subtype and the element's MIME data)
        if (exElement && !(exElement->type() == el->type() && exElement->subtype() == el->subtype()
                           && exElement->mimeData() == el->mimeData())) {
            continue;
        }
        if (localCell.drawStaff != cell.drawStaff || localCell.xoffset != cell.xoffset || localCell.yoffset != cell.yoffset
            || localCell.mag != cell.mag || localCell.readOnly != cell.readOnly || localCell.visible != cell.visible
            || localCell.custom != cell.custom) {
            continue;
        }
        return int(i);
    }
    return -1;
}

bool Palette::read(XmlReader& e)
{
    m_name = e.attribute("name");
    m_type = Type::Unknown;
    while (e.readNextStartElement()) {
        const muse::AsciiStringView tag(e.name());
        if (tag == "gridWidth") {
            m_gridWidth = static_cast<int>(e.readDouble());
        } else if (tag == "gridHeight") {
            m_gridHeight = static_cast<int>(e.readDouble());
        } else if (tag == "mag") {
            m_mag = e.readDouble();
        } else if (tag == "grid") {
            m_drawGrid = e.readInt();
        } else if (tag == "yoffset") {
            m_yOffset = e.readDouble();
        } else if (tag == "drumPalette") {
            e.skipCurrentElement();
        } else if (tag == "type") {
            const std::string key = e.readText().toStdString();
            for (int t = 0; t < TYPE_COUNT; ++t) {
                if (key == TYPE_NAMES[t]) {
                    m_type = Type(t);
                }
            }
        } else if (tag == "visible") {
            m_visible = e.readBool();
        } else if (tag == "editable") {
            m_isEditable = e.readBool();
        } else if (tag == "Cell") {
            PaletteCellPtr cell = std::make_shared<PaletteCell>();
            if (!cell->read(e)) {
                continue;
            }
            handleCell(m_type, cell);
            m_cells.push_back(cell);
        } else {
            e.unknown();
        }
    }
    if (m_gridWidth <= 0) {
        m_gridWidth = 28;
    }
    if (m_gridHeight <= 0) {
        m_gridHeight = 28;
    }
    if (m_type == Type::Unknown) {
        m_type = guessType();
    }
    //! (PaletteCompat::removeOldItemsIfNeeded and addNewItemsIfNeeded are not compiled here: see PaletteCell::read)
    return true;
}

void Palette::write(XmlWriter& xml) const
{
    xml.startElement("Palette", { { "name", m_name } });
    xml.tag("type", TYPE_NAMES[std::clamp(static_cast<int>(m_type), 0, TYPE_COUNT - 1)]);
    xml.tag("gridWidth", m_gridWidth);
    xml.tag("gridHeight", m_gridHeight);
    xml.tag("mag", m_mag);
    if (m_drawGrid) {
        xml.tag("grid", m_drawGrid);
    }
    if (!muse::RealIsNull(m_yOffset)) {
        xml.tag("yoffset", m_yOffset);
    }
    xml.tag("visible", m_visible, true);
    xml.tag("editable", m_isEditable, true);
    for (const PaletteCellPtr& cell : m_cells) {
        if (!cell) {
            xml.tag("Cell");
            continue;
        }
        cell->write(xml);
    }
    xml.endElement();
}

bool Palette::readFromFile(const std::string& path)
{
    muse::ZipReader f { muse::io::path_t(path) };
    if (!f.exists()) {
        return false;
    }
    m_cells.clear();
    muse::ByteArray ba = f.fileData("META-INF/container.xml");
    XmlReader e(ba);
    muse::String rootfile;
    std::vector<std::string> images;
    while (e.readNextStartElement()) {
        if (e.name() != "container") {
            e.unknown();
            break;
        }
        while (e.readNextStartElement()) {
            if (e.name() != "rootfiles") {
                e.unknown();
                break;
            }
            while (e.readNextStartElement()) {
                const muse::AsciiStringView tag(e.name());
                if (tag == "rootfile") {
                    if (rootfile.isEmpty()) {
                        rootfile = e.attribute("full-path");
                    }
                    e.readNext();
                } else if (tag == "file") {
                    images.push_back(e.readAsciiText().ascii());
                } else {
                    e.unknown();
                }
            }
        }
    }
    for (const std::string& s : images) {
        imageStore.add(s, f.fileData(s));
    }
    if (rootfile.isEmpty()) {
        return false;
    }
    ba = f.fileData(rootfile.toStdString());
    e.setData(ba);
    while (e.readNextStartElement()) {
        if (e.name() == "museScore") {
            const muse::StringList sl = e.attribute("version").split(u'.');
            gpaletteScore->setMscVersion(sl.size() >= 2 ? sl[0].toInt() * 100 + sl[1].toInt() : 0);
            while (e.readNextStartElement()) {
                if (e.name() == "Palette") {
                    read(e);
                } else {
                    e.unknown();
                }
            }
        } else {
            e.unknown();
        }
    }
    gpaletteScore->setMscVersion(Constants::MSC_VERSION);
    return true;
}

bool Palette::writeToFile(const std::string& path) const
{
    std::set<ImageStoreItem*> images;
    for (const PaletteCellPtr& cell : m_cells) {
        if (cell && cell->element && cell->element->isImage()) {
            images.insert(toImage(cell->element.get())->storeItem());
        }
    }
    muse::ZipWriter f { muse::io::path_t(path) };
    if (f.hasError()) {
        return false;
    }
    muse::io::Buffer cbuf;
    cbuf.open(muse::io::IODevice::ReadWrite);
    XmlWriter xml(&cbuf);
    xml.startDocument();
    xml.startElement("container");
    xml.startElement("rootfiles");
    xml.startElement("rootfile", { { "full-path", "palette.xml" } });
    xml.endElement();
    for (const ImageStoreItem* ip : images) {
        xml.tag("file", "Pictures/" + ip->hashName());
    }
    xml.endElement();
    xml.endElement();
    xml.flush();
    f.addFile("META-INF/container.xml", cbuf.data());
    for (const ImageStoreItem* ip : images) {
        f.addFile("Pictures/" + ip->hashName(), ip->buffer());
    }
    {
        muse::io::Buffer cbuf1;
        cbuf1.open(muse::io::IODevice::ReadWrite);
        XmlWriter xml1(&cbuf1);
        xml1.startDocument();
        xml1.startElement("museScore", { { "version", Constants::MSC_VERSION_STR } });
        write(xml1);
        xml1.endElement();
        xml1.flush();
        f.addFile("palette.xml", cbuf1.data());
    }
    f.close();
    return !f.hasError();
}

bool PaletteTree::read(XmlReader& e)
{
    while (e.readNextStartElement()) {
        if (e.name() == "Palette") {
            PalettePtr p = std::make_shared<Palette>(0, Palette::Type::Custom);
            p->read(e);
            palettes.push_back(p);
        } else {
            e.unknown();
        }
    }
    return true;
}

void PaletteTree::write(XmlWriter& xml) const
{
    xml.startElement("PaletteBox", { { "version", Constants::MSC_VERSION_STR } });
    for (const PalettePtr& palette : palettes) {
        palette->write(xml);
    }
    xml.endElement();
}

const PaletteTree& leve::paletteTree(const std::string* actions)
{
    if (actions) {
        readActions(*actions);
    }
    if (!s_tree || actions) {
        //! (in the app's language, the texts the page gave: also when "palette-apply" done again builds it first)
        const bool was = leve::statusScope(true);
        //! Item L10g5: the user's tree, as the workspace keeps it, when the page has put one (PaletteWorkspaceSetup's
        //! loadData), else the default one
        muse::ByteArray data;
        s_tree = readWhole(USER_PALETTES, data) && !data.empty() ? readTree(data) : nullptr;
        if (!s_tree) {
            s_tree = PaletteCreator().newDefaultPaletteTree();
        }
        s_masterTree.reset();
        leve::statusScope(was);
    }
    return *s_tree;
}

std::string leve::paletteTreeXml()
{
    paletteTree();
    muse::io::Buffer buf;
    buf.open(muse::io::IODevice::WriteOnly);
    XmlWriter writer(&buf);
    s_tree->write(writer);
    writer.flush();
    const muse::ByteArray data = buf.data();
    return std::string(reinterpret_cast<const char*>(data.constData()), data.size());
}

//! Item L10g5: an edit of the user's tree, `command` (the page's palettes.ts), the palettes P and the cells C by their
//! places in the tree, as UserPaletteController, PaletteTreeModel and PaletteProvider do them:
//!   "move P TO"          a palette moved to the place TO (PaletteTreeModel::moveRows, "Allow reordering palettes")
//!   "insert P\tNAME"     a new palette (insertNewItem: "Insert new palette", "Create custom palette")
//!   "visible P 0|1"      shown or hidden (remove's Hide; "Add palettes" shows it and moves it to the top: "top P")
//!   "top P"              PaletteProvider::addPalette of a palette of the user's tree
//!   "delete P"           a palette deleted (remove's DeletePermanently, of a custom palette)
//!   "editable P 0|1"     "Enable editing"
//!   "props P W H MAG OFFSET GRID\tNAME"  Palette properties (UserPaletteController::editPaletteProperties)
//!   "reset P"            "Reset palette" (PaletteProvider::doResetPalette)
//!   "add P M C..."       the master palette M's cells C added at the end (MoreElementsPopup's "Add to %1")
//!   "custom P"           item L10g6: the element the Master palette's editors last made put at the end, as a custom cell
//!                        (PaletteElementEditor::onElementAdded: "Create key signature" and "Create time signature")
//!   "cell-delete P C"    a cell deleted (remove of a cell: DeletePermanently)
//!   "cell-visible P C 0|1"  a custom cell hidden
//!   "cell-props P C X Y MAG STAFF\tNAME"  Palette cell properties (editCellProperties)
//!   "save P PATH"        "Save palette…" (Palette::writeToFile)
//!   "load P PATH"        "Load palette…" (PaletteProvider::loadPalette: a custom palette put before P)
//!   "arrange P...        the palettes P shown, in that order, first; the others hidden after them (the page's
//!                        palettes shown before the tree was kept)
//!   "cell-move P C TO"   item L10g8: a cell dragged to another place of its palette (PaletteGridView's moveCell:
//!                        UserPaletteController::move and PaletteTreeModel::moveRows, TO the cell whose place it takes)
//!   "drop P ROW move|copy SOURCE"  item L10g8: something dragged into the palette and let go before its cell ROW (the
//!                        cells' count: at the end; UserPaletteController::insert), SOURCE as "palette-drop" takes it.
//!                        A palette's cell ("cell Q C" of this tree, "master M C" of the master one: a cell of the
//!                        "More" popup) has its cell's MIME data: moved, the palette's own cell is shown again when it
//!                        has it, else the cell is put there as it is; copied, the copy is a custom cell. Anything else
//!                        (the Master palette's cells, Insert special characters', and "score": the element dragged out
//!                        of `score` with Ctrl+Shift) has only its element's, and is copied as a custom cell
//!                        (PaletteCell::fromElementMimeData). The palette's editing must be on.
//!                        Item L10g11: SOURCE "element ..." is a cell of a window that drags only its element's MIME data
//!                        (the Master palette's PaletteWidget), copied as anything else. Moved, the cell is looked for in
//!                        the first palette of P's type (convertIndex: findPaletteIndex by PaletteTypeRole).
//!   "custom-drop P ROW move|copy SOURCE"  item L10g11: the same let go in the "Custom" list of P's "More" popup (the
//!                        hidden custom cells: customElementsPaletteController, custom and visible): moved, only a custom
//!                        cell is taken (shown, or put in visible); ROW is a cell of P (the proxy's row mapped).
//!   "pool-drop M SOURCE" item L10g11: a palette's cell let go in a "More" popup's grid, the master palette M's
//!                        (poolPaletteController: _visible false, not custom, not userEditable): moved only, a cell not
//!                        custom ("cell Q C"), found in the first palette of M's type and hidden there; refused otherwise.
bool leve::paletteEdit(const std::string& command, Score* score)
{
    paletteTree();
    std::vector<PalettePtr>& palettes = s_tree->palettes;
    const size_t tab = command.find('\t');
    const std::string text = tab == std::string::npos ? std::string() : command.substr(tab + 1);
    std::istringstream in(command.substr(0, tab));
    std::string verb;
    in >> verb;
    size_t p = 0;
    const auto palette = [&]() -> PalettePtr {
        return (in >> p) && p < palettes.size() ? palettes[p] : nullptr;
    };
    const auto cellOf = [&](const PalettePtr& pal) -> PaletteCellPtr {
        size_t c = 0;
        return pal && (in >> c) && c < pal->cells().size() ? pal->cells()[c] : nullptr;
    };
    //! (convertIndex: the first palette of the user's tree with the type)
    const auto firstOfType = [&](Palette::Type type) -> PalettePtr {
        for (const PalettePtr& pal : palettes) {
            if (pal->type() == type) {
                return pal;
            }
        }
        return nullptr;
    };
    bool done = false;
    if (verb == "pool-drop") {
        //! UserPaletteController::dropAction and insert of the pool's controller: a palette cell's MIME data, Move, not
        //! custom; found in the user's palette, made invisible (setData VisibleRole, _visible); else nothing
        size_t master = 0;
        std::string kind;
        size_t q = 0;
        size_t c = 0;
        const PaletteTree& pool = masterPaletteTree();
        if ((in >> master >> kind >> q >> c) && master < pool.palettes.size() && kind == "cell") {
            const PaletteCell* from = paletteCell(q, c, 0);
            PalettePtr target = firstOfType(pool.palettes[master]->type());
            if (from && !from->custom && target) {
                const int found = target->indexOfCell(*from);
                if (found >= 0) {
                    target->cells()[found]->visible = false;
                    done = true;
                }
            }
        }
    } else if (verb == "arrange") {
        std::vector<PalettePtr> arranged;
        size_t index = 0;
        while (in >> index) {
            if (index < palettes.size() && std::find(arranged.begin(), arranged.end(), palettes[index]) == arranged.end()) {
                arranged.push_back(palettes[index]);
            }
        }
        for (const PalettePtr& pal : palettes) {
            pal->setVisible(std::find(arranged.begin(), arranged.end(), pal) != arranged.end());
            if (!pal->isVisible()) {
                arranged.push_back(pal);
            }
        }
        palettes = arranged;
        done = true;
    } else if (verb == "insert") {
        if ((in >> p) && p <= palettes.size()) {
            PalettePtr pal = untitledPalette();
            if (!text.empty()) {
                pal->setName(muse::String::fromUtf8(text.c_str()));
            }
            palettes.insert(palettes.begin() + p, pal);
            done = true;
        }
    } else if (verb == "load") {
        std::string path;
        if ((in >> p) && p <= palettes.size() && (in >> path)) {
            PalettePtr pal = std::make_shared<Palette>(0, Palette::Type::Custom);
            const bool was = leve::statusScope(true);
            done = pal->readFromFile(path);
            leve::statusScope(was);
            if (done) {
                pal->setType(Palette::Type::Custom);
                palettes.insert(palettes.begin() + p, pal);
            }
        }
    } else if (PalettePtr pal = palette()) {
        int flag = 0;
        if (verb == "move") {
            size_t to = 0;
            if ((in >> to) && to < palettes.size() && to != p) {
                palettes.erase(palettes.begin() + p);
                palettes.insert(palettes.begin() + to, pal);
                done = true;
            }
        } else if (verb == "visible" && (in >> flag)) {
            pal->setVisible(flag != 0);
            done = true;
        } else if (verb == "top") {
            pal->setVisible(true);
            palettes.erase(palettes.begin() + p);
            palettes.insert(palettes.begin(), pal);
            done = true;
        } else if (verb == "delete") {
            palettes.erase(palettes.begin() + p);
            done = true;
        } else if (verb == "editable" && (in >> flag)) {
            pal->setEditable(flag != 0);
            done = true;
        } else if (verb == "props") {
            int width = 0;
            int height = 0;
            double mag = 1.0;
            double offset = 0.0;
            if ((in >> width >> height >> mag >> offset >> flag) && width > 0 && height > 0 && mag > 0) {
                pal->setName(muse::String::fromUtf8(text.c_str()));
                pal->setGridSize(width, height);
                pal->setMag(mag);
                pal->setYOffset(offset);
                pal->setDrawGrid(flag != 0);
                done = true;
            }
        } else if (verb == "reset") {
            //! (the default tree's palette of its type, else the master's, else a new one; visible as it was)
            const bool was = leve::statusScope(true);
            PalettePtr reset = defaultPaletteOfType(pal->type());
            leve::statusScope(was);
            if (!reset) {
                reset = untitledPalette();
            }
            reset->setVisible(pal->isVisible());
            palettes[p] = reset;
            done = true;
        } else if (verb == "save") {
            std::string path;
            done = (in >> path) && pal->writeToFile(path);
        } else if (verb == "add") {
            //! (MoreElementsPopup's "Add to %1": the master palette M's cells C..., each at the palette's end, or shown
            //! again when the palette has it: UserPaletteController::insert with Qt::MoveAction)
            size_t master = 0;
            const PaletteTree& pool = masterPaletteTree();
            size_t c = 0;
            if (pal->isEditable() && (in >> master) && master < pool.palettes.size()) {
                while (in >> c) {
                    const auto& from = pool.palettes[master]->cells();
                    PaletteCellPtr cell = c < from.size() && from[c] ? copyCell(*from[c]) : nullptr;
                    if (!cell) {
                        continue;
                    }
                    cell->visible = true;
                    cell->custom = false;
                    const int found = pal->indexOfCell(*cell);
                    if (found >= 0) {
                        pal->cells()[found]->visible = true;
                    } else {
                        handleCell(pal->type(), cell);
                        pal->cells().push_back(cell);
                    }
                    done = true;
                }
            }
        } else if (verb == "custom") {
            //! Item L10g6: PaletteElementEditor::onElementAdded: the element the editor's "Add" made, put at the palette's
            //! end as a custom cell (the custom elements' UserPaletteController::insert with Qt::CopyAction: refused
            //! when the palette's editing is off; PaletteCell::fromElementMimeData's name)
            PointF dragOffset;
            Fraction duration(1, 4);
            ElementPtr element(s_added && pal->isEditable()
                               ? EngravingItem::readMimeData(gpaletteScore, s_added->mimeData(), &dragOffset, &duration) : nullptr);
            if (element) {
                element->setTrack(0);
                PaletteCellPtr cell = std::make_shared<PaletteCell>(element, element->translatedTypeUserName(), 1.0, QPointF(),
                                                                    muse::String());
                cell->custom = true;
                handleCell(pal->type(), cell);
                pal->cells().push_back(cell);
                done = true;
            }
        } else if (verb == "cell-delete") {
            if (PaletteCellPtr cell = cellOf(pal)) {
                auto& cells = pal->cells();
                cells.erase(std::remove(cells.begin(), cells.end(), cell), cells.end());
                done = true;
            }
        } else if (verb == "cell-visible") {
            PaletteCellPtr cell = cellOf(pal);
            if (cell && (in >> flag)) {
                cell->visible = flag != 0;
                done = true;
            }
        } else if (verb == "cell-props") {
            PaletteCellPtr cell = cellOf(pal);
            double x = 0.0;
            double y = 0.0;
            double mag = 1.0;
            if (cell && (in >> x >> y >> mag >> flag) && mag > 0) {
                cell->name = muse::String::fromUtf8(text.c_str());
                cell->xoffset = x;
                cell->yoffset = y;
                cell->mag = mag;
                cell->drawStaff = flag != 0;
                done = true;
            }
        } else if (verb == "cell-move") {
            //! PaletteTreeModel::moveRows of one cell in its palette: put before destinationRow, which is past the
            //! destination when it moves down
            auto& cells = pal->cells();
            size_t from = 0;
            size_t to = 0;
            if (pal->isEditable() && (in >> from >> to) && from < cells.size() && to < cells.size()) {
                const size_t row = to >= from ? to + 1 : to;
                if (row != from) {
                    PaletteCellPtr cell = cells[from];
                    cells.erase(cells.begin() + from);
                    cells.insert(cells.begin() + (row >= from ? row - 1 : row), cell);
                    done = true;
                }
            }
        } else if (verb == "drop" || verb == "custom-drop") {
            size_t row = 0;
            std::string action;
            if (pal->isEditable() && (in >> row >> action) && row <= pal->cells().size() && (action == "move" || action == "copy")) {
                const bool move = action == "move";
                //! (the source as the page names it, read again from its place: a palette's cell has its PaletteCell's
                //! MIME data, PaletteTreeModel::mimeData; "element", only its element's)
                std::streampos at = in.tellg();
                std::string kind;
                size_t q = 0;
                size_t c = 0;
                const PaletteCell* from = nullptr;
                if (in >> kind) {
                    if (kind == "element") {
                        at = in.tellg();
                    } else if ((kind == "cell" || kind == "master") && (in >> q >> c)) {
                        from = paletteCell(q, c, kind == "master" ? 1 : 0);
                    }
                }
                PaletteCellPtr cell;
                if (from) {
                    cell = copyCell(*from);
                    if (cell && move && verb == "custom-drop" && !cell->custom) {
                        //! (the custom elements' controller: _filterCustom, a cell not custom refused)
                        cell = nullptr;
                    } else if (cell && move) {
                        //! (UserPaletteController::insert, Qt::MoveAction: the cell shown again where it is, in the
                        //! first palette of the type)
                        PalettePtr target = firstOfType(pal->type());
                        const int found = target ? target->indexOfCell(*cell) : -1;
                        if (found >= 0) {
                            target->cells()[found]->visible = true;
                            cell = nullptr;
                            done = true;
                        }
                    } else if (cell) {
                        //! (PaletteTreeModel::dropMimeData, Qt::CopyAction)
                        cell->custom = true;
                    }
                } else if (!move) {
                    in.clear();
                    in.seekg(at);
                    std::unique_ptr<EngravingItem> owned;
                    const EngravingItem* source = leve::paletteSourceElement(score, in, owned);
                    //! PaletteCell::fromElementMimeData
                    PointF dragOffset;
                    Fraction duration(1, 4);
                    ElementPtr element(source ? EngravingItem::readMimeData(gpaletteScore, source->mimeData(), &dragOffset, &duration)
                                       : nullptr);
                    if (element) {
                        if (!element->isSymbol()) {
                            element->setTrack(0);
                        }
                        const muse::String name = element->isFretDiagram() ? toFretDiagram(element.get())->harmonyPlainText()
                                                  : element->translatedTypeUserName();
                        cell = std::make_shared<PaletteCell>(element, name, 1.0, QPointF(), muse::String());
                        cell->custom = true;
                    }
                }
                if (cell) {
                    cell->visible = true;
                    pal->cells().insert(pal->cells().begin() + row, cell);
                    done = true;
                }
            }
        }
    }
    if (done) {
        //! (kept where the tree is read from, as the workspace keeps it after each change: userPaletteTreeChanged)
        std::ofstream(USER_PALETTES, std::ios::binary | std::ios::trunc) << paletteTreeXml();
    }
    return done;
}

std::string leve::palettePool(size_t palette, int master)
{
    const PaletteTree& tree = paletteTree();
    if (palette >= tree.palettes.size()) {
        return std::string();
    }
    const Palette& user = *tree.palettes[palette];
    const PaletteTree& pool = masterPaletteTree();
    const int from = master >= 0 && size_t(master) < pool.palettes.size() ? master : poolPaletteOf(user);
    std::string cells;
    if (from >= 0) {
        const auto& all = pool.palettes[from]->cells();
        for (size_t c = 0; c < all.size(); ++c) {
            //! (ExcludePaletteCellFilter: the cells the palette has not got, by any name)
            if (all[c] && user.indexOfCell(*all[c], false) == -1) {
                cells += (cells.empty() ? "" : ", ") + std::to_string(c);
            }
        }
    }
    return "{\"master\": " + std::to_string(from) + ", \"cells\": [" + cells + "]}";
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

namespace {
//! Item L10g9: the Master palette's Symbols (SymbolDialog's PaletteWidget), made by leve::symbolPalette
PaletteTreePtr s_symbols;
}

void leve::symbolPalette(const std::vector<SymId>& ids, const IEngravingFontPtr& font, const muse::String& search, bool systemFlag)
{
    paletteTree();
    //! (PaletteWidget's own palette: Palette's 64 by 64 grid, at mag 1; setDrawGrid(true))
    PalettePtr palette = std::make_shared<Palette>(0, Palette::Type::Custom);
    palette->setDrawGrid(true);
    const bool was = leve::statusScope(true);
    for (SymId id : ids) {
        const muse::String name = SymNames::translatedUserNameForSymId(id);
        if (search.isEmpty() || name.contains(search, muse::CaseInsensitive)) {
            auto symbol = std::make_shared<Symbol>(gpaletteScore->dummy());
            symbol->setSym(id, font);
            symbol->setSystemFlag(systemFlag);
            palette->appendElement(symbol, name);
        }
    }
    leve::statusScope(was);
    s_symbols = std::make_shared<PaletteTree>();
    s_symbols->append(palette);
}

const PaletteTree& leve::paletteTreeOf(int tree)
{
    if (tree == 3) {
        static const PaletteTree none;
        return s_symbols ? *s_symbols : none;
    }
    return tree == 2 ? editorPaletteTree() : tree == 1 ? masterPaletteTree() : paletteTree();
}

const char* leve::paletteTypeName(int type)
{
    return TYPE_NAMES[std::clamp(type, 0, TYPE_COUNT - 1)];
}

const PaletteCell* leve::paletteCell(size_t palette, size_t cell, int which)
{
    const PaletteTree& tree = paletteTreeOf(which);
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

// --- Item L10g6: the Master palette's editors: KeyEditor and its KeyCanvas (keyedit.cpp) and TimeDialog (timedialog.cpp)

namespace {
PaletteTreePtr s_editors;
//! KeyEditor's and TimeDialog's m_dirty: a cell added or deleted, the palette to be saved when the Master palette closes
bool s_keysDirty = false;
bool s_timesDirty = false;

constexpr double PALETTE_SPATIUM = 1.764 * 96.0 / 25.4;
//! keyedit.h's: where the first accidental goes, in spaces
constexpr int KEYEDIT_ACC_ZERO_POINT = 3;

//! KeyCanvas: its accidentals (each laid out alone, at its place in the canvas' units), the one dragged over it, the one
//! the mouse moves, and its treble clef
struct KeyCanvasState {
    std::vector<std::shared_ptr<Accidental> > accidentals;
    std::shared_ptr<Accidental> dragElement;
    Accidental* moveElement = nullptr;
    PointF startMove;
    std::shared_ptr<Clef> clef;
};
KeyCanvasState s_canvases[2];

//! KeyCanvas::paintEvent's matrix of a canvas of `height` pixels: the scale (paletteSpatium * extraMag / the palette
//! score's spatium) and where the top line is (the staff in the middle)
double canvasMag()
{
    return PALETTE_SPATIUM / gpaletteScore->style().spatium();
}

double canvasTop(double height)
{
    return height * .5 - 2 * PALETTE_SPATIUM;
}

PointF canvasPoint(double x, double y, double height)
{
    return PointF(x / canvasMag(), (y - canvasTop(height)) / canvasMag());
}

//! KeyCanvas::snap: on a line or a space, and after the accidental before it (unless Ctrl is held)
void keySnap(KeyCanvasState& canvas, Accidental* a, bool ctrl)
{
    const double spatium = gpaletteScore->style().spatium();
    const double spatium2 = spatium * .5;
    double y = a->ldata()->pos().y();
    double x = KEYEDIT_ACC_ZERO_POINT * spatium;
    const int line = static_cast<int>(round(y / spatium2));
    y = line * spatium2;
    a->mutldata()->setPosY(y);
    int i = -1;
    for (size_t j = 0; j < canvas.accidentals.size(); ++j) {
        if (canvas.accidentals[j].get() == a) {
            i = static_cast<int>(j);
        }
    }
    if (i > 0) {
        const double accidentalGap = DefaultStyle::baseStyle().styleS(Sid::keysigAccidentalDistance).val() * spatium;
        const Accidental* prev = canvas.accidentals[i - 1].get();
        const double prevX = prev->ldata()->pos().x();
        const double prevWidth = prev->symWidth(prev->symId());
        x = prevX + prevWidth + accidentalGap;
    }
    if (!ctrl) {
        a->mutldata()->setPosX(x);
    }
}

//! KeyCanvas::dragEnterEvent: the accidental of the accidentals' palette cell `cell`, read from its MIME data as a
//! dropped one is, laid out; null for a cell that is not an accidental
std::shared_ptr<Accidental> accidentalOfCell(size_t cell)
{
    const PaletteTree& editors = leve::editorPaletteTree();
    const auto& cells = editors.palettes[2]->cells();
    if (cell >= cells.size() || !cells[cell] || !cells[cell]->element) {
        return nullptr;
    }
    const muse::ByteArray mime = cells[cell]->element->mimeData();
    XmlReader e(mime);
    PointF dragOffset;
    Fraction duration;
    const ElementType type = EngravingItem::readType(e, &dragOffset, &duration);
    if (type != ElementType::ACCIDENTAL) {
        return nullptr;
    }
    std::shared_ptr<Accidental> accidental(static_cast<Accidental*>(Factory::createItem(type, gpaletteScore->dummy())));
    accidental->resetExplicitParent();
    rw::RWRegister::reader()->readItem(accidental.get(), e);
    rendering::single::SingleRenderer().layoutItem(accidental.get());
    return accidental;
}

//! KeyEditor::addClicked: the key signature of the canvas' accidentals (KeySigEvent's custom definitions)
std::shared_ptr<KeySig> keySigOfCanvas(const KeyCanvasState& canvas)
{
    const double spatium = gpaletteScore->style().spatium();
    const double xoff = KEYEDIT_ACC_ZERO_POINT * spatium;
    KeySigEvent e;
    e.setCustom(true);
    const double accidentalGap = DefaultStyle::baseStyle().styleS(Sid::keysigAccidentalDistance).val();
    for (size_t i = 0; i < canvas.accidentals.size(); ++i) {
        const Accidental* a = canvas.accidentals[i].get();
        CustDef c;
        c.sym = a->symId();
        const PointF pos = a->ldata()->pos();
        c.xAlt = (pos.x() - xoff) / spatium;
        if (i > 0) {
            const Accidental* prev = canvas.accidentals[i - 1].get();
            const PointF prevPos = prev->ldata()->pos();
            const double prevWidth = prev->symWidth(prev->symId());
            c.xAlt -= (prevPos.x() - xoff + prevWidth) / spatium + accidentalGap;
        }
        int line = static_cast<int>(round((pos.y() / spatium) * 2));
        const bool flat = std::string(SymNames::nameForSymId(c.sym).ascii()).find("Flat") != std::string::npos;
        c.degree = (3 - line) % 7;
        c.degree += (c.degree < 0) ? 7 : 0;
        line += flat ? -1 : 1;   // top accidentals in treble clef are gis (#), or es (b)
        c.octAlt = static_cast<int>((line - (line >= 0 ? 0 : 6)) / 7);
        e.customKeyDefs().push_back(c);
    }
    std::shared_ptr<KeySig> ks = Factory::makeKeySig(gpaletteScore->dummy()->segment());
    ks->setKeySigEvent(e);
    return ks;
}

//! TimeDialog::denominator2Idx's values: the index of nNominal's list
bool validDenominator(int n)
{
    return n == 1 || n == 2 || n == 4 || n == 8 || n == 16 || n == 32 || n == 64 || n == 128;
}

//! NoteGroups::setSig and groups(): the beams of the example's eighths, 16ths and 32nds of `sig` (as many as
//! sig.reduced() holds), each as the groups `base` beam it, kept as the stops of the groups the time signature gets
Groups groupsOf(const Fraction& sig, const Groups& base)
{
    Groups g;
    const Fraction f = sig.reduced();
    const std::pair<int, DurationType> examples[] = {
        { 8, DurationType::V_EIGHTH }, { 16, DurationType::V_16TH }, { 32, DurationType::V_32ND }
    };
    for (const auto& [division, type] : examples) {
        const int nn = f.numerator() * (division / f.denominator());
        const int ticks = TDuration(type).ticks().ticks();
        for (int i = 0; i < nn; ++i) {
            const int tick = i * ticks;
            g.addStop(tick, type, base.beamMode(tick, type));
        }
    }
    return g;
}

std::string jsonString(const muse::String& s)
{
    std::string out = "\"";
    for (const char c : s.toStdString()) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            char buf[8];
            std::snprintf(buf, sizeof(buf), "\\u%04x", c);
            out += buf;
        } else {
            out += c;
        }
    }
    return out + "\"";
}
}

const PaletteTree& leve::editorPaletteTree()
{
    paletteTree();
    if (!s_editors) {
        const bool was = leve::statusScope(true);
        PaletteCreator creator;
        s_editors = std::make_shared<PaletteTree>();
        //! KeyEditor: the key signatures' palette, its built-in cells read only, then the user's own file read in its place
        PalettePtr keys = creator.newKeySigPalette();
        for (const PaletteCellPtr& cell : keys->cells()) {
            cell->readOnly = true;
        }
        keys->readFromFile(KEY_SIGNATURES);
        //! TimeDialog: the time signatures' palette (or the user's file), every cell editable
        PalettePtr times = creator.newTimePalette();
        times->readFromFile(TIME_SIGNATURES);
        for (const PaletteCellPtr& cell : times->cells()) {
            cell->readOnly = false;
        }
        //! KeyEditor's accidentals: at the scale 1, the grid as large as at the palette's scale
        PalettePtr accidentals = creator.newAccidentalsPalette();
        const double adj = accidentals->mag();
        accidentals->setGridSize(static_cast<int>(accidentals->gridWidth() / adj), static_cast<int>(accidentals->gridHeight() / adj));
        accidentals->setMag(1.0);
        //! Item L10g10: NoteGroups' Beam selector (iconPalette): its four icons, read only, 27 by 40, with the grid
        PalettePtr beams = std::make_shared<Palette>(0, Palette::Type::Custom);
        beams->setName(QT_TRANSLATE_NOOP("palette", "Beam selector"));
        beams->setGridSize(27, 40);
        beams->setDrawGrid(true);
        beams->appendActionIcon(ActionIconType::BEAM_JOIN, "beam-join");
        beams->appendActionIcon(ActionIconType::BEAM_BREAK_LEFT, "beam-break-left");
        beams->appendActionIcon(ActionIconType::BEAM_BREAK_INNER_8TH, "beam-break-inner-8th");
        beams->appendActionIcon(ActionIconType::BEAM_BREAK_INNER_16TH, "beam-break-inner-16th");
        for (const PaletteCellPtr& cell : beams->cells()) {
            cell->readOnly = true;
        }
        s_editors->append(keys);
        s_editors->append(times);
        s_editors->append(accidentals);
        s_editors->append(beams);
        s_keysDirty = false;
        s_timesDirty = false;
        leve::statusScope(was);
    }
    return *s_editors;
}

//! Item L10g6: KeyCanvas' events, the points in the canvas' pixels (it is `width` by `height`):
//!   "draw"               nothing (paintEvent alone)
//!   "drag C X Y"         dragEnterEvent and dragMoveEvent: the accidental of the accidentals' cell C over the canvas
//!   "drop C X Y CTRL"    dropEvent: that accidental put after the others, selected, and snapped (CTRL: its x kept)
//!   "drag-end"           the accidental dragged gone without a drop
//!   "press X Y", "move X Y", "release CTRL"  mousePressEvent, mouseMoveEvent and mouseReleaseEvent
//!   "delete", "clear"    deleteElement (the Delete key) and clear (the Clear button)
//! (the points are placed by the canvas' height alone: `width` is not used)
bool leve::keyCanvas(int which, const std::string& command, [[maybe_unused]] double width, double height)
{
    if (which < 0 || which > 1) {
        return false;
    }
    KeyCanvasState& canvas = s_canvases[which];
    std::istringstream in(command);
    std::string verb;
    in >> verb;
    double x = 0.0;
    double y = 0.0;
    int flag = 0;
    if (verb == "draw") {
        return true;
    }
    if (verb == "drag" || verb == "drop") {
        size_t cell = 0;
        if (!(in >> cell >> x >> y)) {
            return false;
        }
        if (!canvas.dragElement) {
            //! (dragEnterEvent: only an accidental is taken)
            canvas.dragElement = accidentalOfCell(cell);
            if (!canvas.dragElement) {
                return false;
            }
        }
        canvas.dragElement->setPos(canvasPoint(x, y, height));
        if (verb == "drag") {
            return true;
        }
        in >> flag;
        //! dropEvent: the accidental dropped is the one selected, put after the others, and snapped
        for (const auto& a : canvas.accidentals) {
            a->setSelected(false);
        }
        canvas.dragElement->setSelected(true);
        canvas.accidentals.push_back(canvas.dragElement);
        Accidental* dropped = canvas.dragElement.get();
        canvas.dragElement.reset();
        keySnap(canvas, dropped, flag != 0);
        return true;
    }
    if (verb == "drag-end") {
        canvas.dragElement.reset();
        return true;
    }
    if (verb == "press") {
        if (!(in >> x >> y)) {
            return false;
        }
        //! mousePressEvent: the accidental under the pointer selected (the last one there), the others not
        canvas.startMove = canvasPoint(x, y, height);
        canvas.moveElement = nullptr;
        for (const auto& a : canvas.accidentals) {
            if (a->pageBoundingRect().contains(canvas.startMove)) {
                a->setSelected(true);
                canvas.moveElement = a.get();
            } else {
                a->setSelected(false);
            }
        }
        return true;
    }
    if (verb == "move") {
        if (!(in >> x >> y) || !canvas.moveElement) {
            return false;
        }
        const PointF p = canvasPoint(x, y, height);
        canvas.moveElement->mutldata()->move(p - canvas.startMove);
        canvas.startMove = p;
        return true;
    }
    if (verb == "release") {
        in >> flag;
        if (!canvas.moveElement) {
            return false;
        }
        keySnap(canvas, canvas.moveElement, flag != 0);
        return true;
    }
    if (verb == "delete") {
        //! deleteElement: the first selected accidental
        for (auto it = canvas.accidentals.begin(); it != canvas.accidentals.end(); ++it) {
            if ((*it)->selected()) {
                if (canvas.moveElement == it->get()) {
                    canvas.moveElement = nullptr;
                }
                canvas.accidentals.erase(it);
                return true;
            }
        }
        return false;
    }
    if (verb == "clear") {
        canvas.accidentals.clear();
        canvas.moveElement = nullptr;
        return true;
    }
    return false;
}

std::string leve::keyCanvasState(int which)
{
    if (which < 0 || which > 1) {
        return "{}";
    }
    const KeyCanvasState& canvas = s_canvases[which];
    int selected = -1;
    for (size_t i = 0; i < canvas.accidentals.size(); ++i) {
        if (canvas.accidentals[i]->selected()) {
            selected = static_cast<int>(i);
        }
    }
    return "{\"count\": " + std::to_string(canvas.accidentals.size()) + ", \"selected\": " + std::to_string(selected)
           + ", \"dragging\": " + (canvas.dragElement ? "true" : "false") + "}";
}

//! KeyCanvas::paintEvent: the paper, the staff's five lines (3 pixels in from each side), the accidental dragged, the
//! accidentals, and the treble clef at the start
void leve::paintKeyCanvas(int which, muse::draw::Painter& painter, double width, double height)
{
    if (which < 0 || which > 1) {
        return;
    }
    KeyCanvasState& canvas = s_canvases[which];
    if (!canvas.clef) {
        canvas.clef.reset(Factory::createClef(gpaletteScore->dummy()->segment()));
        canvas.clef->setClefType(ClefType::G);
    }
    const double mag = canvasMag();
    const double y = canvasTop(height);
    const double spatium = gpaletteScore->style().spatium();
    rendering::single::SingleRenderer render;
    rendering::PaintOptions opt;
    painter.save();
    painter.translate(0.0, y);
    painter.scale(mag, mag);
    const RectF r(3 / mag, 0.0, (width - 6) / mag, height / mag);
    painter.fillRect(RectF(0.0, -y / mag, width / mag, height / mag), muse::draw::Brush(Color(255, 255, 255)));
    muse::draw::Pen pen(Color(0, 0, 0));
    pen.setWidthF(DefaultStyle::defaultStyle().styleS(Sid::staffLineWidth).val() * spatium);
    painter.setPen(pen);
    for (int i = 0; i < 5; ++i) {
        const double yy = r.y() + i * spatium;
        painter.drawLine(LineF(r.x(), yy, r.x() + r.width(), yy));
    }
    const auto draw = [&](const EngravingItem* item) {
        painter.save();
        painter.translate(item->pagePos());
        render.drawItem(item, &painter, opt);
        painter.restore();
    };
    if (canvas.dragElement) {
        draw(canvas.dragElement.get());
    }
    for (const auto& a : canvas.accidentals) {
        draw(a.get());
    }
    canvas.clef->setPos(0.0, 0.0);
    render.layoutItem(canvas.clef.get());
    draw(canvas.clef.get());
    painter.restore();
}

// --- Item L10g10: TimeDialog's beam groups (NoteGroups, noteGroups.cpp, and its NoteGroupsExampleView)

namespace {
//! NoteGroups: the signature, its texts and the groups it was set with (setSig), and its three examples (view8, view16
//! and view32): a score each, and its chords
struct NoteGroupsState {
    bool set = false;
    Fraction sig;
    muse::String z;
    muse::String n;
    Groups groups;
    MasterScore* scores[3] = { nullptr, nullptr, nullptr };
    std::vector<Chord*> chords[3];
};
NoteGroupsState s_noteGroups[3];
constexpr DurationType EXAMPLE_TYPES[3] = { DurationType::V_EIGHTH, DurationType::V_16TH, DurationType::V_32ND };
constexpr int EXAMPLE_DIVISIONS[3] = { 8, 16, 32 };

//! NoteGroups::createScore: a score of one line without a clef, in C, with the signature (and its texts, and groups of
//! one empty node), and `n` chords of `t` (F5, stems up) beamed as the groups say; laid out as ExampleView::setScore does
//! (LayoutMode::LINE)
MasterScore* createExample(const NoteGroupsState& s, int n, DurationType t, std::vector<Chord*>& chords)
{
    MCursor c;
    c.setTimeSig(s.sig);
    c.createScore(nullptr, u"");
    c.addPart(u"voice");
    c.move(0, Fraction(0, 1));
    c.addKeySig(Key::C);

    TimeSig* nts = c.addTimeSig(s.sig);
    if (!s.z.isEmpty()) {
        nts->setNumeratorString(s.z);
    }
    if (!s.n.isEmpty()) {
        nts->setDenominatorString(s.n);
    }
    GroupNode node { 0, 0 };
    Groups ng;
    ng.addNode(node);
    nts->setGroups(ng);

    for (int i = 0; i < n; ++i) {
        Chord* chord = c.addChord(77, t);
        Fraction tick = chord->rtick();
        chord->setBeamMode(s.groups.beamMode(tick.ticks(), t));
        chord->setStemDirection(DirectionV::UP);
        chords.push_back(chord);
    }

    MasterScore* score = c.score();
    score->style().set(Sid::pageOddLeftMargin, 0.0);
    score->style().set(Sid::pageOddTopMargin, 10.0 / INCH);
    score->style().set(Sid::startBarlineSingle, true);

    if (score->nstaves()) {
        StaffType* st = score->staff(0)->staffType(Fraction(0, 1));
        st->setLines(1);            // single line only
        st->setGenClef(false);      // no clef
    }
    score->setLayoutMode(LayoutMode::LINE);
    ScoreLoad sl;
    score->doLayout();
    return score;
}

//! NoteGroups::setSig: the three examples made again
void setNoteGroups(NoteGroupsState& s, const Fraction& sig, const Groups& g, const muse::String& z, const muse::String& n)
{
    s.sig = sig;
    s.z = z;
    s.n = n;
    s.groups = g;
    s.set = true;
    const Fraction f = sig.reduced();
    for (int v = 0; v < 3; ++v) {
        s.chords[v].clear();
        delete s.scores[v];
        s.scores[v] = nullptr;
        const int nn = f.numerator() * (EXAMPLE_DIVISIONS[v] / f.denominator());
        s.scores[v] = createExample(s, nn, EXAMPLE_TYPES[v], s.chords[v]);
    }
}

//! NoteGroups::groups: a stop at each chord of the three examples that starts a beam
Groups noteGroupsOf(const NoteGroupsState& s)
{
    Groups g;
    for (const auto& chords : s.chords) {
        for (const Chord* chord : chords) {
            g.addStop(chord->rtick().ticks(), chord->durationType().type(), chord->beamMode());
        }
    }
    return g;
}

//! NoteGroups::updateBeams: the chord's beam mode, and, with "Also change shorter notes", the one of the chords of the
//! shorter examples at its tick
void updateBeams(NoteGroupsState& s, int view, Chord* chord, BeamMode m, bool shorter)
{
    chord->setBeamMode(m);
    chord->score()->doLayout();
    if (!shorter) {
        return;
    }
    const Fraction tick = chord->tick();
    for (int v = view + 1; v < 3; ++v) {
        for (Chord* c : s.chords[v]) {
            if (c->tick() == tick) {
                c->setBeamMode(m);
                c->score()->doLayout();
                break;
            }
        }
    }
}

//! ExampleView's matrix and NoteGroupsExampleView's size, in pixels: the scale (0.9 of the notation's at 100%, times
//! `scale`), 1 space to the left of the system and 3 above and below what is drawn (resetMatrix and sizeHint), and the
//! width to 2 spaces after the system (constraintCanvas: what can be scrolled to)
struct ExampleGeometry {
    double mag = 0.0;
    double dx = 0.0;
    double dy = 0.0;
    double width = 0.0;
    double height = 0.0;
};

ExampleGeometry exampleGeometry(const Score* score, double scale)
{
    ExampleGeometry g;
    g.mag = 0.9 * 96.0 / DPI * scale;
    const double spatium = score->style().defaultSpatium();
    g.dx = spatium * g.mag;
    double right = 0.0;
    double top = 0.0;
    double height = 10.0 * spatium;
    if (!score->pages().empty()) {
        const Page* page = score->pages().front();
        const RectF tight = page->tbbox();
        top = tight.top();
        height = tight.height() + 6 * spatium;
        if (page->systems().size()) {
            right = page->systems().front()->ldata()->bbox().right();
        }
    }
    g.dy = (3 * spatium - top) * g.mag;
    g.width = std::ceil(g.dx + (right + 2.0 * spatium) * g.mag);
    g.height = std::ceil(height * g.mag);
    return g;
}

NoteGroupsState* noteGroupsAt(int which)
{
    return which >= 0 && which <= 2 && s_noteGroups[which].set ? &s_noteGroups[which] : nullptr;
}
}

void leve::noteGroupsSet(int which, const Fraction& sig, const Groups& groups, const muse::String& z, const muse::String& n)
{
    setNoteGroups(s_noteGroups[which], sig, groups, z, n);
}

void leve::exampleSize(const Score* score, double scale, double& width, double& height)
{
    const ExampleGeometry g = exampleGeometry(score, scale);
    width = g.width;
    height = g.height;
}

//! ExampleView::paintEvent: the background (the notation's white), then the page's elements in their order
void leve::paintExample(Score* score, double scale, muse::draw::Painter& painter)
{
    const ExampleGeometry g = exampleGeometry(score, scale);
    painter.fillRect(RectF(0.0, 0.0, g.width, g.height), muse::draw::Brush(Color(255, 255, 255)));
    if (score->pages().empty()) {
        return;
    }
    painter.save();
    painter.translate(g.dx, g.dy);
    painter.scale(g.mag, g.mag);
    std::vector<EngravingItem*> items = score->pages().front()->elements();
    std::sort(items.begin(), items.end(), elementLessThan);
    rendering::PaintOptions opt;
    for (EngravingItem* e : items) {
        const PointF pos(e->pagePos());
        painter.translate(pos);
        e->renderer()->drawItem(e, &painter, opt);
        painter.translate(-pos);
    }
    painter.restore();
}

bool leve::noteGroupsView(int which, int view, double scale, double& width, double& height, std::string& notes)
{
    NoteGroupsState* s = noteGroupsAt(which);
    if (!s || view < 0 || view > 2 || scale <= 0 || !s->scores[view]) {
        return false;
    }
    const ExampleGeometry g = exampleGeometry(s->scores[view], scale);
    width = g.width;
    height = g.height;
    notes.clear();
    for (const Chord* chord : s->chords[view]) {
        const Note* note = chord->upNote();
        const RectF r = note ? note->pageBoundingRect() : RectF();
        char buf[160];
        std::snprintf(buf, sizeof(buf), "%s[%.2f, %.2f, %.2f, %.2f, %d]", notes.empty() ? "" : ", ", g.dx + r.x() * g.mag,
                      g.dy + r.y() * g.mag, r.width() * g.mag, r.height() * g.mag, static_cast<int>(chord->beamMode()));
        notes += buf;
    }
    notes = "[" + notes + "]";
    return true;
}

//! ExampleView::paintEvent (paintExample); the note
//! `target` (NoteGroupsExampleView::setDropTarget: an icon of the Beam selector dragged over it) marked as a drop target
void leve::paintNoteGroups(int which, int view, double scale, int target, muse::draw::Painter& painter)
{
    NoteGroupsState* s = noteGroupsAt(which);
    if (!s || view < 0 || view > 2 || !s->scores[view]) {
        return;
    }
    MasterScore* score = s->scores[view];
    Note* drop = nullptr;
    if (target >= 0 && static_cast<size_t>(target) < s->chords[view].size()) {
        drop = s->chords[view][target]->upNote();
        drop->setDropTarget(true);
    }
    paintExample(score, scale, painter);
    if (drop) {
        drop->setDropTarget(false);
    }
}

//! Item L10g6: the editors' commands, answered as JSON (empty when not done):
//!   "time-cell C"        TimeDialog::paletteChanged: the time signature of the cell C, {"timeSig", "z", "n", "zText",
//!                        "nText"} (nothing else for a cell that is not one)
//!   "time-add Z N G K\tZTEXT\tNTEXT"  TimeDialog::addClicked: Z/N, the texts kept when they are not the numbers, and the
//!                        beams' groups of the NoteGroups G (item L10g10: 0 the Master palette's, 1 the editor alone's;
//!                        -1, or one not set: of Z/N's endings); with K, put at the end of the dialog's palette,
//!                        {"added": its index, or -1}
//!   item L10g10, NoteGroups (W: 0 the Master palette's, 1 the editor alone's; V: its example, 0 eighths, 1 16ths, 2
//!   32nds; I: a chord of it), answered {"changed": true}:
//!   "groups-set W Z N C\tZTEXT\tNTEXT"  NoteGroups::setSig with the groups of the cell C of the dialog's palette
//!                        (paletteChanged: its own, or Z/N's endings when it has none), or -1: Z/N's endings (zChanged,
//!                        nChanged and textChanged)
//!   "groups-click W V I S"  noteClicked: the chord's beam started (BEGIN) or joined (AUTO); S: "Also change shorter notes"
//!   "groups-beam W V I A S" beamPropertyDropped: the Beam selector's icon A (0 beam-join, 1 beam-break-left, 2
//!                        beam-break-inner-8th, 3 beam-break-inner-16th) dropped on the chord
//!   "groups-nodes W"     item L10h5: groups(), answered {"nodes": "pos:action,..."}
//!   "groups-reset W"     resetClicked: setSig again with the groups it was set with
//!   "key-add CANVAS K"   KeyEditor::addClicked of the canvas CANVAS: likewise
//!   "cell-delete P C"    a cell of the editor's palette P (0 keys, 1 times) deleted (PaletteWidget's Delete), when it
//!                        is not read only
//!   "save"               MasterPalette::closeEvent: the palettes changed written to their files, {"keys", "times"}: which
std::string leve::sigEditor(const std::string& command)
{
    const PaletteTree& editors = editorPaletteTree();
    const size_t tab = command.find('\t');
    std::istringstream in(command.substr(0, tab));
    std::string verb;
    in >> verb;
    if (verb == "time-cell") {
        size_t cell = 0;
        const auto& cells = editors.palettes[1]->cells();
        if (!(in >> cell) || cell >= cells.size() || !cells[cell]) {
            return std::string();
        }
        const TimeSig* ts = cells[cell]->element && cells[cell]->element->isTimeSig() ? toTimeSig(cells[cell]->element.get()) : nullptr;
        if (!ts) {
            return "{\"timeSig\": false}";
        }
        return "{\"timeSig\": true, \"z\": " + std::to_string(ts->sig().numerator()) + ", \"n\": " + std::to_string(ts->sig().denominator())
               + ", \"zText\": " + jsonString(ts->numeratorString()) + ", \"nText\": " + jsonString(ts->denominatorString()) + "}";
    }
    if (verb == "time-add") {
        int z = 0;
        int n = 0;
        int which = -1;
        int keep = 0;
        if (!(in >> z >> n >> which >> keep) || z < 1 || z > 999 || !validDenominator(n)) {
            return std::string();
        }
        const std::string texts = tab == std::string::npos ? std::string() : command.substr(tab + 1);
        const size_t second = texts.find('\t');
        const muse::String zText = muse::String::fromUtf8(texts.substr(0, second).c_str());
        const muse::String nText = second == std::string::npos ? muse::String() : muse::String::fromUtf8(texts.substr(second + 1).c_str());
        const Fraction sig(z, n);
        std::shared_ptr<TimeSig> ts = Factory::makeTimeSig(gpaletteScore->dummy()->segment());
        ts->setSig(sig);
        //! ts->setGroups(groups->groups()): the NoteGroups' beams (item L10g10), else the signature's endings
        const NoteGroupsState* groups = noteGroupsAt(which);
        ts->setGroups(groups ? noteGroupsOf(*groups) : groupsOf(sig, Groups::endings(sig)));
        //! check for special text
        if (muse::String::number(z) != zText || muse::String::number(n) != nText) {
            ts->setNumeratorString(zText);
            ts->setDenominatorString(nText);
        }
        s_added = ts;
        int added = -1;
        if (keep) {
            editors.palettes[1]->appendElement(ts, "");
            added = static_cast<int>(editors.palettes[1]->cells().size()) - 1;
            s_timesDirty = true;
        }
        return "{\"added\": " + std::to_string(added) + "}";
    }
    if (verb == "groups-set") {
        int which = -1;
        int z = 0;
        int n = 0;
        int cell = -1;
        if (!(in >> which >> z >> n >> cell) || which < 0 || which > 2 || z < 1 || z > 999 || !validDenominator(n)) {
            return std::string();
        }
        const std::string texts = tab == std::string::npos ? std::string() : command.substr(tab + 1);
        const size_t second = texts.find('\t');
        const muse::String zText = muse::String::fromUtf8(texts.substr(0, second).c_str());
        const muse::String nText = second == std::string::npos ? muse::String() : muse::String::fromUtf8(texts.substr(second + 1).c_str());
        const Fraction sig(z, n);
        Groups g;
        const auto& cells = editors.palettes[1]->cells();
        if (cell >= 0 && size_t(cell) < cells.size() && cells[cell] && cells[cell]->element && cells[cell]->element->isTimeSig()) {
            g = toTimeSig(cells[cell]->element.get())->groups();
        }
        if (g.empty()) {
            g = Groups::endings(sig);
        }
        setNoteGroups(s_noteGroups[which], sig, g, zText, nText);
        return "{\"changed\": true}";
    }
    if (verb == "groups-click" || verb == "groups-beam") {
        int which = -1;
        int view = -1;
        int chord = -1;
        int icon = -1;
        int shorter = 0;
        if (!(in >> which >> view >> chord) || (verb == "groups-beam" && !(in >> icon))) {
            return std::string();
        }
        in >> shorter;
        NoteGroupsState* s = noteGroupsAt(which);
        if (!s || view < 0 || view > 2 || chord < 0 || static_cast<size_t>(chord) >= s->chords[view].size()) {
            return std::string();
        }
        Chord* c = s->chords[view][chord];
        BeamMode m = BeamMode::AUTO;
        if (verb == "groups-click") {
            //! noteClicked: a beam started at the chord, or joined to the one before
            m = c->beamMode() == BeamMode::AUTO ? BeamMode::BEGIN : BeamMode::AUTO;
        } else {
            //! beamPropertyDropped: BEAM_JOIN, BEAM_BREAK_LEFT, BEAM_BREAK_INNER_8TH and BEAM_BREAK_INNER_16TH
            const BeamMode modes[4] = { BeamMode::AUTO, BeamMode::BEGIN, BeamMode::BEGIN16, BeamMode::BEGIN32 };
            if (icon < 0 || icon > 3) {
                return std::string();
            }
            m = modes[icon];
        }
        updateBeams(*s, view, c, m, shorter != 0);
        return "{\"changed\": true}";
    }
    if (verb == "groups-nodes") {
        //! Item L10h5: NoteGroups::groups, as the args of "time-signature-properties" take them
        int which = -1;
        in >> which;
        const NoteGroupsState* s = noteGroupsAt(which);
        if (!s) {
            return std::string();
        }
        std::string nodes;
        const Groups now = noteGroupsOf(*s);
        for (const GroupNode& node : now.nodes()) {
            nodes += (nodes.empty() ? "" : ",") + std::to_string(node.pos) + ":" + std::to_string(node.action);
        }
        return "{\"nodes\": \"" + nodes + "\"}";
    }
    if (verb == "groups-reset") {
        int which = -1;
        if (!(in >> which)) {
            return std::string();
        }
        NoteGroupsState* s = noteGroupsAt(which);
        if (!s) {
            return std::string();
        }
        const Groups g = s->groups;
        setNoteGroups(*s, s->sig, g, s->z, s->n);
        return "{\"changed\": true}";
    }
    if (verb == "key-add") {
        int which = 0;
        int keep = 0;
        if (!(in >> which >> keep) || which < 0 || which > 1) {
            return std::string();
        }
        std::shared_ptr<KeySig> ks = keySigOfCanvas(s_canvases[which]);
        s_added = ks;
        int added = -1;
        if (keep) {
            editors.palettes[0]->appendElement(ks, "custom");
            added = static_cast<int>(editors.palettes[0]->cells().size()) - 1;
            s_keysDirty = true;
        }
        return "{\"added\": " + std::to_string(added) + "}";
    }
    if (verb == "cell-delete") {
        size_t palette = 0;
        size_t cell = 0;
        if (!(in >> palette >> cell) || palette > 1) {
            return std::string();
        }
        auto& cells = editors.palettes[palette]->cells();
        if (cell >= cells.size() || (cells[cell] && cells[cell]->readOnly)) {
            return std::string();
        }
        cells.erase(cells.begin() + cell);
        (palette == 0 ? s_keysDirty : s_timesDirty) = true;
        return "{\"deleted\": true}";
    }
    if (verb == "save") {
        const bool keys = s_keysDirty && editors.palettes[0]->writeToFile(KEY_SIGNATURES);
        const bool times = s_timesDirty && editors.palettes[1]->writeToFile(TIME_SIGNATURES);
        s_keysDirty = s_keysDirty && !keys;
        s_timesDirty = s_timesDirty && !times;
        return std::string("{\"keys\": ") + (keys ? "true" : "false") + ", \"times\": " + (times ? "true" : "false") + "}";
    }
    return std::string();
}
