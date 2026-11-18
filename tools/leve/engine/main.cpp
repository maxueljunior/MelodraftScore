/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's engine: MuseScore Studio's engraving code, without Qt.
 * It opens a score, lays it out and returns what to draw on each page, as JSON draw commands.
 * The page is drawn by the web page, in TypeScript.
 */
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <set>
#include <memory>
#include <string>
#include <vector>

#include "global/containers.h"
#include "global/modularity/ioc.h"
#include "global/io/buffer.h"
#include "global/io/path.h"
#include "global/stringutils.h"

#include "draw/bufferedpaintprovider.h"
#include "draw/painter.h"
#include "draw/fontmetrics.h"
#include "draw/utils/drawdatajson.h"
#include "draw/internal/fontsdatabase.h"

#include "engraving/engravingmodule.h"
#include "engraving/engravingproject.h"
#include "engraving/dom/excerpt.h"
#include "engraving/dom/instrtemplate.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/measure.h"
#include "engraving/dom/mscore.h"
#include "engraving/dom/page.h"
#include "engraving/dom/part.h"
#include "engraving/dom/staff.h"
#include "engraving/dom/stafflines.h"
#include "engraving/dom/system.h"
#include "engraving/dom/textbase.h"
#include "engraving/dom/textlinebase.h"
#include "engraving/style/textstyle.h"
#include "engraving/infrastructure/localfileinfoprovider.h"
#include "engraving/infrastructure/mscio.h"
#include "engraving/infrastructure/mscreader.h"
#include "engraving/infrastructure/mscwriter.h"
#include "engraving/rw/inoutdata.h"
#include "engraving/infrastructure/smufl.h"
#include "engraving/internal/engravingfontsprovider.h"
#include "engraving/rendering/iscorerenderer.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/dom/stafftype.h"

#include "project/inotationreader.h"
#include "importexport/musicxml/internal/export/exportmusicxml.h"
#include "importexport/musicxml/internal/musicxmlreader.h"
#include "importexport/guitarpro/internal/guitarproconfiguration.h"
#include "importexport/guitarpro/internal/guitarproreader.h"
#include "importexport/tabledit/internal/tableditreader.h"
#include "importexport/mei/internal/meiimporter.h"
#include "importexport/mei/internal/meiexporter.h"
#include "importexport/lyricsexport/internal/lrcwriter.h"
#include "importexport/mnx/internal/export/mnxexporter.h"
#include "importexport/midi/internal/midiexport/exportmidi.h"
#include "braille/internal/braille.h"

#include "leveapplication.h"
#include "leveaudiosettings.h"
#include "leveconfiguration.h"
#include "levefontprovider.h"
#include "leveimportconfiguration.h"
#include "leveplayback.h"
#include "levemusicxmlconfiguration.h"
#include "posixfilesystem.h"

using namespace muse;
using namespace muse::draw;
using namespace mu::engraving;

static const std::string MODULE = "leve";

static std::shared_ptr<leve::LeveConfiguration> s_configuration;
static std::shared_ptr<EngravingFontsProvider> s_engravingFonts;
static std::shared_ptr<leve::LeveFontProvider> s_fontProvider;
static EngravingModule* s_engravingModule = nullptr;
static std::shared_ptr<EngravingProject> s_project;
static MasterScore* s_score = nullptr;
//! The notation shown (item L7): one of the open score's parts (an excerpt), or null for the score itself. The pages
//! (leve_page_count, leve_page_json, leve_page_svg_json) are its, as the desktop draws the current notation.
static Excerpt* s_viewPart = nullptr;
//! While on, the pages are the score's whatever is shown (File > Export writes the main score, item L7b).
static bool s_drawMain = false;
//! Each part's folder in the file it was opened from (Excerpts/<name>/), which a save renames, for its view settings.
static std::map<const Excerpt*, String> s_partFolders;
//! The MuseScore file the open score was read from (empty for an imported one), for leve_export.
static io::path_t s_openedFile;
static std::shared_ptr<leve::LeveMusicXmlConfiguration> s_musicXmlConfiguration;
static std::shared_ptr<leve::LeveMeiConfiguration> s_meiConfiguration;
//! Each music font's file, by its name in lower case (the style's musicalSymbolFont), for leve_wanted_files.
static std::map<std::string, std::string> s_musicFonts;

//! MEI's reader as the desktop app's (MeiReader::import), but without its dialog: when the file has problems,
//! the desktop asks whether to load it anyway, with "Yes" as the default answer; here it always loads.
class LeveMeiReader : public mu::project::INotationReader
{
public:
    Ret read(MasterScore* score, const io::path_t& path, const Options&) override
    {
        mu::iex::mei::MeiImporter importer(score);
        return importer.read(path) ? make_ok() : make_ret(Err::FileCriticallyCorrupted, path);
    }
};

//! The importers, by file suffix, as each module registers them in the desktop app (src/importexport/*/*module.cpp).
//! The formats missing here are listed in docs/LEVE.md (their importers still use Qt).
static std::map<std::string, std::shared_ptr<mu::project::INotationReader> > s_readers;

static void initReaders()
{
    auto reg = [](const std::vector<std::string>& suffixes, std::shared_ptr<mu::project::INotationReader> reader) {
        for (const std::string& suffix : suffixes) {
            s_readers[suffix] = reader;
        }
    };
    reg({ "xml", "musicxml", "mxl" }, std::make_shared<mu::iex::musicxml::MusicXmlReader>());
    reg({ "gtp", "gp3", "gp4", "gp5", "gpx", "gp", "ptb" }, std::make_shared<mu::iex::guitarpro::GuitarProReader>(nullptr));
    reg({ "mei" }, std::make_shared<LeveMeiReader>());
    reg({ "tef" }, std::make_shared<mu::iex::tabledit::TablEditReader>());
}

//! The writers of the formats leve_export writes besides MuseScore's own, as each module registers them in the
//! desktop app. Each takes the open score, the export dialog's two options (leve_export) and where to write.
//! leve_export calls them only through s_writers, never directly, so each stays a function of its own in the
//! engine's .wasm, which goes with its format's part when the engine is split (tools/leve/split-engine.mjs,
//! item L4d): nothing of a writer gets inlined into leve_export, which saving a .mscz runs.
using Writer = bool (*)(const std::string& format, io::IODevice* out, int option, int option2);
static std::map<std::string, Writer> s_writers;

