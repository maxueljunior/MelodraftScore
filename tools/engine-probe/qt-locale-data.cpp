// Item 7f of docs/PARIDADE.md: the language the web app picks from the browser's languages.
//
// The app picks its language from QLocale::system().uiLanguages() (LanguagesService::effectiveLanguageCode).
// On the web, Qt's system locale gives navigator.languages (qlocale_wasm.cpp), and QLocale::uiLanguages() adds
// to them the equivalent forms and the truncations of each one (likely subtags, CLDR). The page must download the
// translation of that language before the app starts (distr/localefiles.js), so it does the same in JavaScript,
// with Qt's own tables, which this program writes out.
//
// Built against the Qt 6.10.2 of the image parity-wasm:1 (gcc_64), with qlocale_data_p.h from the same Qt's
// sources (it is not installed). See make-qt-locale-data.sh.
//
//   qt-locale-data dump                 the tables, as JSON
//   qt-locale-data ui <lang>[,<lang>]    QLocale::system().uiLanguages() when the system's languages are these, as
//                                        Qt for WebAssembly gives them (navigator.languages), one per line
#include <QtCore/QCoreApplication>
#include <QtCore/QLocale>
#include <QtCore/QStringList>
#include <QtCore/QVariant>
#include <QtCore/private/qlocale_p.h>

#include "qlocale_data_p.h"

#include <cstdio>
#include <string>

namespace {

// As qlocale_wasm.cpp: the languages are navigator.languages, the fallback locale is the first of them
class WebSystemLocale : public QSystemLocale
{
public:
    explicit WebSystemLocale(QStringList languages)
        : m_languages(std::move(languages)) {}

    QVariant query(QueryType type, QVariant&&) const override
    {
        if (type == QSystemLocale::UILanguages) {
            return QVariant(m_languages);
        }
        return QVariant();
    }

    QLocale fallbackLocale() const override
    {
        if (m_languages.isEmpty()) {
            return QLocale(u"en-US");
        }
        return QLocale(m_languages[0]);
    }

private:
    QStringList m_languages;
};

std::string code(AlphaCode c)
{
    if (!c.isValid()) {
        return "";
    }
    return std::string(c.decode().data());
}

void dump()
{
    std::printf("{\n\"languages\": [");
    for (size_t i = 0; i < languageCodeList.size(); ++i) {
        const LanguageCodeEntry& e = languageCodeList[i];
        std::printf("%s[\"%s\",\"%s\",\"%s\",\"%s\"]", i ? "," : "", code(e.part1).c_str(), code(e.part2B).c_str(),
                    code(e.part2T).c_str(), code(e.part3).c_str());
    }
    std::printf("],\n\"scripts\": [");
    const size_t scripts = (sizeof(script_code_list) - 1) / 4;
    for (size_t i = 0; i < scripts; ++i) {
        const unsigned char* c = script_code_list + 4 * i;
        std::printf("%s\"%.4s\"", i ? "," : "", reinterpret_cast<const char*>(c));
    }
    std::printf("],\n\"territories\": [");
    size_t t = 0;
    for (const unsigned char* c = territory_code_list; *c != 0 || t == 0; c += 3, ++t) {
        std::string s;
        for (int k = 0; k < 3 && c[k]; ++k) {
            s += char(c[k]);
        }
        std::printf("%s\"%s\"", t ? "," : "", s.c_str());
    }
    std::printf("],\n\"likely\": [");
    const size_t ids = std::size(likely_subtags);
    for (size_t i = 0; i < ids; ++i) {
        const QLocaleId& id = likely_subtags[i];
        std::printf("%s%u,%u,%u", i ? "," : "", unsigned(id.language_id), unsigned(id.script_id), unsigned(id.territory_id));
    }
    std::printf("],\n\"locales\": [");
    const size_t rows = std::size(locale_data) - 1; // trailing guard
    for (size_t i = 0; i < rows; ++i) {
        const QLocaleData& d = locale_data[i];
        std::printf("%s%u,%u,%u", i ? "," : "", unsigned(d.m_language_id), unsigned(d.m_script_id), unsigned(d.m_territory_id));
    }
    std::printf("],\n\"localeIndex\": [");
    for (size_t i = 0; i < std::size(locale_index); ++i) {
        std::printf("%s%u", i ? "," : "", unsigned(locale_index[i]));
    }
    std::printf("]\n}\n");
}
}

int main(int argc, char** argv)
{
    if (argc >= 2 && std::string(argv[1]) == "dump") {
        dump();
        return 0;
    }
    if (argc >= 2 && std::string(argv[1]) == "ui") {
        const QStringList languages = argc >= 3 ? QString::fromUtf8(argv[2]).split(u',', Qt::SkipEmptyParts) : QStringList();
        WebSystemLocale systemLocale(languages);
        for (const QString& name : QLocale::system().uiLanguages()) {
            std::printf("%s\n", name.toUtf8().constData());
        }
        return 0;
    }
    std::fprintf(stderr, "usage: qt-locale-data dump | ui <lang>[,<lang>...]\n");
    return 2;
}
