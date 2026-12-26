import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
export const dir = resolve(process.env.DATA_DIR || "data");
mkdirSync(dir + "/files", { recursive: true });
const db = new DatabaseSync(dir + "/swabur.db");
db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, data TEXT, updated INTEGER);
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,name TEXT,type TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,expires INTEGER);
CREATE TABLE IF NOT EXISTS slots(id TEXT PRIMARY KEY, start TEXT UNIQUE, duration INTEGER, meet TEXT);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,visitor TEXT,kind TEXT,item TEXT,title TEXT,amount INTEGER,phone TEXT,network TEXT,detail TEXT,status TEXT,created INTEGER,paid INTEGER,mode TEXT);
CREATE INDEX IF NOT EXISTS purchases ON orders(visitor,item,status);
CREATE UNIQUE INDEX IF NOT EXISTS reserved ON orders(item) WHERE kind='session' AND status IN ('paid','pending');
CREATE TABLE IF NOT EXISTS notices(id TEXT PRIMARY KEY,channel TEXT,dest TEXT,body TEXT,attempts INTEGER DEFAULT 0,next INTEGER,state TEXT,booking TEXT);
`);
export const one = (q, ...a) => db.prepare(q).get(...a),
  many = (q, ...a) => db.prepare(q).all(...a),
  run = (q, ...a) => db.prepare(q).run(...a);
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export const settings = () =>
  JSON.parse(one("SELECT value FROM settings").value);
export const getItem = (id) =>
  JSON.parse(one("SELECT data FROM items WHERE id=?", id)?.data || "null");
export function save(item) {
  run(
    "INSERT OR REPLACE INTO items VALUES (?,?,?)",
    item.id,
    JSON.stringify(item),
    Date.now(),
  );
}
if (!one("SELECT id FROM settings"))
  transaction(() => {
    const menu = [
      ["Biashara", "Mauzo", "Masoko", "Fedha"],
      ["Teknolojia", "AI", "Tovuti", "Zana"],
      ["Maendeleo binafsi", "Ujuzi", "Tabia", "Muda"],
    ].map(([name, ...topics], i) => ({
      id: "m" + i,
      name,
      topics: topics.map((name, j) => ({ id: "t" + i + j, name })),
    }));
    run(
      "INSERT INTO settings VALUES(1,?)",
      JSON.stringify({
        menu,
        name: "Dr Swabur",
        role: "System Builder",
        avatar: "",
        prices: { 30: 50000, 60: 100000 },
        button: "Book a session",
      }),
    );
    const rows = [
      [
        "bei",
        "00",
        "Bei ni kubwa. Umjibuje mteja?",
        "Mteja akisema bei ni kubwa, usikimbilie kutoa punguzo. Analinganisha bei au ana bajeti ndogo?",
        "<h2>1. Elewa anacholinganisha</h2>Muulize, “Umeona bidhaa kama hii kwa bei gani?”<h2>2. Uliza kuhusu bajeti</h2>“Ulipanga kutumia kiasi gani?”<h2>3. Toa chaguo</h2>“Nikuonyeshe toleo dogo lenye bei nafuu?”<blockquote>Anza na swali kabla ya kutoa punguzo.</blockquote>",
        500,
        "article",
      ],
      [
        "tovuti",
        "10",
        "Jenga tovuti yako kwa AI",
        "Hatua za kuanzia wazo hadi kuchapisha tovuti.",
        "<h2>Utajifunza nini?</h2><ul><li>Panga kurasa za tovuti</li><li>Andika maelekezo ya AI</li><li>Chapisha tovuti yako</li></ul>",
        10000,
        "course",
      ],
      [
        "kumbuka",
        "20",
        "Kumbuka zaidi unachosoma",
        "Baada ya kusoma ukurasa mmoja, funga kitabu. Unaweza kueleza nini bila kuangalia?",
        "<blockquote><b>Jaribu leo</b><br>Andika hoja tatu kwa maneno yako. Fungua kitabu tena na ulinganishe majibu yako.</blockquote>",
        0,
        "book",
      ],
      [
        "wateja",
        "01",
        "Wateja wako 10 wa kwanza",
        "Anza na watu unaowajua na uombe utambulisho.",
        "Chagua tatizo moja unalotatua. Waandikie watu watano wanaolifahamu. Waulize kila mmoja akujulishe kwa watu wawili wenye tatizo hilo. Rekodi majibu na ufuatilie baada ya siku tatu.",
      ],
      [
        "sheets",
        "12",
        "Panga mauzo yako kwenye Google Sheets",
        "Fuatilia oda na malipo katika jedwali moja.",
        "Andika tarehe, bidhaa, idadi na bei kwenye safu A hadi D. Kwenye E2 andika =C2*D2. Nakili fomula hiyo kwenda chini na jumlisha kwa =SUM(E2:E100).",
      ],
      [
        "thamani",
        "20",
        "Jinsi ya kuongeza thamani yako sokoni",
        "Chagua ujuzi unaotatua tatizo la mteja.",
        "Muulize mteja ni kazi ipi inamchukulia muda zaidi. Tengeneza mfano wa njia rahisi ya kuifanya. Linganisha muda kabla na baada ya kuitumia.",
      ],
      [
        "faida",
        "02",
        "Faida yako inapotelea wapi?",
        "Tambua gharama ndogo zinazojirudia.",
        "Kwa siku saba, rekodi ufungashaji, usafiri, ada na bidhaa zilizoharibika. Linganisha gharama hizo kwa kila oda.",
      ],
      [
        "tangazo",
        "01",
        "Andika tangazo linalovutia wateja",
        "Mfano wa ujumbe mfupi wa WhatsApp.",
        "Unakosa muda wa kupika mchana? Tunafikisha chakula ofisini saa sita. Tuma neno MENU upate orodha ya leo.",
      ],
      [
        "muda",
        "22",
        "Dakika 20 za kujifunza",
        "Mpango rahisi wa mazoezi ya kila wiki.",
        "Tumia dakika tano kusoma mfano, kumi kujaribu mwenyewe na tano kuandika ulichogundua.",
      ],
      [
        "katalogi",
        "11",
        "Tengeneza katalogi ya bidhaa",
        "Msaidie mteja kuchagua kwa urahisi.",
        "Panga bidhaa kwa matumizi. Kwa kila bidhaa weka picha, vipimo, bei na njia moja ya kuagiza.",
      ],
      [
        "tabia",
        "21",
        "Jenga tabia moja kwa wakati",
        "Anza kwa kitendo cha dakika mbili.",
        "Baada ya kufunga duka, andika mauzo ya siku. Tumia daftari lililowekwa karibu na funguo zako.",
      ],
    ];
    for (const [
      id,
      k,
      title,
      intro,
      body,
      price = 0,
      cover = "",
    ] of rows.reverse()) {
      const lessons =
        id === "tovuti"
          ? [
              "Panga kurasa zako",
              "Andika maelekezo ya AI",
              "Boresha muonekano",
              "Chapisha tovuti yako",
            ].map((title, i) => ({
              id: randomUUID(),
              title,
              video: "",
              file: "",
              exercise: [
                "Chora ukurasa wa mwanzo, bidhaa na mawasiliano.",
                "Eleza unachouza na mteja unayemlenga.",
                "Jaribu menyu yako kwenye simu.",
                "Kagua viungo na ujaribu fomu kabla ya kuchapisha.",
              ][i],
            }))
          : [];
      save({
        id,
        title,
        intro,
        body,
        price,
        cover,
        video: "",
        lessons,
        kind: lessons.length ? "course" : "article",
        topic: "t" + k,
        published: process.env.NODE_ENV !== "production",
      });
    }
  });