namespace leve {
//! MusicXML ("musicxml" or "xml", and "mxl" compressed). The options are the export dialog's "Layout" choice as the
//! desktop stores it: export the layout (1 or 0), and which breaks (0 all, 1 manually added only, 2 none) when the
//! layout is not exported.
static bool writeMusicXml(const std::string& format, io::IODevice* out, int option, int option2)
{
    using Breaks = mu::iex::musicxml::IMusicXmlConfiguration::MusicXmlExportBreaksType;
    s_musicXmlConfiguration->setExportLayout(option != 0);
    s_musicXmlConfiguration->setExportBreaksType(option2 == 1 ? Breaks::Manual : option2 == 2 ? Breaks::No : Breaks::All);
    return format == "mxl" ? mu::iex::musicxml::saveMxl(s_score, out) : mu::iex::musicxml::saveXml(s_score, out);
}

//! MIDI: "Expand repeats" and "Export RPNs" (1 or 0). As NotationMidiWriter::write: the score's synthesizer state,
//! which says which controller dynamics use.
static bool writeMidi(const std::string&, io::IODevice* out, int option, int option2)
{
    mu::iex::midi::ExportMidi exportMidi(s_score);
    return exportMidi.write(out, option != 0, option2 != 0, s_score->synthesizerState());
}

//! MEI (MeiWriter::write): "Include page and system breaks" and "Use MuseScore element IDs" (1 or 0).
static bool writeMei(const std::string&, io::IODevice* out, int option, int option2)
{
    s_meiConfiguration->setMeiExportLayout(option != 0);
    s_meiConfiguration->setMeiUseMuseScoreIds(option2 != 0);
    mu::iex::mei::MeiExporter exporter(s_score);
    std::string mei;
    if (!exporter.write(mei)) {
        return false;
    }
    out->write(ByteArray::fromRawData(mei.c_str(), mei.size()));
    return true;
}

//! MNX's JSON (NotationMnxWriter::write): "JSON indent" (-1 for no line breaks), and "Export beams" (bit 0 of the
//! second option) and "Export rest positions" (bit 1). The engine is built without C++ exceptions: where the
//! desktop's writer catches one and reports the export as failed, the engine stops (mnxdom throws only on a broken
//! document).
static bool writeMnx(const std::string&, io::IODevice* out, int option, int option2)
{
    mu::iex::mnxio::MnxExporter exporter(s_score, (option2 & 1) != 0, (option2 & 2) != 0);
    if (!exporter.exportMnx()) {
        return false;
    }
    const std::string json = option >= 0 ? exporter.mnxDocument().root()->dump(option) : exporter.mnxDocument().root()->dump();
    out->write(ByteArray::fromRawData(json.data(), json.size()));
    return true;
}

//! The lyrics with their times (LRCWriter::write): "LRC enhanced format" (1 or 0).
static bool writeLrc(const std::string&, io::IODevice* out, int option, int)
{
    return bool(mu::iex::lrcexport::LRCWriter().doWrite(s_score, out, option != 0));
}

//! Braille, as .brf (BrailleWriter::write). The export uses neither liblouis nor its tables: in MuseScore 4.7.6
//! only the Braille panel translates text with them (the lyrics' line that Braille::write keeps is never filled).
static bool writeBraille(const std::string&, io::IODevice* out, int, int)
{
    return mu::engraving::Braille(s_score).write(*out);
}
}

static void initWriters()
{
    for (const char* format : { "musicxml", "xml", "mxl" }) {
        s_writers[format] = leve::writeMusicXml;
    }
    s_writers["mid"] = leve::writeMidi;
    s_writers["mei"] = leve::writeMei;
    s_writers["mnx"] = leve::writeMnx;
    s_writers["lrc"] = leve::writeLrc;
    s_writers["brf"] = leve::writeBraille;
}

//! The same fonts, in the same order, as EngravingModule::onInit registers in the desktop app.
static void initFonts()
{
    std::shared_ptr<IFontsDatabase> fdb = modularity::globalIoc()->resolve<IFontsDatabase>(MODULE);

    fdb->addFont(FontDataKey(u"Edwin", false, false), ":/fonts/edwin/Edwin-Roman.otf");
    fdb->addFont(FontDataKey(u"Edwin", false, true), ":/fonts/edwin/Edwin-Italic.otf");
    fdb->addFont(FontDataKey(u"Edwin", true, false), ":/fonts/edwin/Edwin-Bold.otf");
    fdb->addFont(FontDataKey(u"Edwin", true, true), ":/fonts/edwin/Edwin-BdIta.otf");

    auto addMusicFont = [fdb](const std::string& name, const FontDataKey& key, const io::path_t& filePath) {
        fdb->addFont(FontDataKey(key), filePath);
        s_engravingFonts->addInternalFont(name, key.family().id().toStdString(), filePath);
        s_musicFonts[muse::strings::toLower(name)] = filePath.toStdString();
    };

    addMusicFont("Bravura", FontDataKey(u"Bravura"), ":/fonts/bravura/Bravura.otf");
    fdb->addFont(FontDataKey(u"Bravura Text"), ":/fonts/bravura/BravuraText.otf");
    addMusicFont("Leland", FontDataKey(u"Leland"), ":/fonts/leland/Leland.otf");
    fdb->addFont(FontDataKey(u"Leland Text"), ":/fonts/leland/LelandText.otf");
    addMusicFont("Emmentaler", FontDataKey(u"MScore"), ":/fonts/mscore/MScore.otf");
    fdb->addFont(FontDataKey(u"MScore Text"), ":/fonts/mscore/MScoreText.otf");
    addMusicFont("Gonville", FontDataKey(u"Gootville"), ":/fonts/gootville/Gootville.otf");
    fdb->addFont(FontDataKey(u"Gootville Text"), ":/fonts/gootville/GootvilleText.otf");
    addMusicFont("MuseJazz", FontDataKey(u"MuseJazz"), ":/fonts/musejazz/MuseJazz.otf");
    fdb->addFont(FontDataKey(u"MuseJazz Text"), ":/fonts/musejazz/MuseJazzText.otf");
    addMusicFont("Petaluma", FontDataKey(u"Petaluma"), ":/fonts/petaluma/Petaluma.otf");
    fdb->addFont(FontDataKey(u"Petaluma Text"), ":/fonts/petaluma/PetalumaText.otf");
    addMusicFont("Finale Maestro", FontDataKey(u"Finale Maestro"), ":/fonts/finalemaestro/FinaleMaestro.otf");
    fdb->addFont(FontDataKey(u"Finale Maestro Text"), ":/fonts/finalemaestro/FinaleMaestroText.otf");
    addMusicFont("Finale Broadway", FontDataKey(u"Finale Broadway"), ":/fonts/finalebroadway/FinaleBroadway.otf");
    fdb->addFont(FontDataKey(u"Finale Broadway Text"), ":/fonts/finalebroadway/FinaleBroadwayText.otf");

    fdb->addFont(FontDataKey(u"FreeSerif"), ":/fonts/FreeSerif.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", true, false), ":/fonts/FreeSerifBold.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", false, true), ":/fonts/FreeSerifItalic.ttf");
    fdb->addFont(FontDataKey(u"FreeSerif", true, true), ":/fonts/FreeSerifBoldItalic.ttf");
    fdb->addFont(FontDataKey(u"FreeSans"), ":/fonts/FreeSans.ttf");
    fdb->addFont(FontDataKey(u"MScoreTabulature"), ":/fonts/mscoreTab.ttf");
    fdb->addFont(FontDataKey(u"MscoreBC"), ":/fonts/mscore-BC.ttf");
    fdb->addFont(FontDataKey(u"Campania"), ":/fonts/campania/Campania.otf");

    fdb->setDefaultFont(Font::Type::Unknown, FontDataKey(u"Edwin"));
    fdb->setDefaultFont(Font::Type::Text, FontDataKey(u"Edwin"));
    fdb->setDefaultFont(Font::Type::Tablature, FontDataKey(u"FreeSerif"));
    fdb->setDefaultFont(Font::Type::MusicSymbolText, FontDataKey(u"Bravura Text"));
    fdb->setDefaultFont(Font::Type::MusicSymbol, FontDataKey(u"Bravura"));
    s_engravingFonts->setFallbackFont("Bravura");

    //! No loadAllFonts(), which the desktop calls here: each music font is read when a score first asks for it
    //! (EngravingFontsProvider::fontByName), so a page only has to download the fonts of the score it shows.
    Smufl::init();
}

//! MasterNotation::initNotationSoloMuteState: in a part, the tracks of every part of the score that the part does not
//! have, or has hidden, are muted, and the others play (none in solo).
static void initPartSoloMute(const MasterScore* master, const Excerpt* excerpt)
{
    leve::LeveAudioSettings& settings = leve::playbackAudioSettings();
    settings.addPart(excerpt);
    const Score* partScore = excerpt->excerptScore();
    for (const Part* masterPart : master->parts()) {
        const Part* excerptPart = partScore ? partScore->partById(masterPart->id()) : nullptr;
        const bool shouldMute = !excerptPart || !excerptPart->isVisible();
        const leve::LeveAudioSettings::SoloMuteState state { shouldMute, /*solo*/ false };
        //! masterPart->instrumentTrackIdSet(), in the order of the part's instruments
        for (const auto& pair : masterPart->instruments()) {
            settings.setPartTrackSoloMuteState(excerpt, { masterPart->id(), pair.second->id() }, state);
        }
        if (masterPart->hasChordSymbol()) {
            //! PlaybackModel::chordSymbolsTrackId
            settings.setPartTrackSoloMuteState(excerpt, { masterPart->id(), u"chord_symbols" }, state);
        }
    }
}

