// A user's plugin written for the light version's tests (item L10q12 of docs/LEVE.md): a ListModel whose roles keep
// the type they were made with, one with dynamicRoles, a ListView whose delegate writes its model's roles
// (model.<role> = …) and whose currentSection follows its scroll, and a Canvas read with toDataURL as JPEG, TIFF and
// XPM. Apply writes what the script read as a staff text at the selection's start.
import QtQuick 2.15
import QtQuick.Controls 2.15
import QtQuick.Layouts 1.15
import MuseScore 3.0

MuseScore {
    id: plugin
    title: "My Roles"
    description: "Writes its lists' roles, the section in view and its canvas's pictures as a staff text."
    version: "1.0"
    categoryCode: "composing-arranging-tools"
    thumbnailName: "parts.png"
    pluginType: "dialog"
    width: 320
    height: 440

    property string sections: ""
    property string typed: ""

    ListModel {
        id: parts
        ListElement { name: "Flute"; family: "Woodwinds"; desks: 1 }
        ListElement { name: "Oboe"; family: "Woodwinds"; desks: 1 }
        ListElement { name: "Clarinet"; family: "Woodwinds"; desks: 2 }
        ListElement { name: "Horn"; family: "Brass"; desks: 2 }
        ListElement { name: "Trumpet"; family: "Brass"; desks: 1 }
        ListElement { name: "Trombone"; family: "Brass"; desks: 1 }
        ListElement { name: "Violin"; family: "Strings"; desks: 4 }
        ListElement { name: "Viola"; family: "Strings"; desks: 3 }
        ListElement { name: "Cello"; family: "Strings"; desks: 2 }
    }

    ListModel {
        id: fixed
    }

    ListModel {
        id: loose
        dynamicRoles: true
    }

    ColumnLayout {
        anchors.fill: parent
        anchors.margins: 10
        spacing: 8

        ListView {
            id: list
            Layout.fillWidth: true
            Layout.preferredHeight: 100
            clip: true
            model: parts
            section.property: "family"
            section.delegate: Rectangle {
                width: 180
                height: 22
                color: "#dde3f0"
                Text {
                    text: section
                }
            }
            delegate: Text {
                text: name + " " + desks
                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        model.name = model.name + "*"
                        model.desks = "7"
                    }
                }
            }
            onCurrentSectionChanged: sections = sections + (sections ? "," : "") + currentSection
        }

        Label {
            text: "Section: " + list.currentSection
        }

        Canvas {
            id: swatch
            width: 19
            height: 17
            onPaint: {
                var ctx = getContext("2d")
                ctx.fillStyle = "#ffffff"
                ctx.fillRect(0, 0, 17, 17)
                ctx.fillStyle = "#1f3e9e"
                ctx.fillRect(2, 3, 9, 7)
                ctx.fillStyle = "#ff8800"
                ctx.fillRect(8, 6, 11, 11)
                ctx.fillStyle = "#20c040"
                ctx.fillRect(0, 12, 5, 5)
            }
        }

        Label {
            text: "Typed: " + typed
        }

        Button {
            text: "Roles"
            onClicked: {
                fixed.append({ a: 1, b: "x" })
                fixed.append({ a: "two", c: true })
                fixed.setProperty(0, "a", "5")
                fixed.setProperty(0, "b", 3)
                fixed.get(1).b = 4
                fixed.setProperty(0, "c", true)
                fixed.set(0, { c: null })
                loose.append({ a: 1 })
                loose.append({ a: "two", c: true })
                loose.setProperty(0, "a", "5")
                typed = [fixed.count, fixed.get(0).a, typeof fixed.get(0).a, fixed.get(0).b, fixed.get(1).a,
                         fixed.get(1).b === "", fixed.get(0).c, fixed.get(1).c, loose.get(0).a, typeof loose.get(0).a,
                         loose.get(1).a, loose.get(0).c === undefined, loose.get(1).c].join(" ")
            }
        }

        Button {
            text: "Apply"
            onClicked: {
                curScore.startCmd()
                var cursor = curScore.newCursor()
                cursor.rewind(Cursor.SELECTION_START)
                var t = newElement(Element.STAFF_TEXT)
                t.text = typed + " | " + list.currentSection + " | " + sections + " | " + parts.get(0).name + " "
                    + parts.get(0).desks + " " + typeof parts.get(0).desks + " | " + swatch.toDataURL("image/jpeg")
                    + " | " + swatch.toDataURL("image/tiff") + " | " + swatch.toDataURL("image/xpm")
                cursor.add(t)
                curScore.endCmd()
                quit()
            }
        }
    }
}
