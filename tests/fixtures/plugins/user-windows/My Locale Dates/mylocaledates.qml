// A user's plugin written for the light version's tests (item L10q16 of docs/LEVE.md): the texts of dates in the language
// as QML writes them: toLocaleString, toLocaleDateString, toLocaleTimeString, Qt.formatDate, Qt.formatTime and
// Qt.formatDateTime, with the locales of Qt.locale(), in the script and in the window's bindings. Each button writes
// its texts, one after the other with "~", as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Locale Dates"
    description: "Writes the texts of its dates in the language as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    pluginType: "dialog"
    width: 360
    height: 300

    property var out: []
    function put(key, f) { var v; try { v = f() } catch (e) { v = "ERR:" + e.message.split("\n")[0].split("<")[0] } out.push(key + "=" + v) }
    function local(y, m, d, h, mi, s, ms) { var q = new Date(2026, m, d, h, mi, s, ms); q.setFullYear(y); return q }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        Label {
            id: shown
            text: new Date(2026, 11, 15, 9, 30).toLocaleDateString()
        }
        Label {
            id: formed
            text: Qt.formatDateTime(new Date(2026, 11, 15, 9, 30), "ddd d MMM yyyy, hh:mm") + " | " + Qt.formatTime(new Date(2026, 11, 15, 9, 30)) + " | " + new Date(2026, 11, 15, 9, 30).toLocaleString(Qt.locale("it"), Locale.ShortFormat)
        }
        Button {
            text: "Data"
            onClicked: {
                out = []
                ;["en_US", "pt_BR", "es", "fr", "de", "ja", "zh_CN", "C"].forEach(function (n) {
                    var l = Qt.locale(n)
                    put(n + ".name", function () { return l.name })
                    ;[0, 1, 2].forEach(function (f) {
                        put(n + ".df" + f, function () { return l.dateFormat(f) })
                        put(n + ".tf" + f, function () { return l.timeFormat(f) })
                        put(n + ".dtf" + f, function () { return l.dateTimeFormat(f) })
                        var a = [], b = [], c = [], e = []
                        for (var i = 0; i < 12; i++) { a.push(l.monthName(i, f)); b.push(l.standaloneMonthName(i, f)) }
                        for (var j = 0; j < 7; j++) { c.push(l.dayName(j, f)); e.push(l.standaloneDayName(j, f)) }
                        put(n + ".mn" + f, function () { return a.join("|") })
                        put(n + ".smn" + f, function () { return b.join("|") })
                        put(n + ".dn" + f, function () { return c.join("|") })
                        put(n + ".sdn" + f, function () { return e.join("|") })
                    })
                    put(n + ".am", function () { return l.amText + "|" + l.pmText + "|" + l.zeroDigit })
                })
                ;["", "xx", "it_IT", "pt", "pt_PT", "en", "en_GB", "zh", "ja_JP", "de_AT", "fr_CA", "es_MX", "de-DE"].forEach(function (n) {
                    put("name[" + n + "]", function () { return Qt.locale(n).name + "|" + Qt.locale(n).dateFormat(1) + "|" + Qt.locale(n).timeFormat(0) })
                })
                put("default", function () { return Qt.locale().name })
                write()
            }
        }
        Button {
            text: "Go"
            onClicked: {
                out = []
                var dates = {
                    a: new Date(2026, 11, 15, 9, 30, 0),
                    b: new Date(1990, 0, 15, 12, 0, 0),
                    c: new Date(2026, 6, 4, 23, 5, 9, 45),
                    d: local(5, 0, 1, 0, 0, 7, 120),
                    e: local(-44, 2, 15, 12, 0, 0, 0),
                    f: new Date(NaN),
                    g: new Date(2026, 0, 1, 0, 0, 0),
                    h: new Date(2026, 0, 1, 12, 7, 3),
                    i: new Date("2026-12-15"),
                    j: local(12345, 4, 9, 18, 0, 0, 0),
                    k: local(0, 5, 1, 13, 0, 0, 0),
                    l: new Date(2026, 6, 15, 12, 0, 0)
                }
                Object.keys(dates).forEach(function (k) {
                    var d = dates[k]
                    put(k + ".ls", function () { return d.toLocaleString() })
                    put(k + ".lds", function () { return d.toLocaleDateString() })
                    put(k + ".lts", function () { return d.toLocaleTimeString() })
                    put(k + ".fd", function () { return Qt.formatDate(d) })
                    put(k + ".ft", function () { return Qt.formatTime(d) })
                    put(k + ".fdt", function () { return Qt.formatDateTime(d) })
                    put(k + ".str", function () { return Qt.formatDateTime(d, "yyyy yy yyyyy M MM MMM MMMM d dd ddd dddd H HH h hh m mm s ss z zz zzz AP ap Ap aP A a") })
                    put(k + ".iso", function () { return [Qt.formatDate(d, Qt.ISODate), Qt.formatTime(d, Qt.ISODate), Qt.formatDateTime(d, Qt.ISODate)].join("|") })
                    put(k + ".txt", function () { return [Qt.formatDate(d, Qt.TextDate), Qt.formatTime(d, Qt.TextDate), Qt.formatDateTime(d, Qt.TextDate)].join("|") })
                    put(k + ".rfc", function () { return [Qt.formatDate(d, Qt.RFC2822Date), Qt.formatTime(d, Qt.RFC2822Date), Qt.formatDateTime(d, Qt.RFC2822Date)].join("|") })
                    put(k + ".ims", function () { return [Qt.formatDate(d, Qt.ISODateWithMs), Qt.formatTime(d, Qt.ISODateWithMs), Qt.formatDateTime(d, Qt.ISODateWithMs)].join("|") })
                    put(k + ".tz", function () { return [Qt.formatDateTime(d, "t"), Qt.formatDateTime(d, "tt"), Qt.formatDateTime(d, "ttt"), Qt.formatDateTime(d, "tttt"), Qt.formatTime(d, "t")].join("|") })
                    put(k + ".long", function () { return [d.toLocaleString(Qt.locale(), Locale.ShortFormat), d.toLocaleString(Qt.locale(), Locale.NarrowFormat), d.toLocaleDateString(Qt.locale(), Locale.ShortFormat), d.toLocaleTimeString(Qt.locale(), Locale.ShortFormat), Qt.formatDate(d, Qt.locale(), Locale.LongFormat), Qt.formatTime(d, Qt.locale(), Locale.LongFormat), Qt.formatDateTime(d, Qt.locale(), Locale.LongFormat)].join("|") })
                    put(k + ".de", function () { return [d.toLocaleString(Qt.locale("de_DE")), d.toLocaleDateString(Qt.locale("de")), d.toLocaleTimeString(Qt.locale("de")), Qt.formatDate(d, Qt.locale("de")), Qt.formatDateTime(d, Qt.locale("de"))].join("|") })
                    put(k + ".ja", function () { return [d.toLocaleString(Qt.locale("ja")), d.toLocaleString(Qt.locale("zh_CN")), d.toLocaleString(Qt.locale("fr")), d.toLocaleString(Qt.locale("es")), d.toLocaleString(Qt.locale("pt_BR")), d.toLocaleString(Qt.locale("en_US"))].join("|") })
                })
                var a = dates.a
                put("x.locstr", function () { return [a.toLocaleString(Qt.locale(), "dddd, d 'de' MMMM yyyy hh:mm AP"), a.toLocaleDateString(Qt.locale("fr"), "ddd d MMM yyyy"), a.toLocaleTimeString(Qt.locale("ja"), "h:m:s ap")].join("|") })
                put("x.nonloc", function () { return [a.toLocaleString("en-US"), a.toLocaleDateString("de-DE", { weekday: "long" }), a.toLocaleTimeString(5), a.toLocaleString(Qt.locale(), 1, 2), a.toLocaleString(undefined)].join("|") })
                put("x.quote", function () { return Qt.formatDateTime(a, "'yyyy' ''d'' 'it''s' MMMMM ddddd hhh zzzz Hx a:p AP:ap 'unterminated") })
                put("x.ap", function () { return [Qt.formatTime(a, "hh AP"), Qt.formatTime(dates.c, "h ap"), Qt.formatTime(dates.c, "H ap"), Qt.formatTime(dates.g, "h a"), Qt.formatTime(dates.h, "h A")].join("|") })
                put("x.fnum", function () { return [Qt.formatDate(a, 0), Qt.formatDate(a, 1), Qt.formatDate(a, 2), Qt.formatDate(a, 8), Qt.formatTime(a, 1), Qt.formatDateTime(a, 1)].join("|") })
                put("x.fstr", function () { return [Qt.formatDate("2026-12-15"), Qt.formatDate("2026-12-15", "dd/MM/yyyy"), Qt.formatDate("2026-12-15T09:30:00"), Qt.formatTime("09:30:00"), Qt.formatTime("09:30:00", "hh-mm"), Qt.formatDateTime("2026-12-15T09:30:00"), Qt.formatDateTime("2026-12-15T09:30:00Z", "yyyy-MM-dd HH:mm"), Qt.formatDate(String(a)), Qt.formatDateTime("Tue Dec 15 09:30:00 2026 GMT-0300", "HH:mm")].join("|") })
                put("x.fbad", function () { return Qt.formatDate("nonsense") })
                put("x.fbad2", function () { return Qt.formatDateTime("nonsense", "yyyy") })
                put("x.fnone", function () { return [Qt.formatDate(undefined), Qt.formatDate(null), Qt.formatDate(12345678)].join("|") })
                put("x.empty", function () { return "[" + Qt.formatDate(a, "") + "][" + a.toLocaleString(Qt.locale(), "") + "]" })
                put("x.utcmid", function () { var u = new Date(Date.UTC(2026, 11, 15, 0, 0, 0, 500)); return [Qt.formatDate(u), Qt.formatDate(u, "yyyy-MM-dd"), u.toLocaleDateString(), Qt.formatDate(new Date(Date.UTC(2026, 11, 15, 0, 0, 1)))].join("|") })
                put("x.type", function () { return [typeof Qt.locale(), String(Qt.locale()), Qt.locale().name, Locale.LongFormat, Locale.ShortFormat, Locale.NarrowFormat, Qt.TextDate, Qt.ISODate, Qt.RFC2822Date, Qt.ISODateWithMs].join("|") })
                put("x.nodate", function () { return Date.prototype.toLocaleString.call({}) })
                write()
            }
        }
        Button {
            text: "More"
            onClicked: {
                out = []
                var a = new Date(2026, 11, 15, 9, 30, 7, 250), bad = new Date(NaN), old = new Date(2026, 2, 15, 12, 0, 0)
                old.setFullYear(-44)
                put("labels", function () { return shown.text + "|" + formed.text })
                put("a.null", function () { return Qt.formatDate(null) })
                put("a.num", function () { return Qt.formatDate(12345678) })
                put("a.numt", function () { return Qt.formatDateTime(0) })
                put("a.bool", function () { return Qt.formatDate(true) })
                put("a.none", function () { return Qt.formatDate() })
                put("a.time", function () { return Qt.formatTime(undefined) })
                put("a.obj", function () { return Qt.formatTime({}) })
                put("f.undef", function () { return Qt.formatDate(a, undefined) })
                put("f.null", function () { return Qt.formatDate(a, null) })
                put("f.bool", function () { return Qt.formatDate(a, true) })
                put("f.obj", function () { return Qt.formatDate(a, {}) })
                put("f.half", function () { return Qt.formatDateTime(a, 1.5) })
                put("f.3", function () { return Qt.formatTime(a, 3) + "|" + Qt.formatTime(a, 99) })
                put("f.long", function () { return Qt.formatDateTime(a, Qt.locale("it"), Locale.LongFormat) + "|" + Qt.formatDateTime(a, Qt.locale("it"), Locale.NarrowFormat) })
                put("f.lx", function () { return Qt.formatDate(a, Qt.locale("it"), "x") })
                put("f.sx", function () { return Qt.formatDate(a, "yyyy", 1) })
                put("t.undef", function () { return a.toLocaleString(Qt.locale(), undefined) })
                put("t.null", function () { return a.toLocaleDateString(Qt.locale(), null) })
                put("t.bool", function () { return a.toLocaleTimeString(Qt.locale(), true) })
                put("t.name", function () { return a.toLocaleString("it", "yyyy") })
                put("t.date", function () { return a.toLocaleDateString(Qt.locale("it"), "t yyyy h m s z a") + "|" + a.toLocaleTimeString(Qt.locale("it"), "t yyyy d M h") })
                put("t.bad", function () { return "[" + bad.toLocaleString(Qt.locale(), "yyyy") + bad.toLocaleTimeString(Qt.locale(), "h") + Qt.formatDate(bad, "'x'") + "]" })
                ;["2026-12-15T09:30:00Z", "2026-12-15T09:30:00+05:30", "2026-12-15T24:00", "2026-12-15 09:30", "2026-12-15", "2026-12-15T09:30:00.25-02"].forEach(function (s) {
                    put("s." + s, function () { return [Qt.formatDateTime(s, "yyyy-MM-dd HH:mm:ss.zzz t tt ttt tttt"), Qt.formatDateTime(s, Qt.ISODate), Qt.formatDateTime(s, Qt.TextDate), Qt.formatDateTime(s, Qt.RFC2822Date), Qt.formatDate(s, "dd.MM"), Qt.formatTime(s, "hh.mm"), Qt.formatDateTime(s, Qt.locale("it"), Locale.LongFormat)].join("|") })
                })
                ;["09", "9:30", "09:30:15.25", "09.5", "24:00", "23:59:59.9999", "25:00"].forEach(function (s) {
                    put("h." + s, function () { return Qt.formatTime(s, "HH:mm:ss.zzz z") })
                })
                ;["2026-02-30", "0000-01-01", "2026/12/15", "Dec 15, 2026"].forEach(function (s) {
                    put("d." + s, function () { return Qt.formatDate(s, "yyyy-MM-dd") })
                })
                ;["it", "ar", "ar_EG", "fa", "sv", "sr_Cyrl_RS", "sr_Latn_RS", "sr_RS", "zh_Hant", "zh_HK", "zh_Hant_US", "sr_Cyrl_US", "hi", "bn", "my", "ne", "th", "he", "iw", "no", "eng", "EN-us", "en_XX", "en_CYRL", "pt_AO", "xx", "POSIX", "en_POSIX", "en_US.UTF-8", "und", "ckb", "nqo", "ff_Adlm", "la", "ca", "ko", "ru", "uz_Arab", "kk", "en_Cyrl_GB"].forEach(function (n) {
                    put("l." + n, function () { var l = Qt.locale(n); return [l.name, String(l), a.toLocaleString(l), a.toLocaleString(l, Locale.ShortFormat), old.toLocaleDateString(l), a.toLocaleString(l, "ddd MMM z zzz AP ap")].join("|") })
                })
                var it = Qt.locale("it"), ru = Qt.locale("ru")
                put("m.str", function () { return [it.toString(a), it.toString(a, "d M yy"), it.toString(a, Locale.ShortFormat)].join("|") })
                put("m.strx", function () { return it.toString(a, {}) })
                put("m.names", function () { return [ru.monthName(0), ru.standaloneMonthName(0), ru.monthName(12), ru.monthName(-1), ru.dayName(7), ru.dayName(8), ru.standaloneDayName(1, Locale.NarrowFormat), ru.dayName(3), ru.dateFormat(), ru.timeFormat(), ru.dateTimeFormat()].join("|") })
                put("m.args", function () { return [Qt.locale(undefined).name, Qt.locale(null).name, Qt.locale(5).name].join("|") })
                put("m.same", function () { return [it == Qt.locale("it_IT"), it === it].join("|") })
                put("m.enum", function () { return [Locale.Sunday, Locale.Monday, Locale.Saturday].join("|") })
                write()
            }
        }
    }
    function write() {
        curScore.startCmd()
        var cursor = curScore.newCursor()
        cursor.rewind(Cursor.SELECTION_START)
        var s = newElement(Element.STAFF_TEXT)
        s.text = out.join("~")
        cursor.add(s)
        curScore.endCmd()
        quit()
    }
}