//! The parts' own mute and solo, as NotationProject::doLoad reads them (item L7): each part's file
//! (Excerpts/<name>/audiosettings.json) in a file of 4.4 or newer whose parts have their own folders, and otherwise
//! MasterNotation::initNotationSoloMuteState. `reader` is null for a score imported from another format, whose parts
//! (a Guitar Pro file's) start with none (NotationProject::doImport reads nothing, and makes nothing, for them).
static void readPartsSoloMute(const MasterScore* master, const MscReader* reader)
{
    leve::LeveAudioSettings& settings = leve::playbackAudioSettings();
    for (const Excerpt* excerpt : master->excerpts()) {
        if (!reader) {
            settings.addPart(excerpt);
            continue;
        }
        if (!excerpt->hasFileName() || master->mscVersion() < 440) {
            initPartSoloMute(master, excerpt);
            continue;
        }
        settings.addPart(excerpt);
        settings.readPart(excerpt, reader->readAudioSettingsJsonFile(u"Excerpts/" + excerpt->fileName() + u"/"));
    }
}

//! The score whose pages are drawn: the notation shown, or the score itself while s_drawMain is on.
static Score* drawnScore()
{
    if (!s_score) {
        return nullptr;
    }
    return !s_drawMain && s_viewPart && s_viewPart->excerptScore() ? s_viewPart->excerptScore() : s_score;
}

static char* copyText(const std::string& text)
{
    char* out = static_cast<char*>(std::malloc(text.size() + 1));
    std::memcpy(out, text.c_str(), text.size() + 1);
    return out;
}

