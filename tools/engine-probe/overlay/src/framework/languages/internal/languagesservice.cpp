/*
 * SPDX-License-Identifier: GPL-3.0-only
 * MuseScore-CLA-applies
 *
 * MuseScore
 * Music Composition & Notation
 *
 * Copyright (C) 2025 MuseScore Limited and others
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
#include "languagesservice.h"

#include <QBuffer>
#include <QCryptographicHash>
#include <QDir>
#include <QFile>
#include <QGuiApplication>
#include <QJsonDocument>
#include <QJsonObject>
#include <QJsonParseError>
#include <QQmlEngine>
#include <QRegularExpression>
#include <QTranslator>

#include <cstring>
#include <set>
#include <string_view>

#include "languageserrors.h"

#include "multiwindows/resourcelockguard.h"

#include "global/io/buffer.h"
#include "global/serialization/zipreader.h"
#include "global/translation.h"
#include "global/log.h"

using namespace Qt::Literals::StringLiterals;

using namespace muse;
using namespace muse::languages;
using namespace muse::network;

static const QStringList LANGUAGE_RESOURCE_NAMES = {
    "musescore",
    "instruments"
};

static const std::string LANGUAGES_RESOURCE_NAME("LANGUAGES");

#ifdef Q_OS_WASM
//! parity overlay: on the web the app's IFileSystem is MemFileSystem, which holds only the files the
//! app wrote itself and cannot list a directory. The page puts languages.json and the .qm files of the
//! user's language into Emscripten's file system before main() (distr/localefiles.js), where Qt's own
//! file classes read them, as QTranslator::load does below; so they are read the same way here.
static RetVal<ByteArray> readWebLocaleFile(const io::path_t& path)
{
    QFile file(path.toQString());
    if (!file.open(QIODevice::ReadOnly)) {
        return RetVal<ByteArray>::make_ret(Ret::Code::UnknownError);
    }
    return RetVal<ByteArray>::make_ok(ByteArray::fromQByteArray(file.readAll()));
}

static RetVal<io::paths_t> scanWebLocaleFiles(const io::path_t& dirPath, const QString& filter)
{
    io::paths_t paths;
    const QDir dir(dirPath.toQString());
    for (const QString& name : dir.entryList({ filter }, QDir::Files, QDir::Name)) {
        paths.push_back(io::path_t(dir.filePath(name)));
    }
    return RetVal<io::paths_t>::make_ok(paths);
}

#endif

//! parity overlay (item 3d of docs/PARIDADE.md): this build is published under another name, Notavia, and
//! must not present itself as MuseScore Studio (a trademark of MuseScore Limited). The texts that name the
//! running program ("Would you like to restart MuseScore Studio now?") say Notavia instead, in every
//! language. The ones that name a file format ("MuseScore file"), the program that saved a file ("This
//! file was saved using a newer version of MuseScore Studio", "MuseScore Studio version:"), a style, a font
//! or a sound ("Legacy MuseScore", "MuseScore Basic"), or the MuseScore.com and MuseScore.org sites stay
//! as they are: they are true of this program too, and they let the user find the original.
//!
//! The texts keep their source and their translations, so every language still finds its translation; this
//! translator, installed after all the others, so asked first, takes the translation they give (or the
//! source text, when none does) and puts the new name in place of "MuseScore Studio". Translations inflect
//! or abbreviate the name ("MuseScore Studiót", "MuseScoru studiu", "Musescore", "MuseScore &Studio"), so
//! the whole name with its endings is replaced. Every text goes through QCoreApplication::translate, also
//! the Qt Designer forms (the tooltip of Format > Style > Score), which muse::qtrc alone would not reach.
//! The list is every source text of the tag's share/locale/musescore_en.ts that names the program.
namespace {
const QString NOTAVIA_PRODUCT_NAME = u"Notavia"_s;

class ProductNameTranslator : public QTranslator
{
public:
    void setSources(std::vector<QTranslator*> sources)
    {
        m_sources = std::move(sources);
    }

    bool isEmpty() const override
    {
        return false;
    }

    QString translate(const char* context, const char* sourceText, const char* disambiguation, int n) const override
    {
        if (!context || !sourceText || !std::strstr(sourceText, "MuseScore") || !namesTheProgram(context, sourceText)) {
            return QString(); // not ours: QCoreApplication asks the next translator
        }

        QString text;
        // In the order QCoreApplication asks them: the last installed first
        for (auto it = m_sources.rbegin(); it != m_sources.rend() && text.isNull(); ++it) {
            text = (*it)->translate(context, sourceText, disambiguation, n);
        }
        if (text.isNull()) {
            text = QString::fromUtf8(sourceText);
        }

        static const QRegularExpression name(uR"(Muse[Ss]cor\w*(?:\s+&?[Ss]tudi\w*)?)"_s,
                                             QRegularExpression::UseUnicodePropertiesOption);
        return text.replace(name, NOTAVIA_PRODUCT_NAME);
    }

private:
    static bool namesTheProgram(const char* context, const char* sourceText)
    {
        static const std::set<std::pair<std::string_view, std::string_view> > TEXTS = {
            { "EditStyleBase", "MuseScore Studio will change the style to suit the font better" },
            { "action", "&About MuseScore Studio…" },
            { "appshell", "MuseScore Studio" },
            { "appshell", "Would you like to restart MuseScore Studio now?" },
            { "appshell", "MuseScore Studio needs to be restarted for these changes to take effect." },
            { "appshell/about", "About MuseScore Studio" },
            { "appshell/gettingstarted", "Welcome to MuseScore Studio" },
            { "appshell/welcome", "What’s new in MuseScore Studio" },
            { "diagnostics", "This will create a .zip file with information about your MuseScore Studio setup to help "
              "developers diagnose any problems you are having. You can inspect the contents of this file before sending it to anyone." },
            { "iex_midi", "MuseScore Studio instrument" },
            { "palette", "MuseScore Studio may not be able to load this drumset file." },
            { "preferences", "Show welcome screen when MuseScore Studio launches" },
            { "preferences", "The selected audio driver does not have any available audio devices. MuseScore Studio will use "
              "the default audio driver instead. To use %1, ensure your hardware is set up correctly, then restart MuseScore Studio "
              "and try again." },
            { "project", "This file contains errors that could cause MuseScore Studio to malfunction. Please fix those at the "
              "earliest, to prevent crashes and further corruptions." },
            { "project", "This file contains errors that could cause MuseScore Studio to malfunction." },
            { "project", "This file could not be opened. Please make sure that MuseScore Studio has permission to read this file." },
            { "project/migration", "Please note: score layouts will be affected by improvements to MuseScore Studio" },
        };
        return TEXTS.count({ std::string_view(context), std::string_view(sourceText) }) > 0;
    }

    std::vector<QTranslator*> m_sources;
};

ProductNameTranslator* productNameTranslator()
{
    static ProductNameTranslator* translator = new ProductNameTranslator();
    return translator;
}

//! After the language's own translators, so it is asked first (QCoreApplication::installTranslator puts
//! the newest in front).
void installProductNameTranslator(const std::vector<QTranslator*>& sources)
{
    ProductNameTranslator* translator = productNameTranslator();
    qApp->removeTranslator(translator);
    translator->setSources(sources);
    qApp->installTranslator(translator);
}
}

void LanguagesService::init()
{
    TRACEFUNC;

    fileSystem()->makePath(configuration()->languagesUserAppDataPath());

    loadLanguages();

    // Also when no language loads: then the source texts get the new name
    installProductNameTranslator({});

    ValCh<QString> languageCode = configuration()->currentLanguageCode();
    setCurrentLanguage(languageCode.val);

    // Remember the active language code so the "Restart required" text can go away if the language
    // is changed and later reverted in the same session. Cannot use m_currentLanguage.code
    // because m_currentLanguage holds the effective language: if the language code is "system",
    // m_currentLanguage will hold "en-us" for example (whatever the system is set to).
    QString activeLanguageCode = languageCode.val;
    languageCode.ch.onReceive(this, [this, activeLanguageCode](const QString& newLanguageCode) {
        //! NOTE To change the language at the moment, a restart is required
        m_restartRequiredToApplyLanguage = newLanguageCode != activeLanguageCode;
        m_restartRequiredToApplyLanguageChanged.send(m_restartRequiredToApplyLanguage);
    });

    m_inited = true;
}

const LanguagesHash& LanguagesService::languages() const
{
    return m_languagesHash;
}

Language LanguagesService::language(const QString& languageCode) const
{
    QString effectiveLanguageCode = this->effectiveLanguageCode(languageCode);
    if (effectiveLanguageCode.isEmpty()) {
        return {};
    }

    if (effectiveLanguageCode == PLACEHOLDER_LANGUAGE_CODE) {
        return m_placeholderLanguage;
    }

    return m_languagesHash[effectiveLanguageCode];
}

const Language& LanguagesService::currentLanguage() const
{
    return m_currentLanguage;
}

async::Notification LanguagesService::currentLanguageChanged() const
{
    return m_currentLanguageChanged;
}

const Language& LanguagesService::placeholderLanguage() const
{
    return m_placeholderLanguage;
}

bool LanguagesService::hasPlaceholderLanguage() const
{
    for (const QString& resourceName : LANGUAGE_RESOURCE_NAMES) {
        if (!fileSystem()->exists(configuration()->builtinLanguageFilePath(resourceName, PLACEHOLDER_LANGUAGE_CODE))) {
            return false;
        }
    }

    return true;
}

void LanguagesService::loadLanguages()
{
    TRACEFUNC;

    RetVal<ByteArray> languagesJson;
#ifdef Q_OS_WASM
    languagesJson = readWebLocaleFile(configuration()->builtinLanguagesJsonPath());
#else
    {
        mi::ReadResourceLockGuard lock_guard(multiwindowsProvider(), LANGUAGES_RESOURCE_NAME);
        languagesJson = fileSystem()->readFile(configuration()->builtinLanguagesJsonPath());
    }
#endif
    if (!languagesJson.ret) {
        LOGE() << "Failed to read languages.json: " << languagesJson.ret.toString();
        return;
    }

    QJsonParseError err;
    QJsonDocument jsonDoc = QJsonDocument::fromJson(languagesJson.val.toQByteArrayNoCopy(), &err);
    if (err.error != QJsonParseError::NoError || !jsonDoc.isObject()) {
        LOGE() << "Failed to parse languages.json: " << err.errorString();
        return;
    }

    QJsonObject languagesObject = jsonDoc.object();
    for (auto it = languagesObject.begin(); it != languagesObject.end(); ++it) {
        Language lang;
        lang.code = it.key();
        lang.name = it.value().toString();

        m_languagesHash.insert(it.key(), lang);
    }

    m_placeholderLanguage.code = PLACEHOLDER_LANGUAGE_CODE;
    m_placeholderLanguage.name = "«Placeholder translations»";
}

void LanguagesService::setCurrentLanguage(const QString& languageCode)
{
    TRACEFUNC;

    QString effectiveLanguageCode = this->effectiveLanguageCode(languageCode);
    if (effectiveLanguageCode.isEmpty()) {
        LOGE() << "Unsupported language code: " << languageCode;
        return;
    }

    if (effectiveLanguageCode == m_currentLanguage.code) {
        return;
    }

    Language& lang = languageCode == PLACEHOLDER_LANGUAGE_CODE
                     ? m_placeholderLanguage
                     : m_languagesHash[effectiveLanguageCode];

    if (!lang.isLoaded()) {
        loadLanguage(lang);
    }

    productNameTranslator()->setSources({}); // parity overlay: before the translators it asks go

    for (QTranslator* t : m_translators) {
        qApp->removeTranslator(t);
        delete t;
    }
    m_translators.clear();
    m_translators.reserve(lang.files.size());

    for (const io::path_t& file : lang.files) {
        QTranslator* translator = new QTranslator();
        bool ok = translator->load(file.toQString());
        if (ok) {
            qApp->installTranslator(translator);
            m_translators.push_back(translator);
        } else {
            LOGE() << "Error loading translator " << file.toQString();
            delete translator;
        }
    }

    installProductNameTranslator(m_translators); // parity overlay: the name Notavia (see above)

    QLocale locale(lang.code);
    QLocale::setDefault(locale);
    qApp->setLayoutDirection(locale.textDirection());

    lang.direction = locale.textDirection();

    // Currently, no need to retranslate the UI on language change, because we require restart

    m_currentLanguage = lang;
    m_currentLanguageChanged.notify();
}

QString LanguagesService::effectiveLanguageCode(QString languageCode) const
{
    languageCode.replace(u'-', u'_');

    auto tryCode = [this](const QString& code) -> QString {
        if (m_languagesHash.contains(code)) {
            return code;
        }

        static const std::map<QString, QString> SPECIAL_CASES {
            { u"ca_valencia"_s, u"ca@valencia"_s },
            { u"ca_ES_valencia"_s, u"ca@valencia"_s },
            { u"en_AU"_s, u"en_GB"_s },
            { u"en_NZ"_s, u"en_GB"_s },
            { u"en"_s, u"en_US"_s },
            { u"hi"_s, u"hi_IN"_s },
            { u"mn"_s, u"mn_MN"_s },
            { u"zh"_s, u"zh_CN"_s }
        };

        auto it = SPECIAL_CASES.find(code);
        if (it != SPECIAL_CASES.cend()) {
            return it->second;
        }

        // Not found
        return QString();
    };

    if (languageCode.isEmpty() || languageCode == SYSTEM_LANGUAGE_CODE) {
        const QStringList systemLanguages = QLocale::system().uiLanguages();
        LOGI() << "System languages: " << systemLanguages;

        for (QString code : systemLanguages) {
            code.replace(u'-', u'_');

            // Prefer Swedish (Modern) over Swedish (Traditional)
            // when using system language.
            if (code == u"sv_SE"_s) {
                code = u"sv"_s;
            }

            code = tryCode(code);
            if (!code.isEmpty()) {
                return code;
            }
        }

        // Not found
        return QString();
    }

    if (languageCode == PLACEHOLDER_LANGUAGE_CODE) {
        return languageCode;
    }

    return tryCode(languageCode);
}

Ret LanguagesService::loadLanguage(Language& lang)
{
    io::path_t languagesAppDataPath = configuration()->languagesAppDataPath();
    io::path_t languagesUserAppDataPath = configuration()->languagesUserAppDataPath();

    QString languageSuffix = QString("_%1.qm").arg(lang.code);

    std::string filter = ("*" + languageSuffix).toStdString();

#ifdef Q_OS_WASM
    RetVal<io::paths_t> appFilePaths = scanWebLocaleFiles(languagesAppDataPath, QString::fromStdString(filter));
#else
    RetVal<io::paths_t> appFilePaths = fileSystem()->scanFiles(languagesAppDataPath, { filter });
#endif
    if (!appFilePaths.ret) {
        LOGE() << "Failed to scan files for language " << lang.code << ": " << appFilePaths.ret.toString();
        return appFilePaths.ret;
    }

    for (const io::path_t& appFilePath : appFilePaths.val) {
        io::path_t filename = io::filename(appFilePath);
        io::path_t userFilePath = languagesUserAppDataPath.appendingComponent(filename);

        QFileInfo appFileInfo(appFilePath.toQString());
        QFileInfo userFileInfo(userFilePath.toQString());
        bool useUserPath = userFileInfo.exists() && userFileInfo.lastModified() > appFileInfo.lastModified();

        QString resourceName = filename.toQString().chopped(languageSuffix.size());
        lang.files[resourceName] = useUserPath ? userFilePath : appFilePath;
    }

    for (const QString& resourceName : LANGUAGE_RESOURCE_NAMES) {
        if (!lang.files.contains(resourceName)) {
            LOGE() << "Could not find resource " << resourceName << " for language " << lang.code;
            return muse::make_ret(muse::Ret::Code::InternalError);
        }
    }

    return muse::make_ok();
}

Progress LanguagesService::update(const QString& languageCode)
{
    QString effectiveLanguageCode = this->effectiveLanguageCode(languageCode);
    IF_ASSERT_FAILED(!effectiveLanguageCode.isEmpty()) {
        return {};
    }

    auto progressIt = m_updateOperationsHash.find(effectiveLanguageCode);
    if (progressIt != m_updateOperationsHash.end()) {
        return progressIt.value();
    }

    Language& lang = m_languagesHash[effectiveLanguageCode];
    if (!lang.isLoaded()) {
        loadLanguage(lang);
    }

    auto finishProgress = [this, effectiveLanguageCode](const Ret& ret) {
        m_updateOperationsHash[effectiveLanguageCode].finish(ret);
        m_updateOperationsHash.remove(effectiveLanguageCode);
    };

    auto updateFinished = [this, effectiveLanguageCode, finishProgress](const muse::Ret& ret) {
        if (ret) {
            m_restartRequiredToApplyLanguage = true;
            m_restartRequiredToApplyLanguageChanged.send(m_restartRequiredToApplyLanguage);
        }

        finishProgress(ret);
    };

    auto updateCheckFinished = [this, effectiveLanguageCode, updateFinished, finishProgress](const muse::RetVal<bool>& res) {
        if (!res.ret) {
            finishProgress(res.ret);
            return;
        }

        if (!res.val) {
            finishProgress(make_ret(Err::AlreadyUpToDate));
            return;
        }

        updateLanguage(effectiveLanguageCode, updateFinished);
    };

    if (!m_networkManager) {
        m_networkManager = networkManagerCreator()->makeNetworkManager();
    }

    Progress& progress = m_updateOperationsHash[effectiveLanguageCode];
    progress.start();
    progress.progress(0, 0, muse::trc("global", "Checking for updates…"));

    checkUpdateAvailable(effectiveLanguageCode, updateCheckFinished);

    return progress;
}

bool LanguagesService::restartRequiredToApplyLanguage() const
{
    return m_restartRequiredToApplyLanguage;
}

async::Channel<bool> LanguagesService::restartRequiredToApplyLanguageChanged() const
{
    return m_restartRequiredToApplyLanguageChanged;
}

void LanguagesService::checkUpdateAvailable(const QString& languageCode, std::function<void(const RetVal<bool>&)> finished)
{
    auto buff = std::make_shared<QBuffer>();
    RetVal<Progress> progress = m_networkManager->get(configuration()->languagesUpdateUrl().toString(), buff);
    if (!progress.ret) {
        finished(RetVal<bool>::make_ret(progress.ret));
        return;
    }

    progress.val.finished().onReceive(this, [this, languageCode, buff, finished](const ProgressResult& res) {
        if (!res.ret) {
            finished(RetVal<bool>::make_ret(res.ret));
            return;
        }

        QJsonParseError err;
        QJsonDocument jsonDoc = QJsonDocument::fromJson(buff->data(), &err);
        if (err.error != QJsonParseError::NoError || !jsonDoc.isObject()) {
            finished(RetVal<bool>::make_ret(make_ret(Err::ErrorParseConfig)));
            return;
        }

        QJsonObject languageObject = jsonDoc.object().value(languageCode).toObject();
        const Language& language = m_languagesHash[languageCode];

        bool shouldUpdate = false;

        for (const QString& resource : LANGUAGE_RESOURCE_NAMES) {
            RetVal<QString> hash = fileHash(language.files[resource]);
            QString latestHash = languageObject.value(resource).toObject().value("hash").toString();

            if (!hash.ret || hash.val != latestHash) {
                shouldUpdate = true;
                break;
            }
        }

        finished(RetVal<bool>::make_ok(shouldUpdate));
    });
}

void LanguagesService::updateLanguage(const QString& languageCode, std::function<void(const Ret&)> finished)
{
    auto qbuff = std::make_shared<QBuffer>();
    QUrl url = configuration()->languageFileServerUrl(languageCode);
    RetVal<Progress> downloadProgress = m_networkManager->get(url, qbuff);
    if (!downloadProgress.ret) {
        finished(make_ret(Err::ErrorDownloadLanguage));
        return;
    }

    m_updateOperationsHash[languageCode].progress(0, 0, muse::trc("global", "Downloading…"));

    downloadProgress.val.progressChanged().onReceive(this, [this, languageCode](int64_t current, int64_t total, const std::string&) {
        m_updateOperationsHash[languageCode].progress(current, total, muse::trc("global", "Downloading…"));
    });

    downloadProgress.val.finished().onReceive(this, [this, languageCode, qbuff, finished](const ProgressResult& res) {
        if (!res.ret) {
            finished(make_ret(Err::ErrorDownloadLanguage));
            return;
        }

        m_updateOperationsHash[languageCode].progress(0, 0, muse::trc("global", "Unpacking…"));

        Ret ret = unpackAndWriteLanguage(qbuff->data());
        finished(ret);
    });
}

Ret LanguagesService::unpackAndWriteLanguage(const QByteArray& zipData)
{
    TRACEFUNC;

    ByteArray ba = ByteArray::fromQByteArrayNoCopy(zipData);
    io::Buffer buff(&ba);
    ZipReader zipReader(&buff);

    {
        mi::WriteResourceLockGuard lock_guard(multiwindowsProvider(), LANGUAGES_RESOURCE_NAME);

        for (const auto& info : zipReader.fileInfoList()) {
            io::path_t userFilePath = configuration()->languagesUserAppDataPath().appendingComponent(info.filePath);
            Ret ret = fileSystem()->writeFile(userFilePath, zipReader.fileData(info.filePath.toStdString()));
            if (!ret) {
                return make_ret(Err::ErrorWriteLanguage);
            }
        }
    }

    return make_ok();
}

RetVal<QString> LanguagesService::fileHash(const io::path_t& path) const
{
    RetVal<ByteArray> fileBytes;
    {
        mi::ReadResourceLockGuard lock_guard(multiwindowsProvider(), LANGUAGES_RESOURCE_NAME);
        fileBytes = fileSystem()->readFile(path);
    }
    if (!fileBytes.ret) {
        return fileBytes.ret;
    }

    QCryptographicHash hasher(QCryptographicHash::Sha1);
    hasher.reset();
    hasher.addData(fileBytes.val.toQByteArrayNoCopy());
    return RetVal<QString>::make_ok(QString(hasher.result().toHex()));
}
