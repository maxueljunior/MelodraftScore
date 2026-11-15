/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The light version's engine: MuseScore Studio's engraving code, without Qt.
 * It opens a score, lays it out and returns what to draw on each page, as JSON draw commands.
 * The page is drawn by the web page, in TypeScript.
 */
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string>

#include "global/modularity/ioc.h"
#include "global/io/path.h"

#include "draw/bufferedpaintprovider.h"
#include "draw/painter.h"
#include "draw/utils/drawdatajson.h"
#include "draw/internal/fontprovider.h"
#include "draw/internal/fontsdatabase.h"
#include "draw/internal/fontsengine.h"

#include "engraving/engravingmodule.h"
#include "engraving/compat/scoreaccess.h"
#include "engraving/dom/masterscore.h"
#include "engraving/dom/page.h"
#include "engraving/infrastructure/localfileinfoprovider.h"
#include "engraving/infrastructure/mscio.h"
#include "engraving/infrastructure/mscreader.h"
#include "engraving/infrastructure/smufl.h"
#include "engraving/internal/engravingfontsprovider.h"
#include "engraving/rendering/iscorerenderer.h"
#include "engraving/rw/mscloader.h"
#include "engraving/style/defaultstyle.h"
#include "engraving/dom/stafftype.h"

#include "leveconfiguration.h"
#include "posixfilesystem.h"

using namespace muse;
using namespace muse::draw;
using namespace mu::engraving;

static const std::string MODULE = "leve";

static std::shared_ptr<leve::LeveConfiguration> s_configuration;
static std::shared_ptr<EngravingFontsProvider> s_engravingFonts;
static std::shared_ptr<FontsEngine> s_fontsEngine;
static EngravingModule* s_engravingModule = nullptr;
static MasterScore* s_score = nullptr;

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

    Smufl::init();
    s_engravingFonts->loadAllFonts();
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

    s_fontsEngine = std::make_shared<FontsEngine>(nullptr);
    ioc->registerExport<IFontsDatabase>(MODULE, new FontsDatabase());
    ioc->registerExport<IFontsEngine>(MODULE, s_fontsEngine);
    ioc->registerExport<IFontProvider>(MODULE, new FontProvider(nullptr));
    s_fontsEngine->init();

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

//! Opens and lays out a .mscz or .mscx file. Returns 1 on success.
int leve_open(const char* path)
{
    delete s_score;
    s_score = nullptr;

    io::path_t filePath(path);
    std::string suffix = io::suffix(filePath);
    if (!isMuseScoreFile(suffix)) {
        return 0;
    }

    MasterScore* score = compat::ScoreAccess::createMasterScoreWithBaseStyle(nullptr);
    score->setFileInfoProvider(std::make_shared<LocalFileInfoProvider>(filePath));

    MscReader::Params params;
    params.filePath = filePath;
    params.mode = mscIoModeBySuffix(suffix);

    MscReader reader(params);
    if (!reader.open()) {
        delete score;
        return 0;
    }

    MscLoader loader;
    Ret ret = loader.loadMscz(score, reader, nullptr, true);
    if (!ret) {
        delete score;
        return 0;
    }

    score->doLayout();
    s_score = score;
    return 1;
}

int leve_page_count()
{
    return s_score ? static_cast<int>(s_score->npages()) : 0;
}

//! One page's draw commands as JSON (UTF-8). The caller frees the result with leve_free.
char* leve_page_json(int page)
{
    if (!s_score || page < 0 || page >= leve_page_count()) {
        return nullptr;
    }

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

        renderer->paintScore(&painter, s_score, opt);
    }

    ByteArray json = DrawDataJson::toJson(provider->drawData(), false);
    char* out = static_cast<char*>(std::malloc(json.size() + 1));
    std::memcpy(out, json.constData(), json.size());
    out[json.size()] = 0;
    return out;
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