static std::string jsonText(const String& text)
{
    std::string out = "\"";
    for (const char c : text.toStdString()) {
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

extern "C" {
//! Returns 1 when the engine is ready. The data files must already be under /res.
int leve_init()
{
    if (s_engravingModule) {
        return 1;
    }

    modularity::ModulesIoC* ioc = modularity::globalIoc();

    ioc->registerExport<io::IFileSystem>(MODULE, new leve::PosixFileSystem());
    ioc->registerExport<IApplication>(MODULE, new leve::LeveApplication());
    s_musicXmlConfiguration = std::make_shared<leve::LeveMusicXmlConfiguration>();
    ioc->registerExport<mu::iex::musicxml::IMusicXmlConfiguration>(MODULE, s_musicXmlConfiguration);
    ioc->registerExport<mu::iex::guitarpro::IGuitarProConfiguration>(MODULE, new mu::iex::guitarpro::GuitarProConfiguration());
    s_meiConfiguration = std::make_shared<leve::LeveMeiConfiguration>();
    ioc->registerExport<mu::iex::mei::IMeiConfiguration>(MODULE, s_meiConfiguration);
    initReaders();
    initWriters();

    s_fontProvider = std::make_shared<leve::LeveFontProvider>();
    ioc->registerExport<IFontsDatabase>(MODULE, new FontsDatabase());
    ioc->registerExport<IFontProvider>(MODULE, s_fontProvider);

    s_configuration = std::make_shared<leve::LeveConfiguration>();
    s_engravingFonts = std::make_shared<EngravingFontsProvider>(nullptr);
    ioc->registerExport<IEngravingConfiguration>(MODULE, s_configuration);
    ioc->registerExport<IEngravingFontsProvider>(MODULE, s_engravingFonts);

    s_engravingModule = new EngravingModule();
    s_engravingModule->registerExports();

    initFonts();

    DefaultStyle::instance()->init(s_configuration->defaultStyleFilePath(),
                                   s_configuration->partStyleFilePath(),
                                   s_configuration->defaultPageSize());
    StaffType::initStaffTypes(s_configuration->defaultColor());

    s_engravingModule->onInit(IApplication::RunMode::ConsoleApp);

    return 1;
}

//! A file in another format, with the importer the desktop app uses for its suffix.
//! The steps are the desktop app's (NotationProject::doImport): the import style (none by default),
//! the chord list, the importer, then EngravingProject::setupMasterScore, which lays the score out.
static int importScore(const io::path_t& filePath, const std::string& suffix)
{
    auto reader = s_readers.find(suffix);
    if (reader == s_readers.end()) {
        return -1;
    }

    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MasterScore* score = project->masterScore();

    ScoreLoad sl;
    score->checkChordList();

    //! "Force mode", as the desktop does when the user accepts to open a file with problems.
    mu::project::INotationReader::Options options;
    options[mu::project::INotationReader::OptionKey::ForceMode] = Val(true);
    if (!reader->second->read(score, filePath, options)) {
        return 0;
    }
    project->setupMasterScore(true);
    score->setMetaTag(u"originalFormat", String::fromStdString(suffix));
    readPartsSoloMute(score, nullptr);

    s_project = project;
    s_score = score;
    return 1;
}

//! The instrument list and the score orders, as the desktop app loads them at start
//! (InstrumentsRepository::load). Here at the first score, so starting the engine downloads neither.
//! Importers look instruments up in it (a MusicXML "Flute" becomes MuseScore's flute).
static void loadInstruments()
{
    static bool instrumentsLoaded = false;
    if (!instrumentsLoaded) {
        instrumentsLoaded = true;
        clearInstrumentTemplates();
        loadInstrumentTemplates(":/engraving/instruments/instruments.xml");
        loadInstrumentTemplates(":/engraving/instruments/orders.xml");
    }
}

//! Opens and lays out a score file. Returns 1 on success, 0 when the file could not be read, and -1 when
//! the engine has no importer for the file's suffix.
//! For .mscz, .mscx, .mscs and .mscz~ the steps are the desktop app's (NotationProject::doLoad): read the file,
//! then EngravingProject::setupMasterScore, which connects ties, builds the spacing table and lays the score out.
//! It does not apply the style migration the desktop offers for scores from before version 4.
int leve_open(const char* path)
{
    //! The playback of the score that goes away stops, and its tracks leave the audio engine.
    leve::playbackScoreClosing();
    s_score = nullptr;
    s_project = nullptr;
    s_openedFile = io::path_t();
    s_viewPart = nullptr;
    s_drawMain = false;
    s_partFolders.clear();
    //! A score imported from another format has no mixer: the desktop's defaults (ProjectAudioSettings::makeDefault).
    leve::playbackSetAudioSettings(ByteArray(), nullptr);

    //! Never measure with the probe of leve_wanted_files on, even if that one stopped half way.
    s_fontProvider->stopProbe();
    loadInstruments();

    io::path_t filePath(path);
    std::string suffix = io::suffix(filePath);
    if (!isMuseScoreFile(suffix)) {
        return importScore(filePath, suffix);
    }

    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));

    MscReader::Params params;
    params.filePath = filePath;
    params.mode = mscIoModeBySuffix(suffix);

    MscReader reader(params);
    if (!reader.open()) {
        return 0;
    }

    //! As the desktop does when the user accepts to open a file with problems: the last argument
    //! of both calls lets a newer or damaged file open anyway.
    rw::ReadInOutData inOutData;
    if (!project->loadMscz(reader, &inOutData, true)) {
        return 0;
    }
    project->setupMasterScore(true);

    //! NotationProject::doLoad: the audio settings (mixer, mute and solo), or the older files' mute and solo
    leve::playbackSetAudioSettings(reader.readAudioSettingsJsonFile(), &inOutData.settingsCompat);
    //! ... and each part's mute and solo (item L7)
    readPartsSoloMute(project->masterScore(), &reader);
    for (const Excerpt* excerpt : project->masterScore()->excerpts()) {
        s_partFolders[excerpt] = excerpt->hasFileName() ? excerpt->fileName() : String();
    }

    s_project = project;
    s_score = project->masterScore();
    s_openedFile = filePath;
    return 1;
}

//! The data files that leve_open(path) will most likely read, as a JSON array of paths under /res, so the page
//! can download them all at once before it opens the score (the engine waits for each file it opens).
//! It reads the file a first time, as leve_open does but without laying it out and without opening any font
//! file it does not have yet (LeveFontProvider::startProbe): the text fonts the reading measures are noted.
//! Then, from what was read, the files the layout opens: the music font of the style (with its metadata), the
//! fonts of the score's texts and of the texts the layout makes (measure numbers, instrument names, header and
//! footer). Only a guess: the score read here is thrown away, and a file the guess misses is still downloaded
//! when the engine opens it. The caller frees the result with leve_free.
char* leve_wanted_files(const char* path)
{
    std::set<std::string> files;
    auto addPath = [&files](std::string file) {
        if (file.rfind(":/", 0) == 0) {
            file = file.substr(2);
        } else if (file.rfind("/res/", 0) == 0) {
            file = file.substr(5);
        }
        if (!file.empty()) {
            files.insert(file);
        }
    };
    auto add = [&addPath](const String& family, bool bold, bool italic, Font::Type type) {
        if (!family.isEmpty()) {
            addPath(s_fontProvider->resolve(family, bold, italic, type).path.toStdString());
        }
    };
    //! A text in MuseScore's text markup: its family and style, and the faces and styles inside it.
    auto addText = [&add](const MStyle& style, const String& text, const String& family, FontStyle fontStyle, bool symbolScale) {
        const bool bold = fontStyle & FontStyle::Bold;
        const bool italic = fontStyle & FontStyle::Italic;
        std::vector<String> families = { family };
        const std::string utf8 = text.toStdString();
        for (size_t at = utf8.find("<font face=\""); at != std::string::npos; at = utf8.find("<font face=\"", at + 1)) {
            const size_t from = at + 12;
            const size_t to = utf8.find('"', from);
            if (to != std::string::npos) {
                families.push_back(String::fromStdString(utf8.substr(from, to - from)));
            }
        }
        const bool hasBold = utf8.find("<b>") != std::string::npos;
        const bool hasItalic = utf8.find("<i>") != std::string::npos;
        bool symbols = utf8.find("<sym>") != std::string::npos;
        for (const String& f : families) {
            //! Symbols written as characters in the music text font (TextFragment::font)
            if (f == u"ScoreText") {
                symbols = true;
                continue;
            }
            add(f, bold, italic, Font::Type::Text);
            if (hasBold) {
                add(f, true, italic, Font::Type::Text);
            }
            if (hasItalic) {
                add(f, bold, true, Font::Type::Text);
            }
        }
        if (!symbolScale && symbols) {
            add(style.styleSt(Sid::musicalTextFont), false, false, Font::Type::MusicSymbolText);
        }
    };
    auto addTextStyle = [&add](const MStyle& style, TextStyleType type) {
        String family;
        FontStyle fontStyle = FontStyle::Normal;
        for (const TextStyleProperty& property : *textStyle(type)) {
            if (property.type == TextStylePropertyType::FontFace) {
                family = style.styleSt(property.sid);
            } else if (property.type == TextStylePropertyType::FontStyle) {
                fontStyle = style.styleV(property.sid).value<FontStyle>();
            }
        }
        add(family, fontStyle & FontStyle::Bold, fontStyle & FontStyle::Italic, Font::Type::Text);
    };

    loadInstruments();

    io::path_t filePath(path);
    std::string suffix = io::suffix(filePath);
    std::shared_ptr<EngravingProject> project = EngravingProject::create(nullptr);
    project->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));
    MasterScore* master = project->masterScore();

    //! What the reading measures and keeps for good must be measured with the real font, not while probing:
    //! CompatUtils::convertChordExtModUnits measures Edwin at 10 pt when it reads a style or a chord list from
    //! before 4.6, and the result stays in the style. So Edwin is opened first (every score opens it anyway).
    {
        Font edwin(u"Edwin", Font::Type::Text);
        edwin.setPointSizeF(10);
        FontMetrics::capHeight(edwin);
    }
    s_fontProvider->startProbe();
    bool read = false;
    if (isMuseScoreFile(suffix)) {
        MscReader::Params params;
        params.filePath = filePath;
        params.mode = mscIoModeBySuffix(suffix);
        MscReader reader(params);
        read = reader.open() && project->loadMscz(reader, nullptr, true);
    } else if (auto reader = s_readers.find(suffix); reader != s_readers.end()) {
        ScoreLoad sl;
        master->checkChordList();
        mu::project::INotationReader::Options options;
        options[mu::project::INotationReader::OptionKey::ForceMode] = Val(true);
        read = bool(reader->second->read(master, filePath, options));
    }
    for (const std::string& file : s_fontProvider->stopProbe()) {
        addPath(file);
    }

    for (Score* score : read ? master->scoreList() : std::list<Score*>()) {
        const MStyle& style = score->style();
        auto musicFont = s_musicFonts.find(muse::strings::toLower(style.styleSt(Sid::musicalSymbolFont).toStdString()));
        if (musicFont != s_musicFonts.end()) {
            addPath(musicFont->second);
            addPath(io::dirpath(musicFont->second).toStdString() + "/metadata.json");
        }
        score->scanElements([&](EngravingItem* item) {
            if (item->isTextBase()) {
                const TextBase* text = toTextBase(item);
                addText(style, text->xmlText(), text->family(), text->fontStyle(), text->hasSymbolScale());
            }
        });
        for (const auto& [tick, spanner] : score->spanner()) {
            if (!spanner->isTextLineBase()) {
                continue;
            }
            const TextLineBase* line = toTextLineBase(spanner);
            if (!line->beginText().isEmpty()) {
                addText(style, line->beginText(), line->beginFontFamily(), line->beginFontStyle(), false);
            }
            if (!line->continueText().isEmpty()) {
                addText(style, line->continueText(), line->continueFontFamily(), line->continueFontStyle(), false);
            }
            if (!line->endText().isEmpty()) {
                addText(style, line->endText(), line->endFontFamily(), line->endFontStyle(), false);
            }
        }
        if (style.styleB(Sid::showMeasureNumber)) {
            addTextStyle(style, TextStyleType::MEASURE_NUMBER);
        }
        for (const Part* part : score->parts()) {
            if (!part->longName().isEmpty()) {
                addTextStyle(style, TextStyleType::INSTRUMENT_LONG);
                break;
            }
        }
        auto anyText = [&style](std::initializer_list<Sid> sids) {
            for (Sid sid : sids) {
                if (!style.styleSt(sid).isEmpty()) {
                    return true;
                }
            }
            return false;
        };
        if (style.styleB(Sid::showHeader)
            && anyText({ Sid::evenHeaderL, Sid::evenHeaderC, Sid::evenHeaderR, Sid::oddHeaderL, Sid::oddHeaderC, Sid::oddHeaderR })) {
            addTextStyle(style, TextStyleType::HEADER);
        }
        if (style.styleB(Sid::showFooter)
            && anyText({ Sid::evenFooterL, Sid::evenFooterC, Sid::evenFooterR, Sid::oddFooterL, Sid::oddFooterC, Sid::oddFooterR })) {
            addTextStyle(style, TextStyleType::FOOTER);
        }
        //! The page number ($p, $P, $n, $N) and the copyright ($c, $C, $:copyright:) in them have their own
        //! fonts (HeaderFooterLayout::formatForMacro).
        if (style.styleB(Sid::showHeader) || style.styleB(Sid::showFooter)) {
            bool pageNumber = false;
            bool copyright = false;
            for (Sid sid : { Sid::evenHeaderL, Sid::evenHeaderC, Sid::evenHeaderR, Sid::oddHeaderL, Sid::oddHeaderC, Sid::oddHeaderR,
                             Sid::evenFooterL, Sid::evenFooterC, Sid::evenFooterR, Sid::oddFooterL, Sid::oddFooterC, Sid::oddFooterR }) {
                const String text = style.styleSt(sid).toLower();
                pageNumber = pageNumber || text.contains(u"$p") || text.contains(u"$n");
                copyright = copyright || text.contains(u"$c") || text.contains(u"$:copyright:");
            }
            if (pageNumber) {
                addTextStyle(style, TextStyleType::PAGE_NUMBER);
            }
            if (copyright) {
                addTextStyle(style, TextStyleType::COPYRIGHT);
            }
        }
    }

    std::string json = "[";
    for (const std::string& file : files) {
        json += (json.size() > 1 ? ", \"" : "\"") + file + "\"";
    }
    json += "]";
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.c_str(), json.size() + 1);
    return out;
}

