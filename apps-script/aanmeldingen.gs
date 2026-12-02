var HEADERS = ["Datum", "Naam", "Email", "Instrument", "Speelduur", "Opmerking"];
var MAX_LENGTH = 500;

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e.postData.contents);
  } catch (error) {
    body = e.parameter || {};
  }

  // From the hidden video page: a message, or "no permission" for the videos.
  if (body.type === "geen-toestemming") {
    return json(handleVideoMessage(body));
  }

  var sheet = findSheet(SpreadsheetApp.getActive());

  sheet.appendRow([
    new Date(),
    cell(body.naam),
    cell(body.email),
    cell(body.instrument),
    cell(body.ervaring),
    cell(body.opmerking)
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

var REFUSAL_EMAIL = "folkmuziekutrecht@gmail.com";

var VIDEO_TAB = "Video berichten";

// Video page messages: first saved in full in the tab "Video berichten"
// (so nothing is lost even if the email doesn't arrive), then emailed.
function handleVideoMessage(body) {
  var naam = String(body.naam || "").trim().slice(0, 200);
  var bericht = String(body.bericht || "").trim().slice(0, 3000);
  var geenToestemming = body.toestemming !== "bericht";
  if (!naam || !bericht) return { ok: false, error: "missing" };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActive();
    var sheet = ss.getSheetByName(VIDEO_TAB);
    if (!sheet) {
      sheet = ss.insertSheet(VIDEO_TAB);
      sheet.appendRow(["Datum", "Naam", "Geeft geen toestemming", "Bericht"]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, 4).setFontWeight("bold");
      sheet.setColumnWidth(4, 500);
    }
    sheet.appendRow([new Date(), cell(naam), geenToestemming ? "JA" : "", safeText(bericht)]);
  } finally {
    lock.releaseLock();
  }

  var mailed = true;
  try {
    MailApp.sendEmail({
      to: REFUSAL_EMAIL,
      subject: (geenToestemming ? "Geen toestemming video folksessie: " : "Bericht video folksessie: ") + naam,
      body: "Naam: " + naam + "\n\n" + bericht +
        "\n\n(Ook bewaard in de tab '" + VIDEO_TAB + "' van de inschrijvingen-sheet.)"
    });
  } catch (err) {
    mailed = false;   // the message is saved in the sheet anyway
    console.error("Mail failed: " + err);
  }
  return { ok: true, mailed: mailed };
}

// Run this once from the Apps Script editor: Google then asks permission to
// send email, and a test mail arrives at folkmuziekutrecht@gmail.com.
function testMail() {
  MailApp.sendEmail(REFUSAL_EMAIL, "Test videopagina folksessie",
    "Als je dit leest, kan het script mailen. Berichten van de videopagina komen nu hier aan.");
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Like cell(), but keeps the whole message (up to 3000 characters).
function safeText(value) {
  var text = String(value || "");
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function findSheet(spreadsheet) {
  var sheets = spreadsheet.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var row = sheets[i].getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (sameHeaders(row)) {
      return sheets[i];
    }
  }

  var sheet = sheets[0];
  if (!sheet.getRange(1, 1).getValue()) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    return sheet;
  }

  sheet = spreadsheet.insertSheet("Aanmeldingen");
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  return sheet;
}

function sameHeaders(row) {
  for (var i = 0; i < HEADERS.length; i++) {
    if (String(row[i] || "").replace(/^\s+|\s+$/g, "") !== HEADERS[i]) {
      return false;
    }
  }
  return true;
}

function cell(value) {
  var text = String(value || "").replace(/^\s+|\s+$/g, "").slice(0, MAX_LENGTH);
  if (/^[=+\-@]/.test(text)) {
    return "'" + text;
  }
  return text;
}

