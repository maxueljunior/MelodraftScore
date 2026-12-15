// A user's plugin written for the light version's tests (item L10q13 of docs/LEVE.md): a ListModel whose items have a
// role that is a list (a ListModel in each item, from ListElements and from the script), shown by a Repeater in the
// delegate of another, whose delegate writes it; Repeaters over a JavaScript list and a number whose delegates write
// their modelData; and a ListModel with date and address roles, read again in a later run. Apply writes what the
// script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Nested"
    description: "Writes its nested lists, its delegates' modelData and its dates and addresses as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    thumbnailName: "parts.png"
    pluginType: "dialog"
    width: 340
    height: 600

    property string nested: ""
    property string later: ""
    property var marks: ["p", "mf", "ff"]

    // (what f gives, or the error it throws)
    function probe(f) {
        try {
            return f()
        } catch (e) {
            return "E(" + e.message + ")"
        }
    }

    ListModel {
        id: families
        ListElement {
            name: "Woodwinds"
            members: [
                ListElement { part: "Flute"; desks: 2 },
                ListElement { part: "Oboe"; desks: 1 }
            ]
        }
        ListElement {
            name: "Brass"
            members: [
                ListElement { part: "Horn" }
            ]
        }
        ListElement {
            name: "Strings"
            members: []
        }
    }

    ListModel {
        id: stamps
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 4

        Repeater {
            id: rows
            model: families
            delegate: Column {
                Text {
                    text: name + " (" + members.count + ")"
                }
                Repeater {
                    model: members
                    delegate: Text {
                        text: "- " + part + " " + desks
                        MouseArea {
                            anchors.fill: parent
                            onClicked: model.desks = model.desks + 1
                        }
                    }
                }
            }
        }

        Label {
            text: "First: " + families.get(0).members.get(0).part
        }

        Row {
            spacing: 4
            Repeater {
                id: markRow
                model: marks
                delegate: Button {
                    text: modelData
                    onClicked: model.modelData = modelData + "!"
                }
            }
        }

        Row {
            spacing: 4
            Repeater {
                id: numbers
                model: 2
                delegate: Button {
                    text: "n" + modelData
                    onClicked: modelData = modelData + 10
                }
            }
        }

        Label {
            text: "Nested: " + nested
        }

        Label {
            text: "Later: " + later
        }

        Button {
            text: "Nested"
            onClicked: {
                var woodwinds = families.get(0).members
                woodwinds.append({ part: "Piccolo", desks: 1 })
                woodwinds.setProperty(1, "desks", 3)
                families.get(1).members.get(0).part = "Horn in F"
                families.append({ name: "Keys", members: [{ part: "Piano" }, { part: "Celesta", desks: 1 }, 5] })
                families.get(2).members = [{ part: "Violin" }, { part: "Viola" }]
                families.get(0).name = ["not", "a", "list"]
                stamps.append({ when: new Date(Date.UTC(2026, 11, 15, 12, 30)), link: new URL("https://example.com/score?id=7"), title: "A" })
                stamps.append({ when: new Date(0), link: new URL("https://a.example/"), title: "B" })
                stamps.setProperty(1, "when", "2027-01-02T03:04:05Z")
                stamps.setProperty(1, "link", "https://b.example/x")
                stamps.setProperty(1, "title", new Date(Date.UTC(2026, 0, 1)))
                stamps.setProperty(0, "tags", ["x"])
                stamps.setProperty(1, "extra", { a: 1 })
                nested = [typeof stamps.get(0).tags, typeof stamps.get(1).tags, typeof stamps.get(1).extra, woodwinds.count, woodwinds.get(2).part, woodwinds.get(1).desks, families.get(1).members.get(0).part,
                          families.get(3).members.count, families.get(3).members.get(1).desks, families.get(3).members.get(2).part === "",
                          families.get(2).members.count, families.get(2).members.get(1).part, JSON.stringify(families.get(1)),
                          typeof families.get(0).members, families.get(0).name, families.count].join(" ")
            }
        }

        Button {
            text: "Later"
            onClicked: {
                var a = stamps.get(0)
                var b = stamps.get(1)
                later = [stamps.count, typeof a.when, a.when instanceof Date, a.when.getTime(), a.when.toISOString(), typeof a.link,
                         probe(function () { return a.link instanceof URL }), probe(function () { return new URL("https://x/") instanceof URL }),
                         probe(function () { return 5 instanceof URL }), String(a.link),
                         probe(function () { return a.link == "https://example.com/score?id=7" }),
                         probe(function () { return b.when.toISOString() }), String(b.link), b.title.length,
                         probe(function () { return JSON.stringify(a.link) }), families.get(0).members.get(0).desks,
                         families.get(0).members.get(1).desks, families.get(1).members.get(0).desks].join(" ")
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = nested + " | " + later + " | " + markRow.itemAt(0).text + " " + markRow.itemAt(1).text + " "
                    + marks.join(",") + " " + markRow.model[0] + " " + numbers.itemAt(1).text + " " + rows.count
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