//! The pages of the notation shown (the score's, or a part's: leve_view), or of the score itself while
//! leve_draw_main is on.
int leve_page_count()
{
    const Score* score = drawnScore();
    return score ? static_cast<int>(score->npages()) : 0;
}

//! One page's draw commands as JSON (UTF-8). The caller frees the result with leve_free.
char* leve_page_json(int page)
{
    if (!s_score || page < 0 || page >= leve_page_count()) {
        return nullptr;
    }
    Score* score = drawnScore();

    std::shared_ptr<rendering::IScoreRenderer> renderer
        = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");

        rendering::IScoreRenderer::ScorePaintOptions opt;
        opt.fromPage = page;
        opt.toPage = page;
        opt.deviceDpi = DrawData::CANVAS_DPI;
        opt.printPageBackground = false;
        opt.isSetViewport = true;
        opt.isMultiPage = false;
        opt.isPrinting = true;

        renderer->paintScore(&painter, score, opt);
    }

    ByteArray json = DrawDataJson::toJson(provider->drawData(), false);
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

//! One page's draw commands for File > Export > SVG (item L6f), as JSON (UTF-8), painted as the desktop's SvgWriter
//! paints it (src/importexport/imagesexport/internal/svgwriter.cpp): the staff lines first, each staff's joined into
//! one per system, then the page's other elements in their drawing order. Each element is an object of its own,
//! named after its type (EngravingObject::typeName), which the SVG writes as its class (SvgGenerator's getClass).
//! The units are those of leve_page_json. The caller frees the result with leve_free.
char* leve_page_svg_json(int page)
{
    if (!s_score || page < 0 || page >= leve_page_count()) {
        return nullptr;
    }

    std::shared_ptr<rendering::IScoreRenderer> renderer
        = modularity::globalIoc()->resolve<rendering::IScoreRenderer>(MODULE);
    Score* score = drawnScore();
    Page* p = score->pages().at(page);

    const bool wasPrinting = score->printing();
    const bool wasPdfPrinting = MScore::pdfPrinting;
    const bool wasSvgPrinting = MScore::svgPrinting;
    score->setPrinting(true); // don't print page break symbols etc.
    MScore::pdfPrinting = true;
    MScore::svgPrinting = true;

    std::shared_ptr<BufferedPaintProvider> provider = std::make_shared<BufferedPaintProvider>();
    {
        Painter painter(provider, "leve");
        painter.setAntialiasing(true);
        //! The viewport of leve_page_json (Paint::paintScore), so the commands are in the same units.
        const RectF pageRect = p->ldata()->bbox();
        const SizeF size(pageRect.width() / mu::engraving::DPI, pageRect.height() / mu::engraving::DPI);
        painter.setViewport(RectF(0.0, 0.0, std::lrint(size.width() * DrawData::CANVAS_DPI),
                                  std::lrint(size.height() * DrawData::CANVAS_DPI)));
        painter.setWindow(RectF(0.0, 0.0, std::lrint(size.width() * mu::engraving::DPI), std::lrint(size.height() * mu::engraving::DPI)));

        rendering::PaintOptions eopt;
        eopt.isPrinting = true;
        auto paint = [&](const EngravingItem* item) {
            painter.beginObject(item->typeName());
            renderer->paintItem(painter, item, eopt);
            painter.endObject();
        };

        // 1st pass: the staff lines, joined
        for (const System* system : p->systems()) {
            const size_t stavesCount = system->staves().size();
            for (size_t staffIndex = 0; staffIndex < stavesCount; ++staffIndex) {
                if (!score->staff(staffIndex)->show()) {
                    continue; // ignore invisible staves
                }
                if (system->staves().empty() || !system->staff(staffIndex)->show()) {
                    continue;
                }
                Measure* firstMeasure = system->firstMeasure();
                if (!firstMeasure) { // only boxes, hence no staff lines
                    continue;
                }

                StaffLines* concatenatedSL = nullptr;
                Shape concatenatedShape;
                Shape concatenatedMask;
                StaffType* prevStaffType = nullptr;
                auto flush = [&]() {
                    paint(concatenatedSL);
                    delete concatenatedSL; // SvgWriter leaves the clone; here it goes
                    concatenatedSL = nullptr;
                    prevStaffType = nullptr;
                };
                for (MeasureBase* measure = firstMeasure; measure; measure = system->nextMeasure(measure)) {
                    if (!measure->isMeasure()) {
                        if (concatenatedSL) {
                            flush();
                        }
                        continue;
                    }
                    Measure* m = toMeasure(measure);
                    StaffLines* sl = m->staffLines(static_cast<int>(staffIndex));
                    if ((!m->visible(staffIndex) && !m->isCutawayClef(staffIndex)) || !sl->visible()
                        || (score->staff(staffIndex)->staffType(m->tick()) != prevStaffType)) {
                        if (concatenatedSL) {
                            flush();
                        }
                    }
                    if (!concatenatedSL) {
                        if ((m->visible(staffIndex) || m->isCutawayClef(staffIndex)) && sl->visible()) {
                            concatenatedSL = sl->clone();
                            concatenatedShape.add(sl->ldata()->shape());
                            concatenatedMask.add(sl->ldata()->mask());
                            prevStaffType = score->staff(staffIndex)->staffType(m->tick());
                        }
                    } else {
                        const double lastX = sl->ldata()->bbox().right() + sl->pagePos().x() - concatenatedSL->pagePos().x();
                        std::vector<LineF> lines = concatenatedSL->lines();
                        for (LineF& line : lines) {
                            line.setP2(PointF(lastX, line.p2().y()));
                        }
                        concatenatedSL->setLines(lines);
                        concatenatedShape.add(sl->ldata()->shape().translated(sl->pagePos() - concatenatedSL->pagePos()));
                        concatenatedMask.add(sl->ldata()->mask().translated(sl->pagePos() - concatenatedSL->pagePos()));
                    }
                }
                if (concatenatedSL) {
                    concatenatedSL->mutldata()->setShape(concatenatedShape);
                    concatenatedSL->mutldata()->setMask(concatenatedMask);
                    flush();
                }
            }
        }

        // (SvgWriter's 2nd pass colours the notes of chosen beats, an option of its command line only.)

        // 3rd pass: the rest of the elements
        std::vector<EngravingItem*> elements = p->elements();
        std::sort(elements.begin(), elements.end(), elementLessThan);
        for (const EngravingItem* element : elements) {
            if (!element->collectForDrawing() || element->ldata()->bbox().isEmpty() || element->isStaffLines()) {
                continue;
            }
            paint(element);
        }
    }

    score->setPrinting(wasPrinting);
    MScore::pdfPrinting = wasPdfPrinting;
    MScore::svgPrinting = wasSvgPrinting;

    ByteArray json = DrawDataJson::toJson(provider->drawData(), false);
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
}

//! A tag of the score's information (File > Project properties), such as workTitle, in UTF-8; empty when it has
//! none. The caller frees the result with leve_free.
char* leve_meta_tag(const char* tag)
{
    std::string value = s_score && tag ? s_score->metaTag(String::fromUtf8(tag)).toStdString() : std::string();
    char* out = static_cast<char*>(std::malloc(value.size() + 1));
    std::memcpy(out, value.c_str(), value.size() + 1);
    return out;
}

//! The open score's parts (item L7), as JSON: {"view": the part shown (its index in "excerpts", or -1 for the score),
//! "excerpts": [{"name", "open"}] (the score's parts, MasterScore::excerpts, in their order: the tabs are the score
//! and the open ones, in this order, as NotationSwitchListModel::loadNotations), "dialog": [{"name", "excerpt"}] (the
//! rows of File > Parts, PartListModel::load: the parts and, with "excerpt" -1, one not made yet for each instrument
//! of the score that has none, MasterNotation::potentialExcerpts, sorted by MasterNotation::sortExcerpts)}.
//! The caller frees the result with leve_free.
char* leve_parts()
{
    std::string json = "{\"view\": ";
    std::vector<Excerpt*> excerpts = s_score ? s_score->excerpts() : std::vector<Excerpt*>();
    auto viewAt = std::find(excerpts.begin(), excerpts.end(), s_viewPart);
    json += std::to_string(s_viewPart && viewAt != excerpts.end() ? static_cast<int>(viewAt - excerpts.begin()) : -1);
    json += ", \"excerpts\": [";
    for (size_t i = 0; i < excerpts.size(); ++i) {
        const Score* partScore = excerpts[i]->excerptScore();
        json += std::string(i ? ", " : "") + "{\"name\": " + jsonText(excerpts[i]->name()) + ", \"open\": "
                + (partScore && partScore->isOpen() ? "true" : "false") + "}";
    }
    json += "], \"dialog\": [";
    if (s_score) {
        //! MasterNotation::updatePotentialExcerpts: a part for each instrument no part was made from
        std::vector<Part*> partsWithoutExcerpt;
        for (Part* part : s_score->parts()) {
            const bool has = std::any_of(excerpts.begin(), excerpts.end(), [part](const Excerpt* e) {
                return e->initialPartId() == part->id();
            });
            if (!has) {
                partsWithoutExcerpt.push_back(part);
            }
        }
        std::vector<Excerpt*> potential = Excerpt::createExcerptsFromParts(partsWithoutExcerpt, s_score);
        std::vector<Excerpt*> rows = excerpts;
        rows.insert(rows.end(), potential.begin(), potential.end());

        std::vector<ID> partIdList;
        for (const Part* part : s_score->parts()) {
            partIdList.push_back(part->id());
        }
        //! MasterNotation::sortExcerpts
        std::sort(rows.begin(), rows.end(), [&partIdList](const Excerpt* f, const Excerpt* s) {
            //! NOTE: excertps created by users are always at the end of the list in alphabetical order
            if (f->custom() && !s->custom()) {
                return false;
            } else if (!f->custom() && s->custom()) {
                return true;
            } else if (f->custom() && s->custom()) {
                return f->name() < s->name();
            }
            //! NOTE: sort standard excerpts in the order of their initial parts in the main score
            return muse::indexOf(partIdList, f->initialPartId()) < muse::indexOf(partIdList, s->initialPartId());
        });

        for (size_t i = 0; i < rows.size(); ++i) {
            auto at = std::find(excerpts.begin(), excerpts.end(), rows[i]);
            json += std::string(i ? ", " : "") + "{\"name\": " + jsonText(rows[i]->name()) + ", \"excerpt\": "
                    + std::to_string(at != excerpts.end() ? static_cast<int>(at - excerpts.begin()) : -1) + "}";
        }
        for (Excerpt* e : potential) {
            delete e;
        }
    }
    json += "]}";
    return copyText(json);
}

//! The notation shown becomes the part `excerpt` (an index of leve_parts' "excerpts"), or the score itself with -1
//! (GlobalContext::setCurrentNotation: a part shown is open; PlaybackController::setNotation: its mute and solo play).
//! Returns 1, or 0 for a part the score does not have.
int leve_view(int excerpt)
{
    if (!s_score) {
        return 0;
    }
    const std::vector<Excerpt*>& excerpts = s_score->excerpts();
    if (excerpt >= static_cast<int>(excerpts.size()) || (excerpt < 0 && excerpt != -1)) {
        return 0;
    }
    Excerpt* part = excerpt >= 0 ? excerpts[static_cast<size_t>(excerpt)] : nullptr;
    if (part && !part->excerptScore()) {
        return 0;
    }
    if (part && !part->excerptScore()->isOpen()) {
        //! MasterNotation::setExcerptIsOpen
        part->excerptScore()->setIsOpen(true);
        part->excerptScore()->doLayout();
    }
    s_viewPart = part;
    leve::playbackSetNotation(part, part ? part->excerptScore() : nullptr);
    return 1;
}

//! File > Parts > Open selected (or Open all), for parts the score has: `list` is their indices in leve_parts'
//! "excerpts", comma separated, in the order of the dialog's rows. As PartListModel::openExcerpts: each one not open
//! yet goes to the end of the score's parts (MasterNotation::setExcerpts reorders them, and so the tabs and the
//! saved file), each is opened (laid out the first time), and the last one is shown. Returns 1.
int leve_parts_open(const char* list)
{
    if (!s_score || !list) {
        return 0;
    }
    std::vector<Excerpt*>& excerpts = s_score->excerpts();
    std::vector<Excerpt*> rows;
    for (const char* at = list; *at;) {
        char* end = nullptr;
        const long index = std::strtol(at, &end, 10);
        if (end == at) {
            break;
        }
        if (index >= 0 && index < static_cast<long>(excerpts.size()) && excerpts[static_cast<size_t>(index)]->excerptScore()) {
            rows.push_back(excerpts[static_cast<size_t>(index)]);
        }
        at = *end == ',' ? end + 1 : end;
    }
    if (rows.empty()) {
        return 0;
    }
    std::vector<Excerpt*> newExcerpts = excerpts;
    for (Excerpt* excerpt : rows) {
        if (excerpt->excerptScore()->isOpen()) {
            continue;
        }
        // Move to the end of the list if already exists
        auto it = std::find(newExcerpts.begin(), newExcerpts.end(), excerpt);
        newExcerpts.erase(it);
        newExcerpts.push_back(excerpt);
    }
    excerpts = newExcerpts;
    for (Excerpt* excerpt : rows) {
        if (!excerpt->excerptScore()->isOpen()) {
            excerpt->excerptScore()->setIsOpen(true);
            excerpt->excerptScore()->doLayout();
        }
    }
    s_viewPart = rows.back();
    leve::playbackSetNotation(s_viewPart, s_viewPart->excerptScore());
    return 1;
}

//! A part's tab closed (NotationSwitchListModel::closeNotation): the part is no longer open, and when it was shown
//! the tab before it is (the score's, or another part's). Returns 1.
int leve_part_close(int excerpt)
{
    if (!s_score || excerpt < 0 || excerpt >= static_cast<int>(s_score->excerpts().size())) {
        return 0;
    }
    Excerpt* part = s_score->excerpts()[static_cast<size_t>(excerpt)];
    if (!part->excerptScore() || !part->excerptScore()->isOpen()) {
        return 0;
    }
    if (part == s_viewPart) {
        Excerpt* before = nullptr;
        for (Excerpt* e : s_score->excerpts()) {
            if (e == part) {
                break;
            }
            if (e->excerptScore() && e->excerptScore()->isOpen()) {
                before = e;
            }
        }
        s_viewPart = before;
        leve::playbackSetNotation(before, before ? before->excerptScore() : nullptr);
    }
    part->excerptScore()->setIsOpen(false);
    return 1;
}

//! While on (1), the pages are the score's own, whichever notation is shown: File > Export draws the main score.
void leve_draw_main(int on)
{
    s_drawMain = on != 0;
}

//! A part's own mute and solo as its file would be saved (Excerpts/<name>/audiosettings.json), for the page to keep
//! when the engine opens another score. The caller frees the result with leve_free.
char* leve_part_mixer(int excerpt)
{
    if (!s_score || excerpt < 0 || excerpt >= static_cast<int>(s_score->excerpts().size())) {
        return copyText(std::string());
    }
    const ByteArray json = leve::playbackAudioSettings().writePart(s_score->excerpts()[static_cast<size_t>(excerpt)]);
    return copyText(std::string(json.constChar(), json.size()));
}

//! The part's mute and solo the page kept, in place of the file's, after the score is opened again.
void leve_part_mixer_restore(int excerpt, const char* json)
{
    if (!s_score || !json || excerpt < 0 || excerpt >= static_cast<int>(s_score->excerpts().size())) {
        return;
    }
    const Excerpt* part = s_score->excerpts()[static_cast<size_t>(excerpt)];
    leve::playbackAudioSettings().clearPart(part);
    leve::playbackAudioSettings().readPart(part, ByteArray(json, std::strlen(json)));
}

//! The open score as MusicXML (UTF-8), written by MuseScore's own exporter with the desktop app's default settings.
//! The caller frees the result with leve_free.
char* leve_export_musicxml()
{
    if (!s_score) {
        return nullptr;
    }

    ByteArray xml;
    io::Buffer buffer(&xml);
    buffer.open(io::IODevice::WriteOnly);
    if (!mu::iex::musicxml::saveXml(s_score, &buffer)) {
        return nullptr;
    }
    buffer.close();

    char* out = static_cast<char*>(std::malloc(xml.size() + 1));
    std::memcpy(out, xml.constData(), xml.size());
    out[xml.size()] = 0;
    return out;
}

static bool writeFile(const char* path, const ByteArray& data)
{
    FILE* file = std::fopen(path, "wb");
    if (!file) {
        return false;
    }
    size_t written = std::fwrite(data.constData(), 1, data.size(), file);
    return std::fclose(file) == 0 && written == data.size();
}

//! The rest of a project the desktop app writes (NotationProject::writeProject and MscSaver): the thumbnail, the
//! audio settings (mixer, solo and mute) and the view settings, of the score and of each part. The score's audio
//! settings are the mixer's (ProjectAudioSettings::write, leveaudiosettings.cpp), and each part's its own mute and
//! solo (NotationSoloMuteState::write, item L7). The engine has no view state yet and cannot draw the thumbnail, so
//! these are the opened file's own, written back as they were (a part's from its folder in that file: the save may
//! have numbered the parts anew). A score imported from another format has none of those.
static void writeProjectExtras(MscWriter& writer)
{
    ByteArray audio = leve::playbackAudioSettingsToWrite();
    if (!audio.empty()) {
        writer.writeAudioSettingsJsonFile(audio);
    }
    std::unique_ptr<MscReader> reader;
    if (!s_openedFile.empty()) {
        MscReader::Params params;
        params.filePath = s_openedFile;
        params.mode = mscIoModeBySuffix(io::suffix(s_openedFile));
        reader = std::make_unique<MscReader>(params);
        if (!reader->open()) {
            reader = nullptr;
        }
    }
    if (reader) {
        ByteArray thumbnail = reader->readThumbnailFile();
        if (!thumbnail.empty()) {
            writer.writeThumbnailFile(thumbnail);
        }
        ByteArray view = reader->readViewSettingsJsonFile();
        if (!view.empty()) {
            writer.writeViewSettingsJsonFile(view);
        }
    }
    //! Each part's view settings, then its mute and solo
    for (const Excerpt* excerpt : s_score->excerpts()) {
        const io::path_t prefix = u"Excerpts/" + excerpt->fileName() + u"/";
        auto folder = s_partFolders.find(excerpt);
        if (reader && folder != s_partFolders.end() && !folder->second.empty()) {
            ByteArray partView = reader->readViewSettingsJsonFile(u"Excerpts/" + folder->second + u"/");
            if (!partView.empty()) {
                writer.writeViewSettingsJsonFile(partView, prefix);
            }
        }
        ByteArray partAudio = leve::playbackAudioSettings().writePart(excerpt);
        if (!partAudio.empty()) {
            writer.writeAudioSettingsJsonFile(partAudio, prefix);
        }
    }
}

//! Writes the open score at `path`, as the desktop app's writer for the format does (File > Save, Save as and
//! Export; the writers each module registers, and NotationProject::saveScore for MuseScore's own files):
//!   "mscz": a MuseScore file.
//!   "mscx": an uncompressed MuseScore folder; `path` is <folder>/<name>.mscx, and the folder is made anew.
//!   "musicxml" (or "xml") and "mxl": MusicXML, uncompressed or compressed. `option` and `option2` are the export
//!       dialog's "Layout" choice as the desktop stores it: export the layout (1 or 0), and which breaks
//!       (0 all, 1 manually added only, 2 none) when the layout is not exported.
//!   "mid": a MIDI file. `option` is "Expand repeats" and `option2` "Export RPNs" (1 or 0).
//!   "mei": MEI (MeiWriter::write). `option` is "Include page and system breaks" and `option2` "Use MuseScore
//!       element IDs" (1 or 0).
//!   "lrc": the lyrics with their times (LRCWriter::write). `option` is "LRC enhanced format" (1 or 0).
//!   "brf": Braille (BrailleWriter::write).
//!   "mnx": MNX's JSON (NotationMnxWriter::write). `option` is "JSON indent" (-1 for no line breaks), and
//!       `option2` "Export beams" (bit 0) and "Export rest positions" (bit 1).
//! Returns 1 when the file was written.
int leve_export(const char* path, const char* format, int option, int option2)
{
    if (!s_score) {
        return 0;
    }
    const std::string kind = format;

    if (kind == "mscz" || kind == "mscx") {
        ByteArray data;
        io::Buffer buffer(&data);
        MscWriter::Params params;
        params.filePath = io::path_t(path);
        params.mode = kind == "mscz" ? MscIoMode::Zip : MscIoMode::Dir;
        if (params.mode == MscIoMode::Zip) {
            buffer.open(io::IODevice::WriteOnly);
            params.device = &buffer;
        }
        MscWriter writer(params);
        if (!writer.open()) {
            return 0;
        }
        bool ok = s_project->writeMscz(writer, false);
        if (ok) {
            writeProjectExtras(writer);
        }
        writer.close();
        if (!ok || writer.hasError()) {
            return 0;
        }
        return params.mode == MscIoMode::Zip ? (writeFile(path, data) ? 1 : 0) : 1;
    }

    auto writer = s_writers.find(kind);
    if (writer == s_writers.end()) {
        return 0;
    }
    ByteArray data;
    io::Buffer buffer(&data);
    buffer.open(io::IODevice::WriteOnly);
    const bool ok = writer->second(kind, &buffer, option, option2);
    buffer.close();
    return ok && writeFile(path, data) ? 1 : 0;
}

//! Saves the open score as .mscz at `path` (leve_export with "mscz"). Returns 1 on success.
//! The tools use it to save an imported score and open it again, as the desktop app's own "import, save,
//! export" does (compare-musicxml.mjs --imports).
int leve_save_mscz(const char* path)
{
    return leve_export(path, "mscz", 0, 0);
}

//! Which font file the engine measures a family and style with, as JSON: {"file": "fonts/edwin/Edwin-Bold.otf",
//! "bold": true, "italic": false, "substituted": false}. "bold" and "italic" say what the file itself is, and
//! "substituted" that the family doesn't exist and this is the default font. `type` is the font's "type" in
//! the draw commands. The page draws with the same file.
//! The caller frees the result with leve_free.
char* leve_font_file(const char* family, int bold, int italic, int type)
{
    if (!s_fontProvider) {
        return nullptr;
    }

    leve::LeveFontProvider::Resolved r = s_fontProvider->resolve(String::fromUtf8(family), bold != 0, italic != 0,
                                                                      static_cast<Font::Type>(type));
    std::string file = r.path.toStdString();
    if (file.rfind(":/", 0) == 0) {
        file = file.substr(2);
    }
    std::string json = "{\"file\": \"" + file + "\", \"bold\": " + (r.bold ? "true" : "false")
                       + ", \"italic\": " + (r.italic ? "true" : "false")
                       + ", \"substituted\": " + (r.substituted ? "true" : "false") + "}";
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.c_str(), json.size() + 1);
    return out;
}

static char* copyString(const std::string& text)
{
    char* out = static_cast<char*>(std::malloc(text.size() + 1));
    std::memcpy(out, text.c_str(), text.size() + 1);
    return out;
}

//! Playback (leveplayback.h). The page loads the audio engine (the web prototype's MuseAudio.js, in an
//! AudioWorklet) at the first "play", and links it to this engine with a MessagePort: Module.main_worker_rpcSend
//! posts to it, and what comes from it goes to Module.main_worker_rpcListen, then leve_play_pump.
//! Returns 1 when this side is ready to talk to the audio engine.
int leve_play_init()
{
    leve::playbackInit();
    return 1;
}

//! The page's audio output is open, with this sample rate and block size, and the sound font is in the audio engine.
void leve_play_start(double sampleRate, int samplesPerChannel)
{
    leve::playbackStart(sampleRate, samplesPerChannel);
    leve::playbackPump();
}

//! "play" (play, pause or resume, as MuseScore's Space), "stop", "rewind", "seek" (seconds), "tempo" (1 is 100%),
//! and the settings and the loop (leveplayback.h).
void leve_play_command(const char* command, double value)
{
    leve::playbackCommand(s_score, command, value);
    leve::playbackPump();
}

//! File > Export of an audio format (leveplayback.h, playbackExportAudio). Returns the export's id, or 0. The video
//! export (item L6g) asks for its AAC with seconds of silence before and after.
int leve_play_export(const char* path, int type, int sampleRate, int sampleFormat, int bitRate, int block, double leadingSec,
                     double trailingSec)
{
    const int id = leve::playbackExportAudio(s_score, path, type, sampleRate, sampleFormat, bitRate, block, leadingSec, trailingSec);
    leve::playbackPump();
    return id;
}

//! File > Export > MP4 video (item L6g, leveplayback.h): the open score laid out as the video shows it, and what its
//! frames show, as JSON; null when it cannot. flexible: "Reflow to fit video resolution". The caller frees the
//! result with leve_free.
char* leve_video_begin(int flexible, int width, int height, int fps, double leadingSec, double trailingSec)
{
    const std::string json = leve::videoBegin(s_score, flexible != 0, width, height, fps, leadingSec, trailingSec);
    return json.empty() ? nullptr : copyString(json);
}

//! The open score as it was before leve_video_begin.
void leve_video_end()
{
    leve::videoEnd();
}

//! Cancel in the audio export's progress.
void leve_play_export_abort()
{
    leve::playbackAbortExport();
    leve::playbackPump();
}

//! The score that plays is closed, with no other opened in its place.
void leve_play_reset()
{
    leve::playbackScoreClosing();
}

void leve_play_pump()
{
    leve::playbackPump();
}

//! The playback state as JSON: {"started", "loaded", "status": "stopped" | "paused" | "running", "secs", "total",
//! "tick", "measure", "beat", "bpm", "multiplier", "cursor": {"page", "x", "y", "w", "h"}, "loop", "metronome",
//! "countIn", "repeats", "chordSymbols", "loopIn" and "loopOut": {"page", "x", "y", "h", "size", "line"}}. The cursor
//! is there while it plays, the loop markers while the loop is on, in the units of the draw commands, inside their
//! page. The caller frees the result with leve_free.
char* leve_play_state()
{
    return copyString(leve::playbackState(s_score));
}

//! The notes the open score plays (what the audio engine is sent) and the articulation profiles as they were read,
//! as JSON, for tools/leve/check-playback.mjs. Needs no audio. The caller frees the result with leve_free.
char* leve_play_dump()
{
    return copyString(leve::playbackDump(s_score));
}

//! The SoundFont programs the open score's tracks may ask for (leveplayback.h), so the page downloads only those
//! parts of the sound font. Needs no audio. The caller frees the result with leve_free.
char* leve_play_sounds()
{
    return copyString(leve::playbackSounds(s_score));
}

//! Where the playback cursor is when the open score plays the tick `tick` (a tick of the score, not of the
//! playback with its repeats): {"cursor": {"page", "x", "y", "w", "h"}}, for the tools. Needs no audio.
//! The caller frees the result with leve_free.
char* leve_play_cursor(int tick)
{
    return copyString(leve::playbackCursor(s_score, tick));
}

//! The mixer panel's channels (leveplayback.h, playbackMixer), as JSON. Needs no audio. The caller frees the result
//! with leve_free.
char* leve_mixer()
{
    return copyString(leve::playbackMixer(s_score));
}

//! A change made in the mixer panel (leveplayback.h, playbackMixerSet). Returns 1 when the channel is the score's.
int leve_mixer_set(const char* channel, const char* field, double value)
{
    const bool ok = leve::playbackMixerSet(s_score, channel, field, value);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! A track's new sound chosen in the mixer panel (leveplayback.h, playbackMixerSound). Returns 1 when the channel is
//! one of the score's tracks.
int leve_mixer_sound(const char* channel, const char* font, int bank, int program, const char* presetName)
{
    const bool ok = leve::playbackMixerSound(s_score, channel, font, bank, program, presetName);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! Whether changing the sound of a track in the mixer panel takes sound flags away (leveplayback.h,
//! playbackMixerSoundFlags): 1 or 0.
int leve_mixer_sound_flags(const char* channel)
{
    return leve::playbackMixerSoundFlags(s_score, channel) ? 1 : 0;
}

//! An effect slot changed in the mixer panel (leveplayback.h, playbackMixerFx). Returns 1 when it could be made.
int leve_mixer_fx(const char* channel, const char* slots, int order, const char* effect, int active)
{
    const bool ok = leve::playbackMixerFx(s_score, channel, slots, order, effect, active);
    leve::playbackPump();
    return ok ? 1 : 0;
}

//! The page shows the mixer's meters (1) or not (0) (leveplayback.h, playbackMeters).
void leve_mixer_meters(int on)
{
    leve::playbackMeters(on != 0);
    leve::playbackPump();
}

//! The open score's audiosettings.json as it would be saved, or an empty text when none would be. The page keeps it
//! for a score whose mixer changed, to give it back with leve_mixer_restore when it opens the score again. The
//! caller frees the result with leve_free.
char* leve_mixer_settings()
{
    const ByteArray json = leve::playbackAudioSettingsToWrite();
    return copyString(std::string(json.constChar(), json.size()));
}

//! Right after leve_open: the mixer kept by the page for this score, in place of the file's.
void leve_mixer_restore(const char* json)
{
    leve::playbackRestoreAudioSettings(ByteArray(json, std::strlen(json)));
}

//! The data files playing reads, as a JSON array of paths under /res. The caller frees the result with leve_free.
char* leve_play_files()
{
    return copyString(leve::playbackFiles());
}

void leve_free(char* p)
{
    std::free(p);
}
}

int main()
{
    return 0;
}
